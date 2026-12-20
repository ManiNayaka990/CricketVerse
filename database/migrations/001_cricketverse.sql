-- =====================================================================
-- CricketVerse 001: core schema (tables, constraints, indexes)
-- Run order: 001 -> 002 -> 003 -> 004 -> 005, then seeds/sample_data.sql
-- =====================================================================

create table if not exists public.countries (
  country_id   bigint generated always as identity primary key,
  country_name text not null unique,
  country_code text not null unique check (char_length(country_code) between 2 and 3),
  flag_url     text,
  created_at   timestamptz not null default now()
);

create table if not exists public.cricket_formats (
  format_id    bigint generated always as identity primary key,
  format_name  text not null unique,
  description  text,
  max_overs    int  check (max_overs is null or max_overs > 0),   -- null = unlimited overs
  max_innings  smallint not null default 2 check (max_innings in (2, 4)),
  created_at   timestamptz not null default now()
);

create table if not exists public.venues (
  venue_id         bigint generated always as identity primary key,
  venue_name       text not null,
  city             text not null,
  country_id       bigint not null references public.countries(country_id) on delete restrict,
  capacity         int check (capacity is null or capacity > 0),
  established_year smallint check (established_year is null or established_year between 1700 and 2100),
  created_at       timestamptz not null default now(),
  unique (venue_name, city)
);

create table if not exists public.players (
  player_id     bigint generated always as identity primary key,
  full_name     text not null check (char_length(trim(full_name)) >= 2),
  date_of_birth date check (date_of_birth is null or date_of_birth < current_date),
  country_id    bigint not null references public.countries(country_id) on delete restrict,
  batting_style text check (batting_style in ('Right-hand bat','Left-hand bat')),
  bowling_style text,
  playing_role  text not null check (playing_role in ('Batter','Bowler','All-rounder','Wicketkeeper')),
  profile_image text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (full_name, date_of_birth)
);

create table if not exists public.teams (
  team_id    bigint generated always as identity primary key,
  team_name  text not null unique,
  team_type  text not null check (team_type in ('International','Domestic','Franchise')),
  country_id bigint references public.countries(country_id) on delete restrict,
  short_name text not null check (char_length(short_name) between 2 and 8),
  logo_url   text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_team_history (
  history_id       bigint generated always as identity primary key,
  player_id        bigint not null references public.players(player_id) on delete restrict,
  team_id          bigint not null references public.teams(team_id) on delete restrict,
  start_date       date not null,
  end_date         date,
  competition_type text not null check (competition_type in ('International','Domestic','Franchise')),
  created_at       timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  unique (player_id, team_id, start_date)
);

create table if not exists public.tournaments (
  tournament_id   bigint generated always as identity primary key,
  tournament_name text not null unique,
  tournament_type text not null check (tournament_type in ('International','Domestic','Franchise')),
  format_id       bigint not null references public.cricket_formats(format_id) on delete restrict,
  country_id      bigint references public.countries(country_id) on delete restrict,
  description     text,
  created_at      timestamptz not null default now()
);

create table if not exists public.tournament_seasons (
  season_id     bigint generated always as identity primary key,
  tournament_id bigint not null references public.tournaments(tournament_id) on delete restrict,
  season_name   text not null,
  start_date    date,
  end_date      date,
  status        text not null default 'Scheduled' check (status in ('Scheduled','Ongoing','Completed','Cancelled')),
  created_at    timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date),
  unique (tournament_id, season_name)
);

create table if not exists public.matches (
  match_id            bigint generated always as identity primary key,
  season_id           bigint references public.tournament_seasons(season_id) on delete restrict,
  format_id           bigint not null references public.cricket_formats(format_id) on delete restrict,
  venue_id            bigint references public.venues(venue_id) on delete restrict,
  match_number        int check (match_number is null or match_number > 0),
  match_date          date not null,
  start_time          time,
  status              text not null default 'Scheduled' check (status in ('Scheduled','Live','Completed','Abandoned','Postponed')),
  toss_winner_team_id bigint references public.teams(team_id) on delete restrict,
  toss_decision       text check (toss_decision in ('bat','field')),
  result_type         text check (result_type in ('Win','Tie','Draw','No Result')),
  result_summary      text,
  winner_team_id      bigint references public.teams(team_id) on delete restrict,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check ((toss_winner_team_id is null) = (toss_decision is null)),
  check (winner_team_id is null or result_type = 'Win'),
  unique (season_id, match_number)
);

create table if not exists public.match_teams (
  match_team_id bigint generated always as identity primary key,
  match_id      bigint not null references public.matches(match_id) on delete cascade,
  team_id       bigint not null references public.teams(team_id) on delete restrict,
  innings_order smallint check (innings_order is null or innings_order > 0),
  unique (match_id, team_id)
);

create table if not exists public.innings (
  innings_id     bigint generated always as identity primary key,
  match_id       bigint not null references public.matches(match_id) on delete restrict,
  batting_team_id bigint not null references public.teams(team_id) on delete restrict,
  bowling_team_id bigint not null references public.teams(team_id) on delete restrict,
  innings_number smallint not null check (innings_number between 1 and 4),
  total_runs     int not null default 0 check (total_runs >= 0),
  wickets        smallint not null default 0 check (wickets between 0 and 10),
  legal_balls    int not null default 0 check (legal_balls >= 0),
  extras         int not null default 0 check (extras >= 0),
  declared       boolean not null default false,
  innings_status text not null default 'Not Started' check (innings_status in ('Not Started','In Progress','Completed')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (batting_team_id <> bowling_team_id),
  unique (match_id, innings_number)
);

create table if not exists public.batting_performances (
  batting_performance_id bigint generated always as identity primary key,
  innings_id     bigint not null references public.innings(innings_id) on delete cascade,
  player_id      bigint not null references public.players(player_id) on delete restrict,
  runs           int not null default 0 check (runs >= 0),
  balls_faced    int not null default 0 check (balls_faced >= 0),
  fours          int not null default 0 check (fours >= 0),
  sixes          int not null default 0 check (sixes >= 0),
  is_out         boolean not null default false,
  dismissal_type text,
  unique (innings_id, player_id)
);

create table if not exists public.bowling_performances (
  bowling_performance_id bigint generated always as identity primary key,
  innings_id     bigint not null references public.innings(innings_id) on delete cascade,
  player_id      bigint not null references public.players(player_id) on delete restrict,
  legal_balls    int not null default 0 check (legal_balls >= 0),
  maidens        int not null default 0 check (maidens >= 0),
  runs_conceded  int not null default 0 check (runs_conceded >= 0),
  wickets        int not null default 0 check (wickets >= 0),
  wides          int not null default 0 check (wides >= 0),
  no_balls       int not null default 0 check (no_balls >= 0),
  unique (innings_id, player_id)
);

create table if not exists public.fielding_performances (
  fielding_performance_id bigint generated always as identity primary key,
  innings_id bigint not null references public.innings(innings_id) on delete cascade,
  player_id  bigint not null references public.players(player_id) on delete restrict,
  catches    int not null default 0 check (catches >= 0),
  stumpings  int not null default 0 check (stumpings >= 0),
  run_outs   int not null default 0 check (run_outs >= 0),
  unique (innings_id, player_id)
);

-- profiles must exist before deliveries (voided_by / recorded_by)
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null check (char_length(trim(full_name)) >= 2),
  role       text not null default 'user' check (role in ('admin','user','viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliveries (
  delivery_id         bigint generated always as identity primary key,
  innings_id          bigint not null references public.innings(innings_id) on delete restrict,
  sequence_no         int not null check (sequence_no > 0),
  over_number         int not null check (over_number >= 0),       -- 0-based over
  ball_number         smallint not null check (ball_number between 1 and 6),
  is_legal            boolean not null,
  striker_id          bigint not null references public.players(player_id) on delete restrict,
  non_striker_id      bigint not null references public.players(player_id) on delete restrict,
  bowler_id           bigint not null references public.players(player_id) on delete restrict,
  batter_runs         smallint not null default 0 check (batter_runs between 0 and 7),
  extra_runs          smallint not null default 0 check (extra_runs between 0 and 9),
  extra_type          text check (extra_type in ('wide','noball','bye','legbye')),
  total_runs          smallint not null,
  is_boundary         boolean not null default false,
  is_wicket           boolean not null default false,
  dismissed_player_id bigint references public.players(player_id) on delete restrict,
  dismissal_type      text check (dismissal_type in ('bowled','caught','lbw','run out','stumped','hit wicket',
                        'caught and bowled','obstructing the field','handled the ball','hit the ball twice')),
  fielder_id          bigint references public.players(player_id) on delete restrict,
  voided              boolean not null default false,
  voided_by           uuid references public.profiles(id) on delete set null,
  voided_at           timestamptz,
  void_reason         text,
  recorded_by         uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  check (striker_id <> non_striker_id),
  check ((extra_type is null and extra_runs = 0) or (extra_type is not null and extra_runs >= 1)),
  check (total_runs = batter_runs + extra_runs),
  check (is_legal = (coalesce(extra_type,'') not in ('wide','noball'))),
  check ((is_wicket and dismissed_player_id is not null and dismissal_type is not null)
      or (not is_wicket and dismissed_player_id is null and dismissal_type is null)),
  unique (innings_id, sequence_no)
);
-- one legal ball per position among non-voided deliveries (prevents duplicate ball entries)
create unique index if not exists deliveries_legal_position_uq
  on public.deliveries (innings_id, over_number, ball_number) where is_legal and not voided;

create table if not exists public.auction_campaigns (
  campaign_id       bigint generated always as identity primary key,
  player_id         bigint not null references public.players(player_id) on delete restrict,
  campaign_title    text not null check (char_length(trim(campaign_title)) >= 3),
  description       text,
  start_time        timestamptz not null default now(),
  end_time          timestamptz not null,
  minimum_valuation numeric(14,2) not null check (minimum_valuation > 0),
  maximum_valuation numeric(14,2) not null,
  status            text not null default 'Active' check (status in ('Scheduled','Active','Closed','Cancelled')),
  created_by        uuid references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  check (maximum_valuation > minimum_valuation),
  check (end_time = start_time + interval '7 days'),
  unique (player_id, campaign_title)
);

create table if not exists public.auction_bids (
  bid_id      bigint generated always as identity primary key,
  campaign_id bigint not null references public.auction_campaigns(campaign_id) on delete restrict,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  bid_amount  numeric(14,2) not null check (bid_amount > 0),
  bid_time    timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (campaign_id, user_id)
);

-- explicit, validated franchise-interest association (optional, chosen by the user)
create table if not exists public.campaign_team_interest (
  interest_id bigint generated always as identity primary key,
  campaign_id bigint not null references public.auction_campaigns(campaign_id) on delete restrict,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  team_id     bigint not null references public.teams(team_id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (campaign_id, user_id)
);

-- anonymous change feed so realtime clients can refresh aggregates without seeing individual bids
create table if not exists public.campaign_events (
  event_id    bigint generated always as identity primary key,
  campaign_id bigint not null references public.auction_campaigns(campaign_id) on delete cascade,
  event_type  text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.admin_activity_log (
  log_id     bigint generated always as identity primary key,
  admin_id   uuid references public.profiles(id) on delete set null,
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb,
  created_at timestamptz not null default now()
);

-- indexes on foreign keys / common filters
create index if not exists idx_players_country on public.players(country_id);
create index if not exists idx_players_name_lower on public.players(lower(full_name));
create index if not exists idx_players_role on public.players(playing_role);
create index if not exists idx_teams_type on public.teams(team_type);
create index if not exists idx_pth_player on public.player_team_history(player_id);
create index if not exists idx_pth_team on public.player_team_history(team_id);
create index if not exists idx_seasons_tournament on public.tournament_seasons(tournament_id);
create index if not exists idx_matches_season on public.matches(season_id);
create index if not exists idx_matches_date on public.matches(match_date desc);
create index if not exists idx_matches_status on public.matches(status);
create index if not exists idx_matches_venue on public.matches(venue_id);
create index if not exists idx_matches_format on public.matches(format_id);
create index if not exists idx_match_teams_team on public.match_teams(team_id);
create index if not exists idx_innings_match on public.innings(match_id);
create index if not exists idx_bat_player on public.batting_performances(player_id);
create index if not exists idx_bowl_player on public.bowling_performances(player_id);
create index if not exists idx_field_player on public.fielding_performances(player_id);
create index if not exists idx_deliveries_innings on public.deliveries(innings_id, sequence_no);
create index if not exists idx_deliveries_bowler on public.deliveries(bowler_id);
create index if not exists idx_campaigns_status on public.auction_campaigns(status, end_time);
create index if not exists idx_bids_campaign on public.auction_bids(campaign_id);
create index if not exists idx_events_campaign on public.campaign_events(campaign_id);
create index if not exists idx_activity_created on public.admin_activity_log(created_at desc);
