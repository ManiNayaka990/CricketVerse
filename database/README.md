# CricketVerse database

PostgreSQL (Supabase). Run the migrations in numeric order, then `seeds/sample_data.sql`.

## Tables (22)
`countries, cricket_formats, venues, players, teams, player_team_history, tournaments, tournament_seasons, matches, match_teams, innings,
batting_performances, bowling_performances, fielding_performances, deliveries, profiles, auction_campaigns, auction_bids`
plus support tables `campaign_team_interest` (explicit franchise interest), `campaign_events` (anonymous realtime feed), `admin_activity_log` (audit trail).

Additions beyond the brief: `cricket_formats.max_overs/max_innings` (format rules), `matches.result_type`, `deliveries.sequence_no/is_legal/is_boundary/fielder_id/voided*`.

## Functions (callable from the app unless marked internal)
| Area | Functions |
|------|-----------|
| Security | `is_admin`, `current_user_role`, `require_admin`, `biz_error` (internal) |
| Statistics | `calc_batting_average`, `calc_strike_rate`, `calc_economy`, `calc_bowling_average`, `format_overs`, `player_career_stats`, `team_match_statistics`, `tournament_standings`, `tournament_top_batters/bowlers`, `dashboard_summary` |
| Analytics | `filtered_match_ids`, `analytics_player_leaders`, `analytics_batting_innings`, `analytics_bowling_innings`, `analytics_team_stats`, `analytics_match_breakdown`, `analytics_community`, `team_demand`, `team_demand_overview`, `campaign_valuation_trend` |
| Matches / scoring | `create_match`, `create_innings`, `record_delivery`, `void_last_delivery`, `end_innings`, `set_match_result`, `player_in_team`, `recompute_innings` (internal), `apply_limited_overs_result` (internal) |
| Campaigns | `create_campaign`, `submit_valuation`, `update_valuation`, `set_campaign_status`, `close_expired_campaigns`, `campaign_statistics`, `my_valuation`, `campaign_distribution`, `campaign_participation_trend`, `_set_team_interest` (internal) |

## Triggers
`on_auth_user_created` (profile, role always `user`), `trg_*_updated` (timestamps), `trg_profiles_guard` (no self role change), `trg_*_audit` (admin audit log),
`trg_validate_bid` (campaign open, bounds, role), `trg_bid_event` (realtime feed), `trg_campaign_guard` (status transitions, immutable terms once bids exist).

## Views
`player_career_batting`, `player_career_bowling`, `top_batsmen`, `top_bowlers`, `team_match_stats`, `team_performance_summary`, `match_overview`,
`top_individual_scores`, `best_bowling_performances`, `fall_of_wickets`, `campaign_summaries` (aggregates only; runs with owner rights so individual bids stay private).

## Scoring rules implemented in `record_delivery`
* Wide / no-ball are not legal balls; byes and leg-byes are legal but not charged to the bowler; wides and no-balls are.
* Wide gives no balls faced to the batter; no-ball counts as a ball faced; no-ball adds a 1-run penalty plus any runs off the bat.
* Bowler wickets only for bowled, caught, lbw, stumped, hit wicket, caught & bowled (run outs and obstruction types are not credited).
* Wide: only stumped / run out / hit wicket. No-ball: run out and obstruction-type only. Bye/leg-bye: run out/obstruction only.
* Over = 6 legal balls, same bowler throughout, no consecutive overs, bowler not at the crease, dismissed batters cannot bat again,
  all selected players must be in the relevant squad on the match date.
* Limited overs: innings ends at 10 wickets, last over, a declaration/forced end, or when the target is passed; the result is written automatically.

## Suggested manual test checklist
1. Register 3 users; promote one to `admin`, one to `viewer`. Confirm the viewer cannot submit a valuation and a user cannot open `/admin`.
2. As a user, try in the browser console `supabase.from('players').insert(...)` -> must fail (RLS). Try `update profiles set role='admin'` -> must fail.
3. As admin: create a match (try incompatible format/teams to see rejections), add innings, score: dot, 1, 2, 4, 6, wide, no-ball, bye, leg-bye, wicket, run out, over end (check strike swap), undo.
4. Open the same match in two browsers: the second view should update without refresh.
5. Create a campaign (check `end_time = start_time + 7 days`), submit/update valuations as two users, try out-of-range and expired values, confirm aggregates and realtime refresh.
6. Re-run `sample_data.sql` and confirm row counts do not change.
