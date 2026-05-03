import type { PlayerId } from "./player";

export type EdgeOrientation = "horizontal" | "vertical";

export interface EdgeId {
  orientation: EdgeOrientation;
  row: number;
  column: number;
}

export interface BoxId {
  row: number;
  column: number;
}

export interface ClaimedBox extends BoxId {
  claimedByPlayerId: PlayerId;
}

export interface MoveIntent {
  gameId: string;
  playerId: PlayerId;
  edge: EdgeId;
  knownVersion: number;
}

export interface AcceptedMove {
  gameId: string;
  sequence: number;
  playerId: PlayerId;
  edge: EdgeId;
  completedBoxes: BoxId[];
  createdAt: string;
}

export type MoveRejectedCode =
  | "game_not_found"
  | "game_not_active"
  | "game_already_finished"
  | "player_not_seated"
  | "not_player_turn"
  | "invalid_game_state"
  | "edge_out_of_bounds"
  | "edge_already_drawn"
  | "stale_snapshot"
  | "invalid_message"
  | "internal_error";
