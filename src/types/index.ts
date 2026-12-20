export type Role = 'admin' | 'user' | 'viewer';

export interface Profile { id: string; full_name: string; role: Role; created_at: string; updated_at: string }
export interface Country { country_id: number; country_name: string; country_code: string }
export interface Format { format_id: number; format_name: string; max_overs: number | null; max_innings: number }
export interface Venue { venue_id: number; venue_name: string; city: string; country_id: number; capacity: number | null; established_year: number | null; country?: { country_name: string } | null }
export interface Team { team_id: number; team_name: string; team_type: 'International' | 'Domestic' | 'Franchise'; country_id: number | null; short_name: string; logo_url: string | null; country?: { country_name: string } | null }
export interface Player {
  player_id: number; full_name: string; date_of_birth: string | null; country_id: number;
  batting_style: string | null; bowling_style: string | null; playing_role: string;
  profile_image: string | null; is_active: boolean;
  country?: { country_name: string; country_code: string } | null;
  current_team?: string | null;
}
export interface Tournament { tournament_id: number; tournament_name: string; tournament_type: string; format_id: number; country_id: number | null; description: string | null; format?: { format_name: string } | null; country?: { country_name: string } | null }
export interface Season { season_id: number; tournament_id: number; season_name: string; start_date: string | null; end_date: string | null; status: string }

export interface TeamRef { team_id: number; team_name: string; short_name: string; logo_url: string | null }
export interface InningsRef { innings_id: number; innings_number: number; batting_team_id: number; total_runs: number; wickets: number; legal_balls: number; status: string }
export interface MatchOverview {
  match_id: number; match_number: number | null; match_date: string; start_time: string | null; status: string;
  result_type: string | null; result_summary: string | null; winner_team_id: number | null;
  toss_winner_team_id: number | null; toss_decision: string | null;
  format_id: number; format_name: string; max_overs: number | null;
  venue_id: number | null; venue_name: string | null; city: string | null;
  season_id: number | null; season_name: string | null; tournament_id: number | null; tournament_name: string | null;
  team_ids: number[]; teams: TeamRef[]; innings: InningsRef[];
}

export interface BattingRow { batting_performance_id: number; innings_id: number; player_id: number; runs: number; balls_faced: number; fours: number; sixes: number; is_out: boolean; dismissal_type: string | null }
export interface BowlingRow { bowling_performance_id: number; innings_id: number; player_id: number; legal_balls: number; maidens: number; runs_conceded: number; wickets: number; wides: number; no_balls: number }
export interface InningsRow { innings_id: number; match_id: number; batting_team_id: number; bowling_team_id: number; innings_number: number; total_runs: number; wickets: number; legal_balls: number; extras: number; declared: boolean; innings_status: string }

export interface CampaignSummary {
  campaign_id: number; player_id: number; player_name: string; playing_role: string; profile_image: string | null; country_name: string | null;
  campaign_title: string; description: string | null; start_time: string; end_time: string;
  minimum_valuation: number; maximum_valuation: number; status: 'Scheduled' | 'Active' | 'Closed' | 'Cancelled';
  participants: number; avg_valuation: number | null; min_bid: number | null; max_bid: number | null; median_valuation: number | null;
}

export interface Page<T> { rows: T[]; total: number }
export interface Option { value: string | number; label: string }
