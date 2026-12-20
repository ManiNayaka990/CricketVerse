-- =====================================================================
-- CricketVerse 005: community valuation campaigns, realtime, scheduling,
--                   campaign analytics and final privileges
-- NOTE: this is an INFORMATIONAL poll. No purchases, no purses, no payments.
-- =====================================================================

-- ---------- lifecycle ----------
create or replace function public.close_expired_campaigns() returns int
language plpgsql security definer set search_path = public as $$
declare v_closed int := 0; v_started int := 0;
begin
  with u as (
    update public.auction_campaigns set status = 'Active'
     where status = 'Scheduled' and start_time <= now() and end_time > now()
    returning campaign_id)
  insert into public.campaign_events (campaign_id, event_type) select campaign_id, 'status_changed' from u;
  get diagnostics v_started = row_count;

  with u as (
    update public.auction_campaigns set status = 'Closed'
     where status in ('Active','Scheduled') and end_time <= now()
    returning campaign_id)
  insert into public.campaign_events (campaign_id, event_type) select campaign_id, 'status_changed' from u;
  get diagnostics v_closed = row_count;
  return v_closed;
end $$;

create or replace function public.create_campaign(
  p_player_id bigint, p_title text, p_description text, p_min numeric, p_max numeric,
  p_start timestamptz default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_id bigint;
begin
  perform public.require_admin();
  if not exists (select 1 from public.players where player_id = p_player_id) then
    perform public.biz_error('Player not found'); end if;
  if p_title is null or char_length(trim(p_title)) < 3 then
    perform public.biz_error('Enter a campaign title (at least 3 characters)'); end if;
  if p_min is null or p_max is null or p_min <= 0 or p_max <= p_min then
    perform public.biz_error('The maximum valuation must be greater than the minimum, and both must be positive'); end if;
  v_start := coalesce(p_start, now());
  if v_start < now() - interval '5 minutes' then
    perform public.biz_error('The start time cannot be in the past'); end if;
  insert into public.auction_campaigns (player_id, campaign_title, description, start_time, end_time,
        minimum_valuation, maximum_valuation, status, created_by)
  values (p_player_id, trim(p_title), nullif(trim(p_description), ''), v_start, v_start + interval '7 days',
        p_min, p_max, case when v_start <= now() then 'Active' else 'Scheduled' end, auth.uid())
  returning campaign_id into v_id;
  return v_id;
end $$;

create or replace function public.set_campaign_status(p_campaign_id bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('Closed','Cancelled') then
    perform public.biz_error('Campaigns can only be closed or cancelled'); end if;
  update public.auction_campaigns set status = p_status where campaign_id = p_campaign_id;
  if not found then perform public.biz_error('Campaign not found'); end if;
  insert into public.admin_activity_log (admin_id, action, entity, entity_id, details)
  values (auth.uid(), 'CAMPAIGN_' || upper(p_status), 'auction_campaigns', p_campaign_id::text, null);
  insert into public.campaign_events (campaign_id, event_type) values (p_campaign_id, 'status_changed');
end $$;

-- validate status transitions
create or replace function public.campaign_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if old.status in ('Closed','Cancelled') then
      raise exception 'A % campaign cannot change status', old.status using errcode = 'CV001';
    end if;
    if old.status = 'Scheduled' and new.status not in ('Active','Closed','Cancelled') then
      raise exception 'Invalid campaign status change' using errcode = 'CV001';
    end if;
    if old.status = 'Active' and new.status not in ('Closed','Cancelled') then
      raise exception 'Invalid campaign status change' using errcode = 'CV001';
    end if;
  end if;
  if exists (select 1 from public.auction_bids where campaign_id = old.campaign_id)
     and (new.minimum_valuation <> old.minimum_valuation or new.maximum_valuation <> old.maximum_valuation
          or new.start_time <> old.start_time or new.end_time <> old.end_time or new.player_id <> old.player_id) then
    raise exception 'Campaign terms cannot change once valuations exist' using errcode = 'CV001';
  end if;
  return new;
end $$;
drop trigger if exists trg_campaign_guard on public.auction_campaigns;
create trigger trg_campaign_guard before update on public.auction_campaigns
  for each row execute function public.campaign_guard();

-- ---------- valuation validation (backstop for every writer) ----------
create or replace function public.validate_bid() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.auction_campaigns%rowtype; v_role text;
begin
  select * into c from public.auction_campaigns where campaign_id = new.campaign_id;
  select role into v_role from public.profiles where id = new.user_id;
  if v_role is null or v_role not in ('user','admin') then
    raise exception 'Your account is not allowed to submit valuations' using errcode = 'CV001'; end if;
  if c.status <> 'Active' or now() >= c.end_time or now() < c.start_time then
    raise exception 'This campaign is not open for valuations' using errcode = 'CV001'; end if;
  if new.bid_amount < c.minimum_valuation or new.bid_amount > c.maximum_valuation then
    raise exception 'The valuation must be between % and %', c.minimum_valuation, c.maximum_valuation using errcode = 'CV001'; end if;
  return new;
end $$;
drop trigger if exists trg_validate_bid on public.auction_bids;
create trigger trg_validate_bid before insert or update of bid_amount on public.auction_bids
  for each row execute function public.validate_bid();

create or replace function public.bid_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.campaign_events (campaign_id, event_type)
  values (coalesce(new.campaign_id, old.campaign_id), 'valuation_changed');
  return null;
end $$;
drop trigger if exists trg_bid_event on public.auction_bids;
create trigger trg_bid_event after insert or update or delete on public.auction_bids
  for each row execute function public.bid_event();

-- ---------- submit / update a valuation ----------
create or replace function public._set_team_interest(p_campaign_id bigint, p_team_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_team_id is null then
    delete from public.campaign_team_interest where campaign_id = p_campaign_id and user_id = auth.uid();
    return;
  end if;
  if not exists (select 1 from public.teams where team_id = p_team_id and team_type = 'Franchise') then
    perform public.biz_error('Interest can only be recorded for a franchise team'); end if;
  insert into public.campaign_team_interest (campaign_id, user_id, team_id)
  values (p_campaign_id, auth.uid(), p_team_id)
  on conflict (campaign_id, user_id) do update set team_id = excluded.team_id;
end $$;

create or replace function public.submit_valuation(p_campaign_id bigint, p_amount numeric, p_team_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in to submit a valuation' using errcode = '42501'; end if;
  perform public.close_expired_campaigns();
  if exists (select 1 from public.auction_bids where campaign_id = p_campaign_id and user_id = auth.uid()) then
    perform public.biz_error('You already submitted a valuation. Update it instead.'); end if;
  insert into public.auction_bids (campaign_id, user_id, bid_amount) values (p_campaign_id, auth.uid(), p_amount);
  perform public._set_team_interest(p_campaign_id, p_team_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.update_valuation(p_campaign_id bigint, p_amount numeric, p_team_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in to update a valuation' using errcode = '42501'; end if;
  perform public.close_expired_campaigns();
  if not exists (select 1 from public.auction_bids where campaign_id = p_campaign_id and user_id = auth.uid()) then
    perform public.biz_error('You have not submitted a valuation for this campaign yet.'); end if;
  update public.auction_bids set bid_amount = p_amount where campaign_id = p_campaign_id and user_id = auth.uid();
  perform public._set_team_interest(p_campaign_id, p_team_id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- aggregate views / functions (individual users are never exposed) ----------
create or replace view public.campaign_summaries as
select c.campaign_id, c.player_id, p.full_name as player_name, p.playing_role, p.profile_image,
       co.country_name, c.campaign_title, c.description, c.start_time, c.end_time,
       c.minimum_valuation, c.maximum_valuation, c.status,
       count(b.bid_id)::int as participants,
       round(avg(b.bid_amount), 2) as avg_valuation,
       min(b.bid_amount) as min_bid,
       max(b.bid_amount) as max_bid,
       round((percentile_cont(0.5) within group (order by b.bid_amount))::numeric, 2) as median_valuation
from public.auction_campaigns c
join public.players p on p.player_id = c.player_id
left join public.countries co on co.country_id = p.country_id
left join public.auction_bids b on b.campaign_id = c.campaign_id
group by c.campaign_id, p.player_id, co.country_id;

create or replace function public.campaign_statistics(p_campaign_id bigint) returns setof public.campaign_summaries
language sql stable security definer set search_path = public as $$
  select * from public.campaign_summaries where campaign_id = p_campaign_id;
$$;

create or replace function public.my_valuation(p_campaign_id bigint)
returns table (bid_amount numeric, bid_time timestamptz, updated_at timestamptz, team_id bigint)
language sql stable security definer set search_path = public as $$
  select b.bid_amount, b.bid_time, b.updated_at,
         (select i.team_id from public.campaign_team_interest i where i.campaign_id = b.campaign_id and i.user_id = b.user_id)
  from public.auction_bids b where b.campaign_id = p_campaign_id and b.user_id = auth.uid();
$$;

create or replace function public.campaign_distribution(p_campaign_id bigint, p_buckets int default 8)
returns table (bucket int, range_start numeric, range_end numeric, bid_count int)
language sql stable security definer set search_path = public as $$
  with c as (select minimum_valuation lo, maximum_valuation hi from public.auction_campaigns where campaign_id = p_campaign_id),
  b as (
    select width_bucket(x.bid_amount, c.lo, c.hi + 0.01, p_buckets) wb
    from public.auction_bids x cross join c where x.campaign_id = p_campaign_id
  )
  select g.n, round(c.lo + (c.hi - c.lo) * (g.n - 1) / p_buckets, 2), round(c.lo + (c.hi - c.lo) * g.n / p_buckets, 2),
         (count(b.wb))::int
  from c cross join generate_series(1, p_buckets) as g(n)
  left join b on b.wb = g.n
  group by g.n, c.lo, c.hi
  order by g.n;
$$;

create or replace function public.campaign_participation_trend(p_campaign_id bigint)
returns table (day date, new_participants int, cumulative int)
language sql stable security definer set search_path = public as $$
  with d as (select (bid_time at time zone 'UTC')::date as day, count(*) as n
             from public.auction_bids where campaign_id = p_campaign_id group by 1)
  select d.day, d.n::int, (sum(d.n) over (order by d.day))::int from d order by d.day;
$$;

create or replace function public.campaign_valuation_trend(p_player_id bigint default null)
returns table (day date, avg_valuation numeric, valuations int)
language sql stable security definer set search_path = public as $$
  select (b.bid_time at time zone 'UTC')::date, round(avg(b.bid_amount), 2), count(*)::int
  from public.auction_bids b join public.auction_campaigns c on c.campaign_id = b.campaign_id
  where p_player_id is null or c.player_id = p_player_id
  group by 1 order by 1;
$$;

create or replace function public.analytics_community(
  p_from timestamptz default null, p_to timestamptz default null, p_role text default null,
  p_country_id bigint default null, p_player_id bigint default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  with cp as (
    select c.*, p.full_name as player_name, p.playing_role, p.country_id
    from public.auction_campaigns c join public.players p on p.player_id = c.player_id
    where c.start_time >= coalesce(p_from, '-infinity'::timestamptz) and c.start_time <= coalesce(p_to, 'infinity'::timestamptz)
      and (p_role is null or p.playing_role = p_role)
      and (p_country_id is null or p.country_id = p_country_id)
      and (p_player_id is null or c.player_id = p_player_id)
  ),
  bb as (select b.*, cp.player_id, cp.player_name, cp.playing_role, cp.country_id
         from public.auction_bids b join cp on cp.campaign_id = b.campaign_id),
  per_campaign as (
    select cp.campaign_id, cp.campaign_title, cp.player_name, cp.status,
           count(bb.bid_id)::int as participants, round(avg(bb.bid_amount),2) as avg_valuation,
           round((percentile_cont(0.5) within group (order by bb.bid_amount))::numeric, 2) as median_valuation,
           min(bb.bid_amount) as min_valuation, max(bb.bid_amount) as max_valuation
    from cp left join bb on bb.campaign_id = cp.campaign_id
    group by cp.campaign_id, cp.campaign_title, cp.player_name, cp.status
  )
  select jsonb_build_object(
    'active_campaigns',  (select count(*) from cp where status = 'Active'),
    'closed_campaigns',  (select count(*) from cp where status = 'Closed'),
    'total_participants',(select count(distinct user_id) from bb),
    'total_valuations',  (select count(*) from bb),
    'campaigns', coalesce((select jsonb_agg(to_jsonb(x) order by x.participants desc) from per_campaign x), '[]'::jsonb),
    'most_valued', coalesce((select jsonb_agg(jsonb_build_object('player_name', player_name, 'avg_valuation', av, 'participants', n)
                                              order by av desc)
        from (select player_name, round(avg(bid_amount),2) av, count(*)::int n from bb group by player_id, player_name order by avg(bid_amount) desc limit 10) m), '[]'::jsonb),
    'by_role', coalesce((select jsonb_agg(jsonb_build_object('name', playing_role, 'avg_valuation', av, 'valuations', n))
        from (select playing_role, round(avg(bid_amount),2) av, count(*)::int n from bb group by playing_role) r), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(jsonb_build_object('name', country_name, 'avg_valuation', av, 'valuations', n) order by n desc)
        from (select co.country_name, round(avg(bb.bid_amount),2) av, count(*)::int n
              from bb join public.countries co on co.country_id = bb.country_id group by co.country_name) r), '[]'::jsonb),
    'trend', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'avg_valuation', av, 'valuations', n) order by day)
        from (select (bid_time at time zone 'UTC')::date as day, round(avg(bid_amount),2) av, count(*)::int n from bb group by 1) t), '[]'::jsonb)
  );
$$;

create or replace function public.team_demand(p_team_id bigint)
returns table (player_id bigint, player_name text, playing_role text, campaigns int, interested int,
               avg_valuation numeric, min_valuation numeric, max_valuation numeric)
language sql stable security definer set search_path = public as $$
  select p.player_id, p.full_name, p.playing_role, count(distinct c.campaign_id)::int, count(*)::int,
         round(avg(b.bid_amount), 2), min(b.bid_amount), max(b.bid_amount)
  from public.campaign_team_interest i
  join public.auction_bids b on b.campaign_id = i.campaign_id and b.user_id = i.user_id
  join public.auction_campaigns c on c.campaign_id = i.campaign_id
  join public.players p on p.player_id = c.player_id
  where i.team_id = p_team_id
  group by p.player_id, p.full_name, p.playing_role
  order by count(*) desc, avg(b.bid_amount) desc;
$$;

create or replace function public.team_demand_overview()
returns table (team_id bigint, team_name text, short_name text, interested int, players int, avg_valuation numeric)
language sql stable security definer set search_path = public as $$
  select t.team_id, t.team_name, t.short_name, count(*)::int, count(distinct c.player_id)::int, round(avg(b.bid_amount), 2)
  from public.campaign_team_interest i
  join public.teams t on t.team_id = i.team_id
  join public.auction_bids b on b.campaign_id = i.campaign_id and b.user_id = i.user_id
  join public.auction_campaigns c on c.campaign_id = i.campaign_id
  group by t.team_id, t.team_name, t.short_name
  order by count(*) desc;
$$;

-- ---------- realtime publication ----------
do $$
declare t text;
begin
  foreach t in array array['matches','innings','deliveries','auction_campaigns','campaign_events'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when others then raise notice 'Could not add % to supabase_realtime (%). Enable Realtime for this table in the dashboard.', t, sqlerrm;
    end;
  end loop;
end $$;

-- ---------- scheduled expiry (pg_cron). Skipped with a notice if the extension is unavailable ----------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('cricketverse-close-expired-campaigns', '*/5 * * * *', 'select public.close_expired_campaigns()');
  else
    raise notice 'pg_cron is not available. Schedule close_expired_campaigns() with a Supabase Edge Function (see README).';
  end if;
exception when others then
  raise notice 'Could not schedule pg_cron job: %. See README for the Edge Function alternative.', sqlerrm;
end $$;

-- ---------- privileges ----------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
-- internal helpers must never be callable from the browser
revoke execute on function public.recompute_innings(bigint) from authenticated;
revoke execute on function public.apply_limited_overs_result(bigint) from authenticated;
revoke execute on function public._set_team_interest(bigint, bigint) from authenticated;
revoke execute on function public.biz_error(text) from authenticated;
-- direct profile edits stay governed by RLS + guard trigger
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
-- admin-managed reference tables (RLS limits these writes to admins)
grant insert, update, delete on public.countries, public.cricket_formats, public.venues, public.players, public.teams,
  public.player_team_history, public.tournaments, public.tournament_seasons, public.matches, public.match_teams to authenticated;
