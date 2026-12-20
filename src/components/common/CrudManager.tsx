import { ReactNode, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { fetchPage, unwrap } from '../../services/common';
import { useAsync } from '../../hooks/useAsync';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../contexts/ToastContext';
import { toUserMessage } from '../../utils/errors';
import { escapeLike } from '../../utils/format';
import type { Option } from '../../types';
import { AsyncView, Button, Field, Select, TextArea, TextInput } from './ui';
import { ConfirmDialog, Modal } from './Modal';
import { Pagination } from './Pagination';

export interface FieldDef {
  name: string; label: string; type: 'text' | 'number' | 'date' | 'time' | 'select' | 'textarea' | 'checkbox' | 'url';
  required?: boolean; options?: Option[]; numeric?: boolean; min?: number; max?: number; step?: number; hint?: string; maxLength?: number;
  defaultValue?: string | boolean;
}
export interface ColumnDef { header: string; render: (row: any) => ReactNode }

interface Props {
  title: string; entity: string; table: string; idField: string; select: string; orderBy: string;
  columns: ColumnDef[]; fields: FieldDef[]; searchField?: string; pageSize?: number;
  filter?: { column: string; value: string | number }; deleteWarning?: string; extraActions?: (row: any) => ReactNode;
  prepare?: (values: Record<string, unknown>) => Record<string, unknown>;
}

/* A complete list / search / paginate / create / edit / delete manager for one table. All writes go through
   Supabase and are authorised by Row Level Security (admins only), never by the UI alone. */
export function CrudManager(p: Props) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const dSearch = useDebounce(search);
  const size = p.pageSize ?? 10;
  useEffect(() => setPage(1), [dSearch]);

  const list = useAsync(async () => {
    let q: any = supabase.from(p.table).select(p.select, { count: 'exact' }).order(p.orderBy);
    const s = escapeLike(dSearch);
    if (s && p.searchField) q = q.ilike(p.searchField, `%${s}%`);
    if (p.filter) q = q.eq(p.filter.column, p.filter.value);
    return fetchPage<any>(q, page, size);
  }, [page, dSearch, p.table, p.filter?.value]);

  const [editing, setEditing] = useState<any | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const doDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await unwrap(supabase.from(p.table).delete().eq(p.idField, deleting[p.idField]));
      toast.success(`${p.entity} deleted.`);
      setDeleting(null); list.reload();
    } catch (e) { toast.error(toUserMessage(e, `Could not delete this ${p.entity.toLowerCase()}.`)); setDeleting(null); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-white">{p.title}</h2>
        <div className="flex flex-wrap gap-2">
          {p.searchField && (
            <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
              <input className="input pl-8" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" /></div>
          )}
          <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" />Add {p.entity.toLowerCase()}</Button>
        </div>
      </div>
      <AsyncView state={list} isEmpty={(d) => d.rows.length === 0} emptyTitle={`No ${p.entity.toLowerCase()} records found`}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="tbl">
              <thead><tr>{p.columns.map((c) => <th key={c.header}>{c.header}</th>)}<th className="text-right">Actions</th></tr></thead>
              <tbody>{d.rows.map((r: any) => (
                <tr key={r[p.idField]}>
                  {p.columns.map((c) => <td key={c.header}>{c.render(r)}</td>)}
                  <td className="whitespace-nowrap text-right">
                    {p.extraActions?.(r)}
                    <button className="btn-ghost px-2" aria-label="Edit" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="h-4 w-4" /></button>
                    <button className="btn-ghost px-2 text-red-400" aria-label="Delete" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>))}
              </tbody></table></div>
            <Pagination page={page} pageSize={size} total={d.total} onPage={setPage} />
          </>
        )}
      </AsyncView>

      <RecordForm open={open} onClose={() => setOpen(false)} entity={p.entity} table={p.table} idField={p.idField} fields={p.fields}
        record={editing} prepare={p.prepare} onSaved={() => { setOpen(false); list.reload(); }} />
      <ConfirmDialog open={!!deleting} danger loading={busy} title={`Delete ${p.entity.toLowerCase()}?`} confirmText="Delete"
        message={<><p>This cannot be undone.</p><p className="mt-2 text-slate-400">{p.deleteWarning ?? 'Records that are referenced by matches or history cannot be deleted; the database will refuse and nothing is removed.'}</p></>}
        onConfirm={doDelete} onCancel={() => setDeleting(null)} />
    </div>
  );
}

function RecordForm({ open, onClose, entity, table, idField, fields, record, prepare, onSaved }: {
  open: boolean; onClose: () => void; entity: string; table: string; idField: string; fields: FieldDef[];
  record: any | null; prepare?: (v: Record<string, unknown>) => Record<string, unknown>; onSaved: () => void;
}) {
  const toast = useToast();
  const initial = () => Object.fromEntries(fields.map((f) => {
    const v = record ? record[f.name] : f.defaultValue;
    return [f.name, f.type === 'checkbox' ? Boolean(v ?? f.defaultValue ?? false) : v === null || v === undefined ? '' : String(v)];
  }));
  const [values, setValues] = useState<Record<string, any>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setValues(initial()); setErrors({}); } /* eslint-disable-next-line */ }, [open, record]);

  const validate = () => {
    const e: Record<string, string> = {};
    for (const f of fields) {
      const v = values[f.name];
      if (f.type === 'checkbox') continue;
      if (f.required && String(v).trim() === '') { e[f.name] = 'Required'; continue; }
      if (String(v).trim() === '') continue;
      if (f.type === 'number') {
        const n = Number(v);
        if (Number.isNaN(n)) e[f.name] = 'Enter a number';
        else if (f.min !== undefined && n < f.min) e[f.name] = `Must be at least ${f.min}`;
        else if (f.max !== undefined && n > f.max) e[f.name] = `Must be at most ${f.max}`;
      }
      if (f.type === 'url' && !/^https?:\/\//i.test(String(v))) e[f.name] = 'Enter a full URL starting with http(s)://';
      if (f.maxLength && String(v).length > f.maxLength) e[f.name] = `At most ${f.maxLength} characters`;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (busy || !validate()) return;
    setBusy(true);
    try {
      let payload: Record<string, unknown> = {};
      for (const f of fields) {
        const v = values[f.name];
        if (f.type === 'checkbox') payload[f.name] = Boolean(v);
        else if (String(v).trim() === '') payload[f.name] = null;
        else if (f.type === 'number' || (f.type === 'select' && f.numeric)) payload[f.name] = Number(v);
        else payload[f.name] = typeof v === 'string' ? v.trim() : v;
      }
      if (prepare) payload = prepare(payload);
      const q: any = record ? supabase.from(table).update(payload).eq(idField, record[idField]) : supabase.from(table).insert(payload);
      const { error, data } = await q.select();
      if (error) throw error;
      if (record && (!data || data.length === 0)) throw { code: '42501' };   // RLS silently filtered the update
      toast.success(`${entity} ${record ? 'updated' : 'created'}.`);
      onSaved();
    } catch (e) { toast.error(toUserMessage(e, `Could not save the ${entity.toLowerCase()}.`)); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`${record ? 'Edit' : 'Add'} ${entity.toLowerCase()}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const common = { id: f.name, value: values[f.name] ?? '', onChange: (e: any) => setValues((s) => ({ ...s, [f.name]: e.target.value })) };
          const wide = f.type === 'textarea';
          return (
            <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
              {f.type === 'checkbox' ? (
                <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={Boolean(values[f.name])} onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.checked }))} />{f.label}</label>
              ) : (
                <Field label={`${f.label}${f.required ? ' *' : ''}`} error={errors[f.name]} hint={f.hint}>
                  {f.type === 'select' ? <Select {...common} options={f.options ?? []} placeholder={f.required ? 'Select...' : 'None'} />
                    : f.type === 'textarea' ? <TextArea {...common} maxLength={f.maxLength} />
                    : <TextInput {...common} type={f.type === 'url' ? 'text' : f.type} min={f.min} max={f.max} step={f.step} maxLength={f.maxLength} />}
                </Field>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={save}>{record ? 'Save changes' : 'Create'}</Button>
      </div>
    </Modal>
  );
}
