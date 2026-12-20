import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Gavel, Shield, Trophy, Users } from 'lucide-react';
import { AsyncView, Badge, Field, LoadingBlock, PageHeader, Select, StatCard, Tabs } from '../components/common/ui';
import { CrudManager, FieldDef } from '../components/common/CrudManager';
import { Pagination } from '../components/common/Pagination';
import { ScoringPanel } from '../components/scoring/ScoringPanel';
import { MatchAdmin } from '../components/scoring/MatchAdmin';
import { CampaignAdmin } from '../components/campaigns/CampaignAdmin';
import { useAsync } from '../hooks/useAsync';
import { dashboardSummary } from '../services/analytics';
import { countUsers, getActivity } from '../services/admin';
import { getCountries, getFormats, getPlayersLite, getTeamsAll, getTournamentsAll, opts } from '../services/reference';
import { dateFmt, dateTimeFmt } from '../utils/format';
import { BATTING_STYLES, BOWLING_STYLES, ROLES, SEASON_STATUSES, TEAM_TYPES } from '../utils/constants';

const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'players', label: 'Players' }, { id: 'teams', label: 'Teams' }, { id: 'squads', label: 'Squads (team history)' },
  { id: 'venues', label: 'Venues' }, { id: 'tournaments', label: 'Tournaments' }, { id: 'seasons', label: 'Seasons' }, { id: 'matches', label: 'Matches' },
  { id: 'scoring', label: 'Live scoring' }, { id: 'campaigns', label: 'Campaigns' }, { id: 'activity', label: 'Activity log' },
];

export default function AdminConsole() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  const matchParam = params.get('match');
  const countries = useAsync(getCountries, []); const formats = useAsync(getFormats, []); const teams = useAsync(getTeamsAll, []);
  const tournaments = useAsync(getTournamentsAll, []); const players = useAsync(getPlayersLite, []);
  const ready = !countries.loading && !formats.loading && !teams.loading && !tournaments.loading && !players.loading;
  const countryOpts = opts(countries.data, (c) => c.country_id, (c) => c.country_name);

  const playerFields: FieldDef[] = [
    { name: 'full_name', label: 'Full name', type: 'text', required: true, maxLength: 80 },
    { name: 'date_of_birth', label: 'Date of birth', type: 'date', max: undefined },
    { name: 'country_id', label: 'Country', type: 'select', numeric: true, required: true, options: countryOpts },
    { name: 'playing_role', label: 'Playing role', type: 'select', required: true, options: ROLES },
    { name: 'batting_style', label: 'Batting style', type: 'select', options: BATTING_STYLES },
    { name: 'bowling_style', label: 'Bowling style', type: 'select', options: BOWLING_STYLES },
    { name: 'profile_image', label: 'Profile image URL', type: 'url' },
    { name: 'is_active', label: 'Active player', type: 'checkbox', defaultValue: true },
  ];
  const teamFields: FieldDef[] = [
    { name: 'team_name', label: 'Team name', type: 'text', required: true, maxLength: 80 },
    { name: 'short_name', label: 'Short name (2-8 chars)', type: 'text', required: true, maxLength: 8 },
    { name: 'team_type', label: 'Team type', type: 'select', required: true, options: TEAM_TYPES },
    { name: 'country_id', label: 'Country', type: 'select', numeric: true, options: countryOpts },
    { name: 'logo_url', label: 'Logo URL', type: 'url' },
  ];
  const venueFields: FieldDef[] = [
    { name: 'venue_name', label: 'Venue name', type: 'text', required: true, maxLength: 100 },
    { name: 'city', label: 'City', type: 'text', required: true, maxLength: 80 },
    { name: 'country_id', label: 'Country', type: 'select', numeric: true, required: true, options: countryOpts },
    { name: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 500000 },
    { name: 'established_year', label: 'Established year', type: 'number', min: 1700, max: 2100 },
  ];
  const tournamentFields: FieldDef[] = [
    { name: 'tournament_name', label: 'Tournament name', type: 'text', required: true, maxLength: 120 },
    { name: 'tournament_type', label: 'Type', type: 'select', required: true, options: TEAM_TYPES },
    { name: 'format_id', label: 'Format', type: 'select', numeric: true, required: true, options: opts(formats.data, (f) => f.format_id, (f) => f.format_name) },
    { name: 'country_id', label: 'Country', type: 'select', numeric: true, options: countryOpts },
    { name: 'description', label: 'Description', type: 'textarea', maxLength: 500 },
  ];
  const seasonFields: FieldDef[] = [
    { name: 'tournament_id', label: 'Tournament', type: 'select', numeric: true, required: true, options: opts(tournaments.data, (t) => t.tournament_id, (t) => t.tournament_name) },
    { name: 'season_name', label: 'Season name', type: 'text', required: true, maxLength: 40 },
    { name: 'start_date', label: 'Start date', type: 'date' }, { name: 'end_date', label: 'End date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: SEASON_STATUSES, defaultValue: 'Scheduled' },
  ];
  const squadFields: FieldDef[] = [
    { name: 'player_id', label: 'Player', type: 'select', numeric: true, required: true, options: opts(players.data, (p) => p.player_id, (p) => p.full_name) },
    { name: 'team_id', label: 'Team', type: 'select', numeric: true, required: true, options: opts(teams.data, (t) => t.team_id, (t) => t.team_name) },
    { name: 'start_date', label: 'From', type: 'date', required: true }, { name: 'end_date', label: 'To (empty = present)', type: 'date' },
    { name: 'competition_type', label: 'Competition type', type: 'select', required: true, options: TEAM_TYPES },
  ];

  return (
    <div>
      <PageHeader title="Admin Console" subtitle="Manage cricket data, scoring and community campaigns" actions={<Badge text="admin" />} />
      <Tabs tabs={TABS} value={tab} onChange={(id) => setParams({ tab: id })} />
      {!ready ? <LoadingBlock /> : (<>
        {tab === 'overview' && <Overview />}
        {tab === 'players' && <CrudManager title="Players" entity="Player" table="players" idField="player_id" select="*, country:countries(country_name)" orderBy="full_name" searchField="full_name" fields={playerFields}
          columns={[{ header: 'Name', render: (r) => r.full_name }, { header: 'Country', render: (r) => r.country?.country_name }, { header: 'Role', render: (r) => r.playing_role }, { header: 'Status', render: (r) => <Badge text={r.is_active ? 'Active' : 'Inactive'} /> }]}
          deleteWarning="Players with match history, team history or campaigns cannot be deleted; deactivate them instead." />}
        {tab === 'teams' && <CrudManager title="Teams" entity="Team" table="teams" idField="team_id" select="*, country:countries(country_name)" orderBy="team_name" searchField="team_name" fields={teamFields}
          columns={[{ header: 'Team', render: (r) => r.team_name }, { header: 'Short', render: (r) => r.short_name }, { header: 'Type', render: (r) => r.team_type }, { header: 'Country', render: (r) => r.country?.country_name ?? '-' }]} />}
        {tab === 'squads' && <Squads fields={squadFields} teams={teams.data ?? []} />}
        {tab === 'venues' && <CrudManager title="Venues" entity="Venue" table="venues" idField="venue_id" select="*, country:countries(country_name)" orderBy="venue_name" searchField="venue_name" fields={venueFields}
          columns={[{ header: 'Venue', render: (r) => r.venue_name }, { header: 'City', render: (r) => r.city }, { header: 'Country', render: (r) => r.country?.country_name }, { header: 'Capacity', render: (r) => r.capacity?.toLocaleString() ?? '-' }]} />}
        {tab === 'tournaments' && <CrudManager title="Tournaments" entity="Tournament" table="tournaments" idField="tournament_id" select="*, format:cricket_formats(format_name)" orderBy="tournament_name" searchField="tournament_name" fields={tournamentFields}
          columns={[{ header: 'Tournament', render: (r) => r.tournament_name }, { header: 'Type', render: (r) => r.tournament_type }, { header: 'Format', render: (r) => r.format?.format_name }]} />}
        {tab === 'seasons' && <CrudManager title="Tournament seasons" entity="Season" table="tournament_seasons" idField="season_id" select="*, tournament:tournaments(tournament_name)" orderBy="season_id" fields={seasonFields}
          columns={[{ header: 'Tournament', render: (r) => r.tournament?.tournament_name }, { header: 'Season', render: (r) => r.season_name }, { header: 'Dates', render: (r) => `${dateFmt(r.start_date)} - ${dateFmt(r.end_date)}` }, { header: 'Status', render: (r) => <Badge text={r.status} /> }]} />}
        {tab === 'matches' && <MatchAdmin />}
        {tab === 'scoring' && <ScoringPanel key={matchParam ?? 'none'} initialMatchId={matchParam ? Number(matchParam) : undefined} />}
        {tab === 'campaigns' && <CampaignAdmin />}
        {tab === 'activity' && <Activity />}
      </>)}
    </div>
  );
}

function Squads({ fields, teams }: { fields: FieldDef[]; teams: { team_id: number; team_name: string }[] }) {
  const [team, setTeam] = useState('');
  return (
    <div className="space-y-3">
      <div className="card max-w-sm"><Field label="Show team"><Select value={team} onChange={(e) => setTeam(e.target.value)} placeholder="All teams" options={opts(teams, (t) => t.team_id, (t) => t.team_name)} /></Field></div>
      <p className="text-xs text-slate-500">Team history is never overwritten: when a player moves, set an end date and add a new row. Scoring uses these rows to decide who may bat, bowl and field in a match.</p>
      <CrudManager title="Squads / player-team history" entity="History entry" table="player_team_history" idField="history_id" orderBy="start_date" fields={fields}
        filter={team ? { column: 'team_id', value: team } : undefined}
        select="*, player:players(full_name), team:teams(team_name)"
        columns={[{ header: 'Player', render: (r) => r.player?.full_name }, { header: 'Team', render: (r) => r.team?.team_name }, { header: 'Type', render: (r) => r.competition_type }, { header: 'From', render: (r) => dateFmt(r.start_date) }, { header: 'To', render: (r) => (r.end_date ? dateFmt(r.end_date) : 'Present') }]} />
    </div>
  );
}

function Overview() {
  const s = useAsync(dashboardSummary, []);
  const u = useAsync(countUsers, []);
  return (
    <AsyncView state={s}>{(d) => (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Users" value={u.data ?? '-'} icon={<Users className="h-5 w-5" />} /><StatCard label="Players" value={d.players} icon={<Users className="h-5 w-5" />} tone="blue" />
        <StatCard label="Teams" value={d.teams} icon={<Shield className="h-5 w-5" />} tone="amber" /><StatCard label="Matches" value={d.matches} icon={<Calendar className="h-5 w-5" />} tone="rose" />
        <StatCard label="Tournaments" value={d.tournaments} icon={<Trophy className="h-5 w-5" />} tone="blue" /><StatCard label="Active campaigns" value={d.active_campaigns} icon={<Gavel className="h-5 w-5" />} />
      </div>)}</AsyncView>
  );
}

function Activity() {
  const [page, setPage] = useState(1);
  const log = useAsync(() => getActivity(page), [page]);
  return (
    <AsyncView state={log} isEmpty={(d) => d.rows.length === 0} emptyTitle="No administrative activity recorded yet">{(d) => (<>
      <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Administrator</th><th>Action</th><th>Entity</th><th>Record</th><th>Detail</th></tr></thead><tbody>
        {d.rows.map((r) => <tr key={r.log_id}><td className="whitespace-nowrap">{dateTimeFmt(r.created_at)}</td><td>{r.admin?.full_name ?? '-'}</td><td><Badge text={r.action} tone="viewer" /></td><td>{r.entity}</td><td>{r.entity_id}</td>
          <td className="max-w-xs truncate text-xs text-slate-400">{r.details?.reason ?? r.details?.full_name ?? r.details?.team_name ?? r.details?.venue_name ?? r.details?.tournament_name ?? ''}</td></tr>)}</tbody></table></div>
      <Pagination page={page} pageSize={15} total={d.total} onPage={setPage} /></>)}</AsyncView>
  );
}
