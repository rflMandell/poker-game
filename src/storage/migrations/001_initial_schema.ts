export const INITIAL_SCHEMA_VERSION = 1;

export const SQLITE_PRAGMAS_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
`;

export const INITIAL_SCHEMA_SQL = `
-- 1. Player Profile (Guest-First + Basic Metrics + Cloud Sync Metadata)
CREATE TABLE IF NOT EXISTS player_profile (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  chip_balance INTEGER NOT NULL DEFAULT 1000 CHECK (chip_balance >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 0 CHECK (level >= 0),

  hands_played INTEGER NOT NULL DEFAULT 0 CHECK (hands_played >= 0),
  hands_won INTEGER NOT NULL DEFAULT 0 CHECK (hands_won >= 0),
  biggest_pot INTEGER NOT NULL DEFAULT 0 CHECK (biggest_pot >= 0),
  best_hand_category TEXT,
  best_hand_cards_json TEXT,
  tournaments_won INTEGER NOT NULL DEFAULT 0 CHECK (tournaments_won >= 0),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),

  membership_active INTEGER NOT NULL DEFAULT 0 CHECK (membership_active IN (0, 1)),
  membership_expires_at INTEGER,

  cloud_provider TEXT CHECK (cloud_provider IN ('apple_icloud', 'google_play_games')),
  cloud_player_id TEXT,
  sync_counter INTEGER NOT NULL DEFAULT 0 CHECK (sync_counter >= 0),
  last_synced_at INTEGER,

  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 2. Season Progress
CREATE TABLE IF NOT EXISTS season_progress (
  season_id TEXT PRIMARY KEY NOT NULL,
  season_xp INTEGER NOT NULL DEFAULT 0 CHECK (season_xp >= 0),
  current_tier INTEGER NOT NULL DEFAULT 1 CHECK (current_tier >= 1),
  claimed_free_tiers_json TEXT NOT NULL DEFAULT '[]',
  claimed_member_tiers_json TEXT NOT NULL DEFAULT '[]',
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 3. Daily & Weekly Missions
CREATE TABLE IF NOT EXISTS missions (
  mission_id TEXT PRIMARY KEY NOT NULL,
  template_code TEXT NOT NULL,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly')),
  title_en TEXT NOT NULL,
  description_en TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  current_value INTEGER NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  reward_chips INTEGER NOT NULL DEFAULT 0 CHECK (reward_chips >= 0),
  reward_season_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_season_xp >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'claimed', 'expired')),
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  claimed_at INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_missions_status_expires
  ON missions (status, expires_at);

-- 4. Permanent Achievements
CREATE TABLE IF NOT EXISTS achievements (
  achievement_code TEXT PRIMARY KEY NOT NULL,
  title_en TEXT NOT NULL,
  description_en TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  current_value INTEGER NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  reward_chips INTEGER NOT NULL DEFAULT 0 CHECK (reward_chips >= 0),
  reward_cosmetic_id TEXT,
  unlocked_at INTEGER,
  claimed_at INTEGER,
  updated_at INTEGER NOT NULL
);

-- 5. Cosmetics Inventory
CREATE TABLE IF NOT EXISTS cosmetics_inventory (
  cosmetic_id TEXT PRIMARY KEY NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('face', 'back', 'theme', 'chip')),
  display_name_en TEXT NOT NULL,
  unlock_source TEXT NOT NULL CHECK (
    unlock_source IN ('default', 'season', 'wheel', 'achievement', 'membership', 'level')
  ),
  is_equipped INTEGER NOT NULL DEFAULT 0 CHECK (is_equipped IN (0, 1)),
  unlocked_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cosmetics_category_equipped
  ON cosmetics_inventory (category, is_equipped);

-- 6. Append-Only Play Money Ledger
CREATE TABLE IF NOT EXISTS wallet_transactions (
  tx_id TEXT PRIMARY KEY NOT NULL,
  player_id TEXT NOT NULL REFERENCES player_profile(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (
    tx_type IN (
      'initial_grant',
      'free_refill',
      'daily_bonus',
      'wheel_spin',
      'rewarded_ad_bonus',
      'mission_claim',
      'achievement_claim',
      'season_claim',
      'cash_buy_in',
      'cash_top_up',
      'cash_cash_out',
      'tournament_buy_in',
      'tournament_payout',
      'cloud_merge_adjustment',
      'emergency_bailout'
    )
  ),
  amount INTEGER NOT NULL,
  balance_before INTEGER NOT NULL CHECK (balance_before >= 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reference_id TEXT,
  metadata_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_created
  ON wallet_transactions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_type_ref
  ON wallet_transactions (tx_type, reference_id);

-- 7. Game Sessions Summary
CREATE TABLE IF NOT EXISTS game_sessions (
  session_id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('cash', 'tournament')),
  room_id TEXT NOT NULL CHECK (
    room_id IN (
      'kitchen_table',
      'neighborhood_game',
      'downtown_cardroom',
      'velvet_lounge',
      'high_roller_suite',
      'monte_carlo_private'
    )
  ),
  table_size INTEGER NOT NULL CHECK (table_size BETWEEN 2 AND 6),
  ai_difficulty TEXT NOT NULL CHECK (
    ai_difficulty IN ('Rookie', 'Casual', 'Regular', 'Shark', 'Pro', 'Master')
  ),
  buy_in_total INTEGER NOT NULL CHECK (buy_in_total >= 0),
  cash_out_total INTEGER NOT NULL DEFAULT 0 CHECK (cash_out_total >= 0),
  net_profit INTEGER NOT NULL DEFAULT 0,
  hands_played INTEGER NOT NULL DEFAULT 0 CHECK (hands_played >= 0),
  hands_won INTEGER NOT NULL DEFAULT 0 CHECK (hands_won >= 0),
  biggest_pot INTEGER NOT NULL DEFAULT 0 CHECK (biggest_pot >= 0),
  best_hand_category TEXT,
  tournament_placement INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_sessions_started
  ON game_sessions (started_at DESC);

-- 8. Atomic Active Match Snapshot
CREATE TABLE IF NOT EXISTS match_snapshot (
  snapshot_id TEXT PRIMARY KEY NOT NULL DEFAULT 'active_match',
  session_id TEXT NOT NULL REFERENCES game_sessions(session_id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('cash', 'tournament')),
  room_id TEXT NOT NULL,
  table_size INTEGER NOT NULL CHECK (table_size BETWEEN 2 AND 6),
  hand_number INTEGER NOT NULL CHECK (hand_number >= 1),
  blind_level INTEGER NOT NULL DEFAULT 1 CHECK (blind_level >= 1),
  state_json TEXT NOT NULL,
  integrity_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  updated_at INTEGER NOT NULL
);

-- 9. Lightweight Hand History Summary
CREATE TABLE IF NOT EXISTS hand_history_summary (
  hand_id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES game_sessions(session_id) ON DELETE CASCADE,
  room_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('cash', 'tournament')),
  hand_number INTEGER NOT NULL CHECK (hand_number >= 1),
  total_pot INTEGER NOT NULL CHECK (total_pot >= 0),
  human_net_delta INTEGER NOT NULL,
  human_won INTEGER NOT NULL CHECK (human_won IN (0, 1)),
  best_hand_category TEXT,
  went_to_showdown INTEGER NOT NULL CHECK (went_to_showdown IN (0, 1)),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hand_history_created
  ON hand_history_summary (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_hand_history_session
  ON hand_history_summary (session_id, hand_number DESC);
`;
