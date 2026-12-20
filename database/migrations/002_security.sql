-- =====================================================================
-- CricketVerse 002: helpers, auth profile trigger, audit, RLS policies
-- =====================================================================

-- ---------- helpers ----------
create or replace function public.biz_error(p_msg text) returns void
language plpgsql as $$
begin
  raise exception '%', p_msg using errcode = 'CV001';
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.current_user_role() returns text
language sql stable security definer set search_path = public as $$
  select p.role from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
end $$;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['players','teams','matches','innings','profiles','auction_bids'] loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------- automatic profile creation (role is ALWAYS "user") ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- users can never change their own role ----------
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id <> old.id then
    raise exception 'Profile id cannot be changed' using errcode = '42501';
  end if;
  if new.role is distinct from old.role then
    -- allowed only for administrators or trusted server-side sessions (SQL editor / service role)
    if not (public.is_admin() or session_user not in ('authenticator','anon','authenticated')) then
      raise exception 'You cannot change your own role' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------- audit trail for administrative changes ----------
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb;
  pk  text := tg_argv[0];
begin
  if auth.uid() is null then
    return null;
  end if;
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.admin_activity_log (admin_id, action, entity, entity_id, details)
  values (auth.uid(), tg_op, tg_table_name, rec ->> pk, rec);
  return null;
end $$;

do $$
declare r record;
begin
  for r in select * from (values
    ('players','player_id'),('teams','team_id'),('venues','venue_id'),('tournaments','tournament_id'),
    ('tournament_seasons','season_id'),('matches','match_id'),('player_team_history','history_id')
  ) as v(tbl, pk) loop
    execute format('drop trigger if exists trg_%1$s_audit on public.%1$I', r.tbl);
    execute format('create trigger trg_%1$s_audit after insert or update or delete on public.%1$I
                    for each row execute function public.audit_row_change(%2$L)', r.tbl, r.pk);
  end loop;
end $$;

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  -- reference data: everyone signed in can read, only admins can write
  foreach t in array array['countries','cricket_formats','venues','players','teams','player_team_history',
                           'tournaments','tournament_seasons','matches','match_teams'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t||'_admin_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t||'_admin_delete', t);
  end loop;

  -- scoring data: readable by signed-in users; written ONLY by the secure functions in 004
  foreach t in array array['innings','batting_performances','bowling_performances','fielding_performances','deliveries',
                           'auction_campaigns','campaign_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

alter table public.auction_bids enable row level security;
drop policy if exists bids_select_own on public.auction_bids;
create policy bids_select_own on public.auction_bids for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

alter table public.campaign_team_interest enable row level security;
drop policy if exists interest_select_own on public.campaign_team_interest;
create policy interest_select_own on public.campaign_team_interest for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

alter table public.admin_activity_log enable row level security;
drop policy if exists activity_select_admin on public.admin_activity_log;
create policy activity_select_admin on public.admin_activity_log for select to authenticated
  using (public.is_admin());

-- belt and braces: no direct client writes to derived / transactional tables
revoke insert, update, delete on public.innings, public.batting_performances, public.bowling_performances,
  public.fielding_performances, public.deliveries, public.auction_campaigns, public.auction_bids,
  public.campaign_team_interest, public.campaign_events, public.admin_activity_log from authenticated, anon;
