import type { GameId, GameResult } from "./game";
import type { MoveIntent, MoveRejectedCode } from "./move";
import type { PlayerId, PlayerConnectionStatus, ScoreByPlayerId } from "./player";
import type { GameSnapshot, SnapshotReason } from "./snapshot";

export interface JoinGameMessage {
  type: "join_game";
  gameId: GameId;
  playerId: PlayerId;
}

export interface SubmitMoveMessage {
  type: "submit_move";
  move: MoveIntent;
}

export type ClientToServerMessage = JoinGameMessage | SubmitMoveMessage;

export interface GameSnapshotMessage {
  type: "game_snapshot";
  snapshot: GameSnapshot;
  reason: SnapshotReason;
}

export interface MoveRejectedMessage {
  type: "move_rejected";
  gameId: GameId;
  playerId: PlayerId;
  code: MoveRejectedCode;
  reason: string;
  currentVersion: number;
}

export interface PlayerPresenceMessage {
  type: "player_presence";
  gameId: GameId;
  playerId: PlayerId;
  connectionStatus: PlayerConnectionStatus;
}

export interface GameCompletedMessage {
  type: "game_completed";
  gameId: GameId;
  finalSnapshot: GameSnapshot;
  result: GameResult;
  finalScores: ScoreByPlayerId;
  moveCount: number;
}

export type ServerToClientMessage =
  | GameSnapshotMessage
  | MoveRejectedMessage
  | PlayerPresenceMessage
  | GameCompletedMessage;

export type RealtimeMessage = ClientToServerMessage | ServerToClientMessage;
