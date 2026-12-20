# CricketVerse

A cricket database, statistics, live-scoring and community player-valuation platform.
React + TypeScript + Vite + Tailwind CSS on the front end; Supabase (PostgreSQL, Auth, RLS, Realtime) as the back end.

> **Status (please read):** the source code, SQL migrations and sample data are complete, but this project was
> written in an offline sandbox. `npm install`, `npm run build`, the SQL migrations and the live Supabase flows
> have **not been executed yet**. Only the pure scoring utilities (`npm run test:utils`) were run. See
> *Implementation report* at the end for the exact tested / untested list. Expect to fix small compile or SQL
> errors on first run, and tell me the error text so they can be fixed.

## Requirements
* Node.js 18.18 or newer (20 LTS recommended) and npm
* A free Supabase project (https://supabase.com)

## 1. Create the Supabase project
1. Create a project. Note the **Project URL** and the **anon public key** (Settings -> API).
2. Authentication -> Providers -> Email: keep enabled. Authentication -> Policies: set the minimum password length to 10.
   Turn "Confirm email" on for production; for quick local testing you may turn it off.
3. Authentication -> URL Configuration: set **Site URL** to your deployed URL (or `http://localhost:5173` for development)
   and add every URL you use (localhost, production, preview) to **Redirect URLs**.

## 2. Create the database
Open the Supabase **SQL editor** and run these files **in this order** (each in full):

| Order | File | Purpose |
|------|------|---------|
| 1 | `database/migrations/001_cricketverse.sql` | tables, constraints, indexes |
| 2 | `database/migrations/002_security.sql` | helper functions, profile trigger, audit trail, RLS policies |
| 3 | `database/migrations/003_stats_views_functions.sql` | statistics functions, views, standings, analytics |
| 4 | `database/migrations/004_admin_scoring.sql` | create match/innings, transactional ball-by-ball scoring, corrections |
| 5 | `database/migrations/005_campaigns_realtime.sql` | valuation campaigns, realtime publication, scheduler, privileges |
| 6 | `database/seeds/sample_data.sql` | repeatable demo data (safe to run again) |

Sample data is **fictional**: invented players and results, real team/venue names. Re-generate it with
`python3 database/seeds/generate_sample_data.py` if you want to change it. See `database/README.md` for details.

## 3. Configure and run
```bash
cp .env.example .env        # then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run test:utils          # scoring-rule unit tests (strike rotation, overs, fall of wickets)
npm run typecheck
npm run dev                 # http://localhost:5173
npm run build               # production build in dist/
```
Only the **anon** key goes in `.env`. Never put the service-role key in this project.

## 4. First administrator
1. Register in the app (new accounts are always role `user`; the role cannot be chosen at sign-up).
2. In the SQL editor run (as the project owner, this is allowed by the role-guard trigger):
```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```
3. Sign out and in again. The **Admin Console** entry appears in the sidebar.
To create a read-only account: `update public.profiles set role = 'viewer' where id = ...`.

## 5. Automatic closing of expired campaigns
Campaigns run for exactly seven days. The database also rejects valuations after `end_time` even if the status has not changed yet.
* **pg_cron (preferred):** migration 005 schedules `close_expired_campaigns()` every 5 minutes if the `pg_cron` extension is available
  (Database -> Extensions -> enable `pg_cron`, then re-run the last DO block of 005, or run
  `select cron.schedule('cricketverse-close-expired-campaigns','*/5 * * * *','select public.close_expired_campaigns()');`).
* **Edge Function alternative:** create a scheduled Edge Function that calls `supabase.rpc('close_expired_campaigns')` with the service-role key (kept server-side).
* The app also calls the function on sign-in and when a campaign countdown reaches zero (secondary safeguard).

## 6. Deployment
Any static host works (Vercel, Netlify, Cloudflare Pages, Supabase-compatible hosts):
1. Build command `npm run build`, output directory `dist`.
2. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (and optional `VITE_VALUATION_CURRENCY`) in the host's environment settings.
3. Add a single-page-app fallback (all paths -> `/index.html`): Netlify `public/_redirects` containing `/* /index.html 200`, or Vercel `vercel.json` rewrites.
4. Add the production URL to Supabase **Site URL / Redirect URLs** (step 1.3).
5. Supabase Realtime: Database -> Replication must list `matches, innings, deliveries, auction_campaigns, campaign_events` (migration 005 adds them).

## Project structure
```
database/migrations   001..005 SQL        database/seeds   sample_data.sql + generator
src/components        layout, common (UI kit, CRUD manager), matches, scoring, campaigns
src/pages             one file per screen   src/services   all database calls (no SQL in components)
src/hooks             useAsync, useRealtime, useCountdown   src/contexts   auth + toasts
src/utils             cricket rules helpers (+ unit tests), formatting, error mapping
```

## How the important parts work
* **Roles are enforced in PostgreSQL.** RLS policies and `SECURITY DEFINER` functions call `is_admin()`; hiding the Admin link is only cosmetic.
  Users cannot change their own role (trigger `profiles_guard` + column-level grant).
* **Scoring is one transaction.** `record_delivery()` validates the match, innings, squads, bowler continuity, extras and wicket rules, inserts the
  ball, then `recompute_innings()` rebuilds totals, batting, bowling, fielding, innings status and (limited overs) the match result. Any error rolls everything back.
  Duplicate / out-of-order balls are rejected via the expected-sequence check, a unique index and row locks.
* **Corrections are auditable.** `void_last_delivery()` keeps the voided ball, records the reason in `admin_activity_log`, and rebuilds all figures.
  Row changes to players, teams, venues, tournaments, seasons, matches and squads are logged by triggers.
* **Realtime** uses Supabase Postgres Changes. Events only fire after commit, so failed transactions are never broadcast. Bids are private: viewers
  subscribe to the anonymous `campaign_events` feed and re-query aggregate statistics.
* **Community valuation is an informational poll** - no purchases, ownership, purses or payments exist anywhere in the schema or UI.
  A franchise "interest" can only be recorded when the user explicitly picks a franchise team while submitting a valuation.

## Implementation report

### Features implemented (code written)
Authentication (register/login/logout/profile, role guard) - dashboard with database-driven cards, tables and charts - players, teams, venues,
tournaments (+ seasons, standings, leaders), matches (filters, scorecards, commentary) - Live Centre with realtime - admin console (players, teams, squads,
venues, tournaments, seasons, matches, live scoring, campaigns, activity log) - seven-day valuation campaigns with countdown, private bids, aggregate statistics,
distribution/trend charts - analytics (player, team, match, community, franchise demand) with server-side filters - pagination, search, empty/error/loading states.

### Actually tested
* `npm run test:utils`: 12 unit tests of the scoring-state helpers (strike rotation, over completion, wides/no-balls, wickets, voided balls, fall of wickets). **Passed.**
* The TypeScript sources were parsed by `tsc`; there are no syntax errors. A full type-check could not be run because packages cannot be installed offline.

### Not tested (must be verified by you)
`npm install`, `npm run build`, `npm run dev`; every SQL migration and the seed script on a real PostgreSQL / Supabase instance; RLS behaviour for admin / user / viewer;
registration and e-mail confirmation; transactional scoring against the database (dot, single, two, four, six, wide, no-ball, bye, leg-bye, wicket, run-out,
non-striker dismissal, over completion, invalid sequence, duplicates); campaign creation, limits, expiry and closure; realtime in two browsers; responsive layout on devices.
A suggested manual checklist is in `database/README.md`.

### Known limitations
* Scoring covers standard deliveries. Not modelled: penalty runs, retired batters, substitute fielders, byes/leg-byes off a no-ball, super overs, DLS, follow-on,
  per-bowler over limits, or automatic Test/first-class results (set those with "Result / status"). Complex events must be handled with the undo/correction flow.
* Only the most recent ball can be voided (so ball positions stay consistent).
* Players must have a team-history row covering the match date to be selected in scoring.
* Sample data contains no valuations because those need real user accounts; create accounts and submit valuations to populate community charts.
* Tournament points use fixed schemes (limited-overs 2/1/1/0 with net run rate; multi-day 12/6/4) and only count matches with a recorded result.
* Image fields are URLs; there is no file upload.
* Supabase caps API responses at 1000 rows; large lists use database pagination and bounded loaders.
