-- =====================================================================
-- CricketVerse 004: administrative workflows and transactional scoring
-- Every function runs in ONE transaction: any failure rolls everything back.
-- =====================================================================

create or replace function public.player_in_team(p_player_id bigint, p_team_id bigint, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.player_team_history h
    where h.player_id = p_player_id and h.team_id = p_team_id
      and h.start_date <= p_date and (h.end_date is null or h.end_date >= p_date));
$$;

-- ---------- create a match with its two teams (validated) ----------
create or replace function public.create_match(
  p_season_id bigint, p_format_id bigint, p_venue_id bigint, p_match_number int,
  p_match_date date, p_start_time time, p_team_ids bigint[],
  p_toss_winner_team_id bigint default null, p_toss_decision text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint; v_t_format bigint; v_t_type text; v_bad int;
begin
  perform public.require_admin();
  if array_length(p_team_ids, 1) is distinct from 2 or p_team_ids[1] = p_team_ids[2] then
    perform public.biz_error('A match needs exactly two different teams');
  end if;
  if (select count(*) from public.teams where team_id = any(p_team_ids)) <> 2 then
    perform public.biz_error('One of the selected teams does not exist');
  end if;
  if not exists (select 1 from public.cricket_formats where format_id = p_format_id) then
    perform public.biz_error('Unknown cricket format');
  end if;
  if p_match_date is null then perform public.biz_error('Match date is required'); end if;

  if p_season_id is not null then
    select t.format_id, t.tournament_type into v_t_format, v_t_type
    from public.tournament_seasons s join public.tournaments t on t.tournament_id = s.tournament_id
    where s.season_id = p_season_id;
    if not found then perform public.biz_error('Season not found'); end if;
    if v_t_format <> p_format_id then
      perform public.biz_error('The match format does not match the tournament format');
    end if;
    select count(*) into v_bad from public.teams where team_id = any(p_team_ids) and team_type <> v_t_type;
    if v_bad > 0 then
      perform public.biz_error('Both teams must be ' || v_t_type || ' teams for this tournament');
    end if;
  elsif (select count(distinct team_type) from public.teams where team_id = any(p_team_ids)) > 1 then
    perform public.biz_error('Both teams must be of the same type');
  end if;

  if (p_toss_winner_team_id is null) <> (p_toss_decision is null) then
    perform public.biz_error('Provide both the toss winner and the toss decision');
  end if;
  if p_toss_winner_team_id is not null and p_toss_winner_team_id <> all(p_team_ids) then
    perform public.biz_error('The toss winner must be one of the two teams');
  end if;

  insert into public.matches (season_id, format_id, venue_id, match_number, match_date, start_time,
                              toss_winner_team_id, toss_decision)
  values (p_season_id, p_format_id, p_venue_id, p_match_number, p_match_date, p_start_time,
          p_toss_winner_team_id, p_toss_decision)
  returning match_id into v_id;

  insert into public.match_teams (match_id, team_id, innings_order) values
    (v_id, p_team_ids[1], 1), (v_id, p_team_ids[2], 2);
  return v_id;
end $$;

-- ---------- add an innings ----------
create or replace function public.create_innings(p_match_id bigint, p_batting_team_id bigint, p_innings_number int)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_m public.matches%rowtype; v_max_innings int; v_max_overs int; v_bowling bigint; v_last int; v_id bigint;
begin
  perform public.require_admin();
  select * into v_m from public.matches where match_id = p_match_id for update;
  if not found then perform public.biz_error('Match not found'); end if;
  if v_m.status not in ('Scheduled','Live') then
    perform public.biz_error('Innings can only be added to scheduled or live matches');
  end if;
  select max_innings, max_overs into v_max_innings, v_max_overs from public.cricket_formats where format_id = v_m.format_id;
  select coalesce(max(innings_number),0) into v_last from public.innings where match_id = p_match_id;
  if p_innings_number <> v_last + 1 then
    perform public.biz_error('The next innings number must be ' || (v_last + 1));
  end if;
  if p_innings_number > v_max_innings then
    perform public.biz_error('This format allows at most ' || v_max_innings || ' innings');
  end if;
  if exists (select 1 from public.innings where match_id = p_match_id and innings_status <> 'Completed') then
    perform public.biz_error('Complete the current innings before adding another');
  end if;
  if not exists (select 1 from public.match_teams where match_id = p_match_id and team_id = p_batting_team_id) then
    perform public.biz_error('The batting team is not part of this match');
  end if;
  if v_max_overs is not null and p_innings_number = 2 and exists (
       select 1 from public.innings where match_id = p_match_id and innings_number = 1 and batting_team_id = p_batting_team_id) then
    perform public.biz_error('In a limited-overs match the other team must bat in the second innings');
  end if;
  select team_id into v_bowling from public.match_teams where match_id = p_match_id and team_id <> p_batting_team_id limit 1;
  insert into public.innings (match_id, batting_team_id, bowling_team_id, innings_number)
  values (p_match_id, p_batting_team_id, v_bowling, p_innings_number)
  returning innings_id into v_id;
  return v_id;
end $$;

-- ---------- automatic result for limited-overs matches ----------
create or replace function public.apply_limited_overs_result(p_match_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_max_overs int; i1 public.innings%rowtype; i2 public.innings%rowtype; v_name text; v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where match_id = p_match_id;
  select max_overs into v_max_overs from public.cricket_formats where format_id = v_m.format_id;
  if v_max_overs is null then return; end if;      -- Tests / first-class: result is set manually
  select * into i1 from public.innings where match_id = p_match_id and innings_number = 1;
  select * into i2 from public.innings where match_id = p_match_id and innings_number = 2;
  if i1.innings_id is not null and i2.innings_id is not null
     and i1.innings_status = 'Completed' and i2.innings_status = 'Completed' then
    if i2.total_runs > i1.total_runs then
      select team_name into v_name from public.teams where team_id = i2.batting_team_id;
      update public.matches set status = 'Completed', result_type = 'Win', winner_team_id = i2.batting_team_id,
        result_summary = v_name || ' won by ' || (10 - i2.wickets) || ' wicket' || case when 10 - i2.wickets = 1 then '' else 's' end ||
                         ' (' || (v_max_overs * 6 - i2.legal_balls) || ' balls remaining)'
      where match_id = p_match_id;
    elsif i2.total_runs < i1.total_runs then
      select team_name into v_name from public.teams where team_id = i1.batting_team_id;
      update public.matches set status = 'Completed', result_type = 'Win', winner_team_id = i1.batting_team_id,
        result_summary = v_name || ' won by ' || (i1.total_runs - i2.total_runs) || ' run' ||
                         case when i1.total_runs - i2.total_runs = 1 then '' else 's' end
      where match_id = p_match_id;
    else
      update public.matches set status = 'Completed', result_type = 'Tie', winner_team_id = null,
        result_summary = 'Match tied' where match_id = p_match_id;
    end if;
  elsif v_m.status = 'Completed' and v_m.result_type in ('Win','Tie') then
    -- a correction re-opened the chase: revert the automatic result
    update public.matches set status = 'Live', result_type = null, winner_team_id = null, result_summary = null
    where match_id = p_match_id;
  end if;
end $$;

-- ---------- rebuild every derived figure of an innings from its deliveries ----------
create or replace function public.recompute_innings(p_innings_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_i public.innings%rowtype; v_max_overs int;
  v_total int; v_wk int; v_lb int; v_ex int; v_n int; v_status text; v_target int; v_match_status text;
begin
  select * into v_i from public.innings where innings_id = p_innings_id;
  if not found then return; end if;

  select coalesce(sum(total_runs),0), count(*) filter (where is_wicket), count(*) filter (where is_legal),
         coalesce(sum(extra_runs),0), count(*)
    into v_total, v_wk, v_lb, v_ex, v_n
  from public.deliveries where innings_id = p_innings_id and not voided;

  -- batting
  delete from public.batting_performances where innings_id = p_innings_id;
  with d as (select * from public.deliveries where innings_id = p_innings_id and not voided),
  pin as (
    select striker_id as pid from d union select non_striker_id from d
    union select dismissed_player_id from d where dismissed_player_id is not null
  )
  insert into public.batting_performances (innings_id, player_id, runs, balls_faced, fours, sixes, is_out, dismissal_type)
  select p_innings_id, pin.pid,
    coalesce((select sum(batter_runs) from d where d.striker_id = pin.pid), 0),
    (select count(*) from d where d.striker_id = pin.pid and coalesce(d.extra_type,'') <> 'wide'),
    (select count(*) from d where d.striker_id = pin.pid and d.batter_runs = 4 and d.is_boundary),
    (select count(*) from d where d.striker_id = pin.pid and d.batter_runs = 6),
    exists (select 1 from d where d.dismissed_player_id = pin.pid),
    (select d.dismissal_type from d where d.dismissed_player_id = pin.pid limit 1)
  from pin;

  -- bowling (byes and leg-byes are NOT charged to the bowler; run outs etc. are NOT bowler wickets)
  delete from public.bowling_performances where innings_id = p_innings_id;
  with d as (select * from public.deliveries where innings_id = p_innings_id and not voided),
  ov as (
    select bowler_id, over_number,
           count(*) filter (where is_legal) as lb,
           sum(batter_runs + case when extra_type in ('wide','noball') then extra_runs else 0 end) as rc
    from d group by bowler_id, over_number
  ),
  mdn as (select bowler_id, count(*) filter (where lb = 6 and rc = 0) as maidens from ov group by bowler_id)
  insert into public.bowling_performances (innings_id, player_id, legal_balls, maidens, runs_conceded, wickets, wides, no_balls)
  select p_innings_id, d.bowler_id,
         count(*) filter (where d.is_legal),
         coalesce(max(mdn.maidens), 0),
         sum(d.batter_runs + case when d.extra_type in ('wide','noball') then d.extra_runs else 0 end),
         count(*) filter (where d.is_wicket and d.dismissal_type in ('bowled','caught','lbw','stumped','hit wicket','caught and bowled')),
         count(*) filter (where d.extra_type = 'wide'),
         count(*) filter (where d.extra_type = 'noball')
  from d left join mdn on mdn.bowler_id = d.bowler_id
  group by d.bowler_id;

  -- fielding
  delete from public.fielding_performances where innings_id = p_innings_id;
  with d as (
    select dismissal_type, case when dismissal_type = 'caught and bowled' then bowler_id else fielder_id end as fid
    from public.deliveries where innings_id = p_innings_id and not voided and is_wicket
  )
  insert into public.fielding_performances (innings_id, player_id, catches, stumpings, run_outs)
  select p_innings_id, fid,
         count(*) filter (where dismissal_type in ('caught','caught and bowled')),
         count(*) filter (where dismissal_type = 'stumped'),
         count(*) filter (where dismissal_type = 'run out')
  from d where fid is not null group by fid;

  -- innings status
  select max_overs into v_max_overs from public.matches m
    join public.cricket_formats f on f.format_id = m.format_id where m.match_id = v_i.match_id;
  v_status := case when v_n = 0 then 'Not Started' else 'In Progress' end;
  if v_i.declared or v_wk >= 10 or (v_max_overs is not null and v_lb >= v_max_overs * 6) then
    v_status := 'Completed';
  end if;
  if v_max_overs is not null and v_i.innings_number = 2 then
    select total_runs into v_target from public.innings where match_id = v_i.match_id and innings_number = 1;
    if v_target is not null and v_total > v_target then v_status := 'Completed'; end if;
  end if;

  update public.innings
     set total_runs = v_total, wickets = v_wk, legal_balls = v_lb, extras = v_ex, innings_status = v_status
   where innings_id = p_innings_id;

  select status into v_match_status from public.matches where match_id = v_i.match_id;
  if v_n > 0 and v_match_status = 'Scheduled' then
    update public.matches set status = 'Live' where match_id = v_i.match_id;
  end if;
  perform public.apply_limited_overs_result(v_i.match_id);
end $$;

-- ---------- record one delivery (validated, transactional) ----------
create or replace function public.record_delivery(
  p_innings_id bigint, p_expected_sequence int,
  p_striker_id bigint, p_non_striker_id bigint, p_bowler_id bigint,
  p_batter_runs int default 0, p_extra_type text default null, p_extra_runs int default 0,
  p_is_wicket boolean default false, p_dismissed_player_id bigint default null,
  p_dismissal_type text default null, p_fielder_id bigint default null, p_all_run boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_i public.innings%rowtype; v_m public.matches%rowtype; v_max_overs int;
  v_next int; v_legal int; v_over int; v_ball int; v_is_legal boolean; v_extra int; v_wk int;
  v_over_bowler bigint; v_prev_bowler bigint; v_id bigint; v_fielder bigint;
begin
  perform public.require_admin();

  select * into v_i from public.innings where innings_id = p_innings_id for update;
  if not found then perform public.biz_error('Innings not found'); end if;
  select * into v_m from public.matches where match_id = v_i.match_id for update;
  if v_m.status not in ('Scheduled','Live') then
    perform public.biz_error('This match is not open for scoring (' || v_m.status || ')');
  end if;
  if v_i.innings_status = 'Completed' then perform public.biz_error('This innings is already completed'); end if;
  if exists (select 1 from public.innings where match_id = v_i.match_id
             and innings_number < v_i.innings_number and innings_status <> 'Completed') then
    perform public.biz_error('The previous innings is not completed');
  end if;
  select max_overs into v_max_overs from public.cricket_formats where format_id = v_m.format_id;

  -- players
  if p_striker_id = p_non_striker_id then perform public.biz_error('Striker and non-striker must be different'); end if;
  if p_bowler_id in (p_striker_id, p_non_striker_id) then perform public.biz_error('The bowler cannot be a batter at the crease'); end if;
  if not public.player_in_team(p_striker_id, v_i.batting_team_id, v_m.match_date) then
    perform public.biz_error('The striker is not in the batting squad'); end if;
  if not public.player_in_team(p_non_striker_id, v_i.batting_team_id, v_m.match_date) then
    perform public.biz_error('The non-striker is not in the batting squad'); end if;
  if not public.player_in_team(p_bowler_id, v_i.bowling_team_id, v_m.match_date) then
    perform public.biz_error('The bowler is not in the bowling squad'); end if;
  if exists (select 1 from public.deliveries where innings_id = p_innings_id and not voided and is_wicket
             and dismissed_player_id in (p_striker_id, p_non_striker_id)) then
    perform public.biz_error('A dismissed batter cannot bat again'); end if;

  -- sequence & position (prevents duplicate / out-of-order entries)
  select coalesce(max(sequence_no), 0) + 1 into v_next from public.deliveries where innings_id = p_innings_id;
  if p_expected_sequence is distinct from v_next then
    perform public.biz_error('The scoreboard has changed. Refresh and enter the ball again.');
  end if;
  select count(*) into v_legal from public.deliveries where innings_id = p_innings_id and not voided and is_legal;
  select count(*) into v_wk from public.deliveries where innings_id = p_innings_id and not voided and is_wicket;
  if v_wk >= 10 then perform public.biz_error('All ten wickets have fallen'); end if;
  if v_max_overs is not null and v_legal >= v_max_overs * 6 then
    perform public.biz_error('The innings has used all of its overs'); end if;
  v_over := v_legal / 6;
  v_ball := v_legal % 6 + 1;

  -- runs and extras
  if p_batter_runs < 0 or p_batter_runs > 7 then perform public.biz_error('Batter runs must be between 0 and 7'); end if;
  if p_extra_type is null then
    if coalesce(p_extra_runs,0) <> 0 then perform public.biz_error('Extra runs need an extra type'); end if;
    v_extra := 0;
  elsif p_extra_type = 'wide' then
    if p_batter_runs <> 0 then perform public.biz_error('Batter runs cannot be scored off a wide'); end if;
    if coalesce(p_extra_runs,0) < 1 or p_extra_runs > 6 then perform public.biz_error('A wide carries 1 to 6 runs'); end if;
    v_extra := p_extra_runs;
  elsif p_extra_type = 'noball' then
    v_extra := 1;   -- penalty run; runs off the bat are batter runs (byes off a no-ball are not supported)
  elsif p_extra_type in ('bye','legbye') then
    if p_batter_runs <> 0 then perform public.biz_error('Batter runs cannot be scored with byes or leg-byes'); end if;
    if coalesce(p_extra_runs,0) < 1 or p_extra_runs > 5 then perform public.biz_error('Byes and leg-byes carry 1 to 5 runs'); end if;
    v_extra := p_extra_runs;
  else
    perform public.biz_error('Unknown extra type');
  end if;
  v_is_legal := p_extra_type is null or p_extra_type in ('bye','legbye');

  -- bowler continuity
  select bowler_id into v_over_bowler from public.deliveries
    where innings_id = p_innings_id and not voided and over_number = v_over order by sequence_no limit 1;
  if v_over_bowler is not null then
    if v_over_bowler <> p_bowler_id then perform public.biz_error('The over must be completed by the same bowler'); end if;
  else
    select bowler_id into v_prev_bowler from public.deliveries
      where innings_id = p_innings_id and not voided and over_number < v_over order by sequence_no desc limit 1;
    if v_prev_bowler = p_bowler_id then perform public.biz_error('A bowler cannot bowl two consecutive overs'); end if;
  end if;

  -- wicket rules
  v_fielder := p_fielder_id;
  if p_is_wicket then
    if p_dismissed_player_id is null or p_dismissal_type is null then
      perform public.biz_error('Select the dismissed batter and the dismissal type'); end if;
    if p_dismissal_type not in ('bowled','caught','lbw','run out','stumped','hit wicket','caught and bowled',
                                'obstructing the field','handled the ball','hit the ball twice') then
      perform public.biz_error('Unknown dismissal type'); end if;
    if p_dismissed_player_id not in (p_striker_id, p_non_striker_id) then
      perform public.biz_error('The dismissed player must be one of the batters at the crease'); end if;
    if p_dismissal_type in ('bowled','caught','lbw','stumped','hit wicket','caught and bowled')
       and p_dismissed_player_id <> p_striker_id then
      perform public.biz_error('Only the striker can be dismissed in this way'); end if;
    if p_extra_type = 'wide' and p_dismissal_type not in ('stumped','run out','hit wicket') then
      perform public.biz_error('Only stumped, run out or hit wicket are possible off a wide'); end if;
    if p_extra_type = 'noball' and p_dismissal_type not in ('run out','obstructing the field','handled the ball','hit the ball twice') then
      perform public.biz_error('Only run out or obstruction-type dismissals are possible off a no-ball'); end if;
    if p_extra_type in ('bye','legbye') and p_dismissal_type not in ('run out','obstructing the field','handled the ball') then
      perform public.biz_error('Only a run out or obstruction is possible with byes or leg-byes'); end if;
    if p_dismissal_type in ('caught','stumped') and p_fielder_id is null then
      perform public.biz_error('Select the fielder for a catch or stumping'); end if;
    if p_dismissal_type = 'caught and bowled' then v_fielder := null; end if;
    if v_fielder is not null and not public.player_in_team(v_fielder, v_i.bowling_team_id, v_m.match_date) then
      perform public.biz_error('The fielder is not in the bowling squad'); end if;
  elsif p_dismissed_player_id is not null or p_dismissal_type is not null then
    perform public.biz_error('Dismissal details were given but no wicket was marked');
  end if;

  insert into public.deliveries (innings_id, sequence_no, over_number, ball_number, is_legal, striker_id, non_striker_id,
      bowler_id, batter_runs, extra_runs, extra_type, total_runs, is_boundary, is_wicket, dismissed_player_id,
      dismissal_type, fielder_id, recorded_by)
  values (p_innings_id, v_next, v_over, v_ball, v_is_legal, p_striker_id, p_non_striker_id, p_bowler_id,
      p_batter_runs, v_extra, p_extra_type, p_batter_runs + v_extra,
      (p_batter_runs in (4,6) and not coalesce(p_all_run, false)),
      p_is_wicket, case when p_is_wicket then p_dismissed_player_id end,
      case when p_is_wicket then p_dismissal_type end, v_fielder, auth.uid())
  returning delivery_id into v_id;

  perform public.recompute_innings(p_innings_id);

  return (select jsonb_build_object('delivery_id', v_id, 'sequence_no', v_next, 'total_runs', i.total_runs,
                 'wickets', i.wickets, 'legal_balls', i.legal_balls, 'innings_status', i.innings_status)
          from public.innings i where i.innings_id = p_innings_id);
end $$;

-- ---------- auditable correction: void the most recent delivery ----------
create or replace function public.void_last_delivery(p_innings_id bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_d public.deliveries%rowtype; v_match_status text;
begin
  perform public.require_admin();
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    perform public.biz_error('Enter a reason of at least 5 characters'); end if;
  perform 1 from public.innings where innings_id = p_innings_id for update;
  select * into v_d from public.deliveries where innings_id = p_innings_id and not voided
    order by sequence_no desc limit 1;
  if not found then perform public.biz_error('There is no delivery to undo'); end if;
  select m.status into v_match_status from public.innings i join public.matches m on m.match_id = i.match_id
    where i.innings_id = p_innings_id;
  if v_match_status not in ('Scheduled','Live','Completed') then
    perform public.biz_error('Deliveries of this match can no longer be corrected'); end if;

  update public.deliveries set voided = true, voided_by = auth.uid(), voided_at = now(), void_reason = p_reason
   where delivery_id = v_d.delivery_id;
  -- a declared / forced end is lifted by a correction so scoring can continue
  update public.innings set declared = false where innings_id = p_innings_id;
  insert into public.admin_activity_log (admin_id, action, entity, entity_id, details)
  values (auth.uid(), 'VOID_DELIVERY', 'deliveries', v_d.delivery_id::text,
          jsonb_build_object('innings_id', p_innings_id, 'sequence_no', v_d.sequence_no, 'reason', p_reason, 'delivery', to_jsonb(v_d)));
  perform public.recompute_innings(p_innings_id);
  return (select jsonb_build_object('total_runs', i.total_runs, 'wickets', i.wickets, 'legal_balls', i.legal_balls,
                 'innings_status', i.innings_status) from public.innings i where i.innings_id = p_innings_id);
end $$;

-- ---------- end (declare) an innings ----------
create or replace function public.end_innings(p_innings_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v public.innings%rowtype;
begin
  perform public.require_admin();
  select * into v from public.innings where innings_id = p_innings_id for update;
  if not found then perform public.biz_error('Innings not found'); end if;
  if v.innings_status = 'Completed' then perform public.biz_error('The innings is already completed'); end if;
  if v.innings_status = 'Not Started' then perform public.biz_error('The innings has not started'); end if;
  update public.innings set declared = true where innings_id = p_innings_id;
  insert into public.admin_activity_log (admin_id, action, entity, entity_id, details)
  values (auth.uid(), 'END_INNINGS', 'innings', p_innings_id::text, jsonb_build_object('match_id', v.match_id));
  perform public.recompute_innings(p_innings_id);
end $$;

-- ---------- set / change a match result and status ----------
create or replace function public.set_match_result(
  p_match_id bigint, p_status text, p_result_type text default null,
  p_winner_team_id bigint default null, p_summary text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('Scheduled','Live','Completed','Abandoned','Postponed') then
    perform public.biz_error('Unknown match status'); end if;
  if not exists (select 1 from public.matches where match_id = p_match_id) then
    perform public.biz_error('Match not found'); end if;
  if p_status = 'Completed' then
    if p_result_type is null then perform public.biz_error('Choose a result type for a completed match'); end if;
    if p_result_type = 'Win' then
      if p_winner_team_id is null or not exists (select 1 from public.match_teams where match_id = p_match_id and team_id = p_winner_team_id) then
        perform public.biz_error('Choose the winning team (it must be one of the match teams)'); end if;
    elsif p_winner_team_id is not null then
      perform public.biz_error('Only a win has a winning team'); end if;
  end if;
  update public.matches set
    status = p_status,
    result_type = case when p_status = 'Completed' then p_result_type when p_status = 'Abandoned' then 'No Result' else null end,
    winner_team_id = case when p_status = 'Completed' and p_result_type = 'Win' then p_winner_team_id else null end,
    result_summary = case when p_status in ('Completed','Abandoned') then nullif(trim(p_summary), '') else null end
  where match_id = p_match_id;
end $$;
