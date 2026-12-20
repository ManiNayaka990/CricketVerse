-- =====================================================================
-- CricketVerse 003: statistics functions, views, analytics, standings
-- =====================================================================

create or replace function public.calc_batting_average(p_runs numeric, p_dismissals numeric) returns numeric
language sql immutable as $$
  select case when coalesce(p_dismissals,0) = 0 then null else round(p_runs / p_dismissals, 2) end;
$$;

create or replace function public.calc_strike_rate(p_runs numeric, p_balls numeric) returns numeric
language sql immutable as $$
  select case when coalesce(p_balls,0) = 0 then null else round(p_runs * 100.0 / p_balls, 2) end;
$$;

create or replace function public.calc_economy(p_runs numeric, p_legal_balls numeric) returns numeric
language sql immutable as $$
  select case when coalesce(p_legal_balls,0) = 0 then null else round(p_runs * 6.0 / p_legal_balls, 2) end;
$$;

create or replace function public.calc_bowling_average(p_runs numeric, p_wickets numeric) returns numeric
language sql immutable as $$
  select case when coalesce(p_wickets,0) = 0 then null else round(p_runs / p_wickets, 2) end;
$$;

create or replace function public.format_overs(p_legal_balls int) returns text
language sql immutable as $$
  select (coalesce(p_legal_balls,0) / 6)::text || '.' || (coalesce(p_legal_balls,0) % 6)::text;
$$;

-- ---------- views (security_invoker => RLS of the caller applies) ----------
create or replace view public.player_career_batting with (security_invoker = true) as
select bp.player_id,
       p.full_name,
       count(distinct i.match_id)::int                         as matches,
       count(*)::int                                           as innings,
       coalesce(sum(bp.runs),0)::int                           as runs,
       coalesce(sum(bp.balls_faced),0)::int                    as balls_faced,
       (count(*) filter (where not bp.is_out))::int            as not_outs,
       (count(*) filter (where bp.is_out))::int                as dismissals,
       max(bp.runs)::int                                       as highest_score,
       public.calc_batting_average(sum(bp.runs), count(*) filter (where bp.is_out)) as average,
       public.calc_strike_rate(sum(bp.runs), sum(bp.balls_faced))                   as strike_rate,
       coalesce(sum(bp.fours),0)::int                          as fours,
       coalesce(sum(bp.sixes),0)::int                          as sixes,
       (count(*) filter (where bp.runs >= 100))::int           as hundreds,
       (count(*) filter (where bp.runs between 50 and 99))::int as fifties
from public.batting_performances bp
join public.innings i on i.innings_id = bp.innings_id
join public.players p on p.player_id = bp.player_id
group by bp.player_id, p.full_name;

create or replace view public.player_career_bowling with (security_invoker = true) as
select bw.player_id,
       p.full_name,
       count(distinct i.match_id)::int                      as matches,
       count(*)::int                                        as innings,
       coalesce(sum(bw.legal_balls),0)::int                 as legal_balls,
       public.format_overs(coalesce(sum(bw.legal_balls),0)::int) as overs,
       coalesce(sum(bw.maidens),0)::int                     as maidens,
       coalesce(sum(bw.runs_conceded),0)::int               as runs_conceded,
       coalesce(sum(bw.wickets),0)::int                     as wickets,
       public.calc_economy(sum(bw.runs_conceded), sum(bw.legal_balls))   as economy,
       public.calc_bowling_average(sum(bw.runs_conceded), sum(bw.wickets)) as bowling_average,
       (count(*) filter (where bw.wickets >= 5))::int       as five_wicket_hauls,
       (array_agg(bw.wickets::text || '/' || bw.runs_conceded::text
                  order by bw.wickets desc, bw.runs_conceded asc))[1] as best_bowling
from public.bowling_performances bw
join public.innings i on i.innings_id = bw.innings_id
join public.players p on p.player_id = bw.player_id
group by bw.player_id, p.full_name;

create or replace view public.top_batsmen with (security_invoker = true) as
select (rank() over (order by runs desc))::int as player_rank, c.*
from public.player_career_batting c;

create or replace view public.top_bowlers with (security_invoker = true) as
select (rank() over (order by wickets desc, bowling_average asc nulls last))::int as player_rank, c.*
from public.player_career_bowling c;

create or replace view public.team_match_stats with (security_invoker = true) as
select t.team_id, t.team_name, t.short_name, t.team_type, t.logo_url,
       (count(m.match_id) filter (where m.status = 'Completed' and m.result_type is not null))::int as matches_played,
       (count(m.match_id) filter (where m.winner_team_id = t.team_id))::int                         as wins,
       (count(m.match_id) filter (where m.status = 'Completed' and m.result_type = 'Win'
                                    and m.winner_team_id <> t.team_id))::int                        as losses,
       (count(m.match_id) filter (where m.result_type = 'Draw'))::int                               as draws,
       (count(m.match_id) filter (where m.result_type = 'Tie'))::int                                as ties,
       (count(m.match_id) filter (where m.status = 'Abandoned' or m.result_type = 'No Result'))::int as no_results,
       round(100.0 * count(m.match_id) filter (where m.winner_team_id = t.team_id)
             / nullif(count(m.match_id) filter (where m.status = 'Completed' and m.result_type is not null), 0), 1) as win_percentage,
       (select coalesce(sum(i.total_runs),0) from public.innings i where i.batting_team_id = t.team_id)::int as runs_scored,
       (select coalesce(sum(i.wickets),0)    from public.innings i where i.bowling_team_id = t.team_id)::int as wickets_taken,
       (select count(*) from public.innings i where i.batting_team_id = t.team_id and i.innings_status <> 'Not Started')::int as innings_batted
from public.teams t
left join public.match_teams mt on mt.team_id = t.team_id
left join public.matches m on m.match_id = mt.match_id
group by t.team_id;

create or replace view public.team_performance_summary with (security_invoker = true) as
select s.*,
       case when s.innings_batted = 0 then null else round(s.runs_scored::numeric / s.innings_batted, 1) end as avg_runs_per_innings
from public.team_match_stats s;

-- overview of matches with names, teams and innings scores (used by lists and dashboards)
create or replace view public.match_overview with (security_invoker = true) as
select m.match_id, m.match_number, m.match_date, m.start_time, m.status, m.result_type, m.result_summary,
       m.winner_team_id, m.toss_winner_team_id, m.toss_decision,
       m.format_id, f.format_name, f.max_overs,
       m.venue_id, v.venue_name, v.city,
       m.season_id, s.season_name, s.tournament_id, t.tournament_name,
       coalesce((select array_agg(mt.team_id order by mt.match_team_id) from public.match_teams mt where mt.match_id = m.match_id), '{}'::bigint[]) as team_ids,
       coalesce((select jsonb_agg(jsonb_build_object('team_id', tm.team_id, 'team_name', tm.team_name,
                                                      'short_name', tm.short_name, 'logo_url', tm.logo_url)
                                 order by mt.match_team_id)
                 from public.match_teams mt join public.teams tm on tm.team_id = mt.team_id
                 where mt.match_id = m.match_id), '[]'::jsonb) as teams,
       coalesce((select jsonb_agg(jsonb_build_object('innings_id', i.innings_id, 'innings_number', i.innings_number,
                                                      'batting_team_id', i.batting_team_id, 'total_runs', i.total_runs,
                                                      'wickets', i.wickets, 'legal_balls', i.legal_balls,
                                                      'status', i.innings_status)
                                 order by i.innings_number)
                 from public.innings i where i.match_id = m.match_id), '[]'::jsonb) as innings
from public.matches m
join public.cricket_formats f on f.format_id = m.format_id
left join public.venues v on v.venue_id = m.venue_id
left join public.tournament_seasons s on s.season_id = m.season_id
left join public.tournaments t on t.tournament_id = s.tournament_id;

create or replace view public.top_individual_scores with (security_invoker = true) as
select bp.player_id, p.full_name as player_name, bp.runs, bp.balls_faced, bp.is_out,
       m.match_id, m.match_date, bt.short_name as team
from public.batting_performances bp
join public.players p on p.player_id = bp.player_id
join public.innings i on i.innings_id = bp.innings_id
join public.matches m on m.match_id = i.match_id
join public.teams bt on bt.team_id = i.batting_team_id
order by bp.runs desc, bp.balls_faced asc;

create or replace view public.best_bowling_performances with (security_invoker = true) as
select bw.player_id, p.full_name as player_name, bw.wickets, bw.runs_conceded, bw.legal_balls,
       m.match_id, m.match_date, bt.short_name as team
from public.bowling_performances bw
join public.players p on p.player_id = bw.player_id
join public.innings i on i.innings_id = bw.innings_id
join public.matches m on m.match_id = i.match_id
join public.teams bt on bt.team_id = i.bowling_team_id
order by bw.wickets desc, bw.runs_conceded asc;

-- fall of wickets, computed from the ball-by-ball record
create or replace view public.fall_of_wickets with (security_invoker = true) as
with r as (
  select d.*,
         sum(d.total_runs) over (partition by d.innings_id order by d.sequence_no) as score_after,
         count(*) filter (where d.is_legal) over (partition by d.innings_id order by d.sequence_no) as legal_after,
         count(*) filter (where d.is_wicket) over (partition by d.innings_id order by d.sequence_no) as wicket_no
  from public.deliveries d
  where not d.voided
)
select innings_id, wicket_no::int, dismissed_player_id as player_id, score_after::int as score,
       public.format_overs(legal_after::int) as overs, dismissal_type
from r
where is_wicket;

-- ---------- career statistics ----------
create or replace function public.player_career_stats(p_player_id bigint) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'batting',  (select to_jsonb(b) from public.player_career_batting b where b.player_id = p_player_id),
    'bowling',  (select to_jsonb(w) from public.player_career_bowling w where w.player_id = p_player_id),
    'fielding', (select jsonb_build_object('catches', coalesce(sum(catches),0), 'stumpings', coalesce(sum(stumpings),0),
                                           'run_outs', coalesce(sum(run_outs),0))
                 from public.fielding_performances where player_id = p_player_id),
    'matches',  (select count(distinct i.match_id) from public.innings i where i.innings_id in (
                   select innings_id from public.batting_performances  where player_id = p_player_id
                   union select innings_id from public.bowling_performances  where player_id = p_player_id
                   union select innings_id from public.fielding_performances where player_id = p_player_id))
  );
$$;

create or replace function public.team_match_statistics(p_team_id bigint) returns setof public.team_match_stats
language sql stable as $$
  select * from public.team_match_stats where team_id = p_team_id;
$$;

-- ---------- dashboard / admin counters ----------
create or replace function public.dashboard_summary() returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'players',          (select count(*) from public.players),
    'teams',            (select count(*) from public.teams),
    'matches',          (select count(*) from public.matches),
    'tournaments',      (select count(*) from public.tournaments),
    'live_matches',     (select count(*) from public.matches where status = 'Live'),
    'active_campaigns', (select count(*) from public.auction_campaigns where status = 'Active' and end_time > now())
  );
$$;

-- ---------- tournament standings ----------
create or replace function public.tournament_standings(p_season_id bigint)
returns table (team_id bigint, team_name text, short_name text, played int, won int, lost int, tied int,
               drawn int, no_result int, points int, net_run_rate numeric, matches_included int, matches_total int)
language sql stable as $$
  with mt as (
    select m.match_id, m.winner_team_id, m.result_type, f.max_overs, x.team_id
    from public.matches m
    join public.cricket_formats f on f.format_id = m.format_id
    join public.match_teams x on x.match_id = m.match_id
    where m.season_id = p_season_id and m.status in ('Completed','Abandoned') and m.result_type is not null
  ),
  agg as (
    select team_id,
      (count(*) filter (where result_type in ('Win','Tie','Draw')))::int as played,
      (count(*) filter (where result_type = 'Win' and winner_team_id = team_id))::int as won,
      (count(*) filter (where result_type = 'Win' and winner_team_id <> team_id))::int as lost,
      (count(*) filter (where result_type = 'Tie'))::int as tied,
      (count(*) filter (where result_type = 'Draw'))::int as drawn,
      (count(*) filter (where result_type = 'No Result'))::int as nr,
      (sum(case
          when result_type = 'Win' and winner_team_id = team_id then case when max_overs is null then 12 else 2 end
          when result_type = 'Tie'  then case when max_overs is null then 6 else 1 end
          when result_type = 'Draw' then 4
          when result_type = 'No Result' then case when max_overs is null then 4 else 1 end
          else 0 end))::int as pts,
      count(distinct match_id)::int as included
    from mt group by team_id
  ),
  inn as (
    select mt.team_id, i.batting_team_id, i.total_runs,
           case when i.wickets >= 10 then mt.max_overs * 6 else i.legal_balls end as balls
    from mt join public.innings i on i.match_id = mt.match_id
    where mt.max_overs is not null and mt.result_type in ('Win','Tie')
  ),
  nrr as (
    select team_id,
      round(
        coalesce(sum(total_runs) filter (where batting_team_id = team_id), 0) * 6.0
          / nullif(sum(balls) filter (where batting_team_id = team_id), 0)
        - coalesce(sum(total_runs) filter (where batting_team_id <> team_id), 0) * 6.0
          / nullif(sum(balls) filter (where batting_team_id <> team_id), 0), 3) as net_run_rate
    from inn group by team_id
  ),
  teams_in as (
    select distinct x.team_id from public.match_teams x
    join public.matches m on m.match_id = x.match_id where m.season_id = p_season_id
  )
  select t.team_id, t.team_name, t.short_name,
         coalesce(a.played,0), coalesce(a.won,0), coalesce(a.lost,0), coalesce(a.tied,0),
         coalesce(a.drawn,0), coalesce(a.nr,0), coalesce(a.pts,0), n.net_run_rate,
         coalesce(a.included,0),
         (select count(*) from public.matches mm where mm.season_id = p_season_id)::int
  from teams_in ti
  join public.teams t on t.team_id = ti.team_id
  left join agg a on a.team_id = t.team_id
  left join nrr n on n.team_id = t.team_id
  order by coalesce(a.pts,0) desc, coalesce(a.won,0) desc, n.net_run_rate desc nulls last, t.team_name;
$$;

-- ---------- tournament leaders ----------
create or replace function public.tournament_top_batters(p_tournament_id bigint, p_season_id bigint default null, p_limit int default 5)
returns table (player_id bigint, player_name text, runs int, balls_faced int, innings int)
language sql stable as $$
  select bp.player_id, p.full_name, sum(bp.runs)::int, sum(bp.balls_faced)::int, count(*)::int
  from public.batting_performances bp
  join public.innings i on i.innings_id = bp.innings_id
  join public.matches m on m.match_id = i.match_id
  join public.tournament_seasons s on s.season_id = m.season_id
  join public.players p on p.player_id = bp.player_id
  where s.tournament_id = p_tournament_id and (p_season_id is null or s.season_id = p_season_id)
  group by bp.player_id, p.full_name
  order by sum(bp.runs) desc
  limit p_limit;
$$;

create or replace function public.tournament_top_bowlers(p_tournament_id bigint, p_season_id bigint default null, p_limit int default 5)
returns table (player_id bigint, player_name text, wickets int, runs_conceded int, legal_balls int)
language sql stable as $$
  select bw.player_id, p.full_name, sum(bw.wickets)::int, sum(bw.runs_conceded)::int, sum(bw.legal_balls)::int
  from public.bowling_performances bw
  join public.innings i on i.innings_id = bw.innings_id
  join public.matches m on m.match_id = i.match_id
  join public.tournament_seasons s on s.season_id = m.season_id
  join public.players p on p.player_id = bw.player_id
  where s.tournament_id = p_tournament_id and (p_season_id is null or s.season_id = p_season_id)
  group by bw.player_id, p.full_name
  order by sum(bw.wickets) desc, sum(bw.runs_conceded) asc
  limit p_limit;
$$;

-- ---------- analytics (filters are applied inside the database) ----------
create or replace function public.filtered_match_ids(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null)
returns table (match_id bigint)
language sql stable as $$
  select m.match_id
  from public.matches m
  left join public.tournament_seasons s on s.season_id = m.season_id
  where m.match_date between coalesce(p_from, date '1900-01-01') and coalesce(p_to, date '2999-12-31')
    and (p_format_id     is null or m.format_id = p_format_id)
    and (p_season_id     is null or m.season_id = p_season_id)
    and (p_tournament_id is null or s.tournament_id = p_tournament_id);
$$;

create or replace function public.analytics_player_leaders(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null,
  p_team_id bigint default null, p_player_id bigint default null)
returns table (player_id bigint, player_name text, runs int, balls_faced int, bat_innings int, dismissals int,
               batting_average numeric, strike_rate numeric, wickets int, bowl_balls int, runs_conceded int,
               economy numeric, bowling_average numeric)
language sql stable as $$
  with fm as (select * from public.filtered_match_ids(p_from, p_to, p_format_id, p_tournament_id, p_season_id)),
  bat as (
    select bp.player_id, sum(bp.runs)::int as runs, sum(bp.balls_faced)::int as balls_faced,
           count(*)::int as bat_innings, (count(*) filter (where bp.is_out))::int as dismissals
    from public.batting_performances bp
    join public.innings i on i.innings_id = bp.innings_id
    join fm on fm.match_id = i.match_id
    where (p_team_id is null or i.batting_team_id = p_team_id)
      and (p_player_id is null or bp.player_id = p_player_id)
    group by bp.player_id
  ),
  bowl as (
    select bw.player_id, sum(bw.wickets)::int as wickets, sum(bw.legal_balls)::int as bowl_balls,
           sum(bw.runs_conceded)::int as runs_conceded
    from public.bowling_performances bw
    join public.innings i on i.innings_id = bw.innings_id
    join fm on fm.match_id = i.match_id
    where (p_team_id is null or i.bowling_team_id = p_team_id)
      and (p_player_id is null or bw.player_id = p_player_id)
    group by bw.player_id
  )
  select pl.player_id, pl.full_name,
         coalesce(bat.runs,0), coalesce(bat.balls_faced,0), coalesce(bat.bat_innings,0), coalesce(bat.dismissals,0),
         public.calc_batting_average(bat.runs, bat.dismissals), public.calc_strike_rate(bat.runs, bat.balls_faced),
         coalesce(bowl.wickets,0), coalesce(bowl.bowl_balls,0), coalesce(bowl.runs_conceded,0),
         public.calc_economy(bowl.runs_conceded, bowl.bowl_balls), public.calc_bowling_average(bowl.runs_conceded, bowl.wickets)
  from bat
  full join bowl on bowl.player_id = bat.player_id
  join public.players pl on pl.player_id = coalesce(bat.player_id, bowl.player_id);
$$;

create or replace function public.analytics_batting_innings(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null,
  p_team_id bigint default null, p_player_id bigint default null, p_limit int default 10)
returns table (player_id bigint, player_name text, runs int, balls_faced int, is_out boolean,
               match_id bigint, match_date date, team text)
language sql stable as $$
  with fm as (select * from public.filtered_match_ids(p_from, p_to, p_format_id, p_tournament_id, p_season_id))
  select bp.player_id, p.full_name, bp.runs, bp.balls_faced, bp.is_out, m.match_id, m.match_date, t.short_name
  from public.batting_performances bp
  join public.innings i on i.innings_id = bp.innings_id
  join fm on fm.match_id = i.match_id
  join public.matches m on m.match_id = i.match_id
  join public.players p on p.player_id = bp.player_id
  join public.teams t on t.team_id = i.batting_team_id
  where (p_team_id is null or i.batting_team_id = p_team_id)
    and (p_player_id is null or bp.player_id = p_player_id)
  order by bp.runs desc, bp.balls_faced asc
  limit p_limit;
$$;

create or replace function public.analytics_bowling_innings(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null,
  p_team_id bigint default null, p_player_id bigint default null, p_limit int default 10)
returns table (player_id bigint, player_name text, wickets int, runs_conceded int, legal_balls int,
               match_id bigint, match_date date, team text)
language sql stable as $$
  with fm as (select * from public.filtered_match_ids(p_from, p_to, p_format_id, p_tournament_id, p_season_id))
  select bw.player_id, p.full_name, bw.wickets, bw.runs_conceded, bw.legal_balls, m.match_id, m.match_date, t.short_name
  from public.bowling_performances bw
  join public.innings i on i.innings_id = bw.innings_id
  join fm on fm.match_id = i.match_id
  join public.matches m on m.match_id = i.match_id
  join public.players p on p.player_id = bw.player_id
  join public.teams t on t.team_id = i.bowling_team_id
  where (p_team_id is null or i.bowling_team_id = p_team_id)
    and (p_player_id is null or bw.player_id = p_player_id)
  order by bw.wickets desc, bw.runs_conceded asc
  limit p_limit;
$$;

create or replace function public.analytics_team_stats(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null, p_team_id bigint default null)
returns table (team_id bigint, team_name text, short_name text, matches int, wins int, losses int, draws int,
               ties int, no_results int, win_pct numeric, runs_scored int, wickets_taken int)
language sql stable as $$
  with fm as (select * from public.filtered_match_ids(p_from, p_to, p_format_id, p_tournament_id, p_season_id)),
  tm as (
    select x.team_id, m.match_id, m.status, m.result_type, m.winner_team_id
    from fm join public.matches m on m.match_id = fm.match_id
    join public.match_teams x on x.match_id = m.match_id
  ),
  res as (
    select team_id,
      (count(*) filter (where status = 'Completed' and result_type is not null))::int as played,
      (count(*) filter (where winner_team_id = team_id))::int as wins,
      (count(*) filter (where status = 'Completed' and result_type = 'Win' and winner_team_id <> team_id))::int as losses,
      (count(*) filter (where result_type = 'Draw'))::int as draws,
      (count(*) filter (where result_type = 'Tie'))::int as ties,
      (count(*) filter (where status = 'Abandoned' or result_type = 'No Result'))::int as nr
    from tm group by team_id
  ),
  bat as (select i.batting_team_id as team_id, sum(i.total_runs)::int as runs
          from public.innings i join fm on fm.match_id = i.match_id group by 1),
  bowl as (select i.bowling_team_id as team_id, sum(i.wickets)::int as wkts
           from public.innings i join fm on fm.match_id = i.match_id group by 1)
  select t.team_id, t.team_name, t.short_name, res.played, res.wins, res.losses, res.draws, res.ties, res.nr,
         round(100.0 * res.wins / nullif(res.played,0), 1),
         coalesce(bat.runs,0), coalesce(bowl.wkts,0)
  from res
  join public.teams t on t.team_id = res.team_id
  left join bat on bat.team_id = res.team_id
  left join bowl on bowl.team_id = res.team_id
  where p_team_id is null or t.team_id = p_team_id
  order by res.wins desc, t.team_name;
$$;

create or replace function public.analytics_match_breakdown(
  p_from date default null, p_to date default null, p_format_id bigint default null,
  p_tournament_id bigint default null, p_season_id bigint default null, p_team_id bigint default null)
returns jsonb
language sql stable as $$
  with fm as (select * from public.filtered_match_ids(p_from, p_to, p_format_id, p_tournament_id, p_season_id)),
  mm as (
    select m.match_id, m.status, m.result_type, f.format_name,
           coalesce(v.venue_name, 'Unassigned') as venue_name,
           coalesce(t.tournament_name, 'Bilateral / unassigned') as tournament_name,
           coalesce(s.season_name, '-') as season_name
    from fm join public.matches m on m.match_id = fm.match_id
    join public.cricket_formats f on f.format_id = m.format_id
    left join public.venues v on v.venue_id = m.venue_id
    left join public.tournament_seasons s on s.season_id = m.season_id
    left join public.tournaments t on t.tournament_id = s.tournament_id
    where p_team_id is null or exists (select 1 from public.match_teams x where x.match_id = m.match_id and x.team_id = p_team_id)
  )
  select jsonb_build_object(
    'by_format',     coalesce((select jsonb_agg(jsonb_build_object('name', format_name, 'count', c) order by c desc)
                               from (select format_name, count(*) c from mm group by 1) x), '[]'::jsonb),
    'by_tournament', coalesce((select jsonb_agg(jsonb_build_object('name', tournament_name, 'count', c) order by c desc)
                               from (select tournament_name, count(*) c from mm group by 1) x), '[]'::jsonb),
    'by_status',     coalesce((select jsonb_agg(jsonb_build_object('name', status, 'count', c) order by c desc)
                               from (select status, count(*) c from mm group by 1) x), '[]'::jsonb),
    'by_venue',      coalesce((select jsonb_agg(jsonb_build_object('name', venue_name, 'count', c) order by c desc)
                               from (select venue_name, count(*) c from mm group by 1) x), '[]'::jsonb),
    'results_by_season', coalesce((select jsonb_agg(jsonb_build_object('name', season_label, 'wins', w, 'ties', ti, 'draws', d, 'no_results', n) order by season_label)
                               from (select tournament_name || ' ' || season_name as season_label,
                                            count(*) filter (where result_type = 'Win') w,
                                            count(*) filter (where result_type = 'Tie') ti,
                                            count(*) filter (where result_type = 'Draw') d,
                                            count(*) filter (where result_type = 'No Result') n
                                     from mm where result_type is not null group by 1) x), '[]'::jsonb)
  );
$$;
