-- Initial durable persistence schema for Arkadium Dots and Boxes.
-- PostgreSQL 14+ compatible. Uses pgcrypto for UUID generation.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  nakama_user_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'active', 'completed')),
  grid_width integer NOT NULL DEFAULT 5 CHECK (grid_width >= 2),
  grid_height integer NOT NULL DEFAULT 5 CHECK (grid_height >= 2),
  current_turn_player_id uuid,
  current_match_id text,
  winner_player_id uuid,
  draw boolean NOT NULL DEFAULT false,
  move_count integer NOT NULL DEFAULT 0 CHECK (move_count >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status <> 'completed' AND completed_at IS NULL)
    OR (status = 'completed' AND completed_at IS NOT NULL)
  ),
  CHECK (NOT draw OR winner_player_id IS NULL)
);

CREATE TABLE game_players (
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  seat_index integer NOT NULL CHECK (seat_index >= 0),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  connected boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, player_id),
  UNIQUE (game_id, seat_index)
);

ALTER TABLE games
  ADD CONSTRAINT games_current_turn_player_fk
    FOREIGN KEY (id, current_turn_player_id)
    REFERENCES game_players(game_id, player_id)
    DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT games_winner_player_fk
    FOREIGN KEY (id, winner_player_id)
    REFERENCES game_players(game_id, player_id)
    DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  sequence integer NOT NULL CHECK (sequence > 0),
  player_id uuid NOT NULL,
  orientation text NOT NULL CHECK (orientation IN ('horizontal', 'vertical')),
  edge_row integer NOT NULL CHECK (edge_row >= 0),
  edge_column integer NOT NULL CHECK (edge_column >= 0),
  completed_box_count integer NOT NULL DEFAULT 0 CHECK (completed_box_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, sequence),
  UNIQUE (game_id, orientation, edge_row, edge_column),
  FOREIGN KEY (game_id, player_id)
    REFERENCES game_players(game_id, player_id)
);

CREATE TABLE game_snapshots (
  game_id uuid PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 0),
  state_json jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE match_outcomes (
  game_id uuid PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  winner_player_id uuid,
  draw boolean NOT NULL DEFAULT false,
  final_scores_json jsonb NOT NULL,
  move_count integer NOT NULL CHECK (move_count >= 0),
  duration_seconds integer NOT NULL CHECK (duration_seconds >= 0),
  completed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT draw OR winner_player_id IS NULL),
  FOREIGN KEY (game_id, winner_player_id)
    REFERENCES game_players(game_id, player_id)
);

CREATE INDEX idx_games_status_updated_at
  ON games (status, updated_at DESC);

CREATE INDEX idx_games_current_turn_player
  ON games (current_turn_player_id)
  WHERE current_turn_player_id IS NOT NULL;

CREATE INDEX idx_game_players_player_games
  ON game_players (player_id, game_id);

CREATE INDEX idx_moves_game_sequence
  ON moves (game_id, sequence);

CREATE INDEX idx_moves_player_created_at
  ON moves (player_id, created_at DESC);

CREATE INDEX idx_game_snapshots_updated_at
  ON game_snapshots (updated_at DESC);

CREATE INDEX idx_match_outcomes_completed_at
  ON match_outcomes (completed_at DESC);

CREATE INDEX idx_match_outcomes_winner_completed_at
  ON match_outcomes (winner_player_id, completed_at DESC)
  WHERE winner_player_id IS NOT NULL;
