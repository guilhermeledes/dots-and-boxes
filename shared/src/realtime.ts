import type { GameId, GameResult } from "./game";
import type { MoveIntent, MoveRejectedCode } from "./move";
import type { PlayerId, PlayerConnectionStatus, ScoreByPlayerId } from "./player";
import type { GameSnapshot, SnapshotReason } from "./snapshot";

export const REALTIME_OPCODES = {
  JOIN_GAME: 1,
  SUBMIT_MOVE: 2,
  FORFEIT_GAME: 3,
  GAME_SNAPSHOT: 101,
  MOVE_REJECTED: 102,
  PLAYER_PRESENCE: 103,
  GAME_COMPLETED: 104
} as const;

export type RealtimeOpcode =
  (typeof REALTIME_OPCODES)[keyof typeof REALTIME_OPCODES];

export interface JoinGameMessage {
  type: "join_game";
  gameId: GameId;
  playerId: PlayerId;
}

export interface SubmitMoveMessage {
  type: "submit_move";
  move: MoveIntent;
}

export interface ForfeitGameMessage {
  type: "forfeit_game";
  gameId: GameId;
  playerId: PlayerId;
}

export type ClientToServerMessage = JoinGameMessage | SubmitMoveMessage | ForfeitGameMessage;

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

export interface RealtimeMessageByOpcode {
  [REALTIME_OPCODES.JOIN_GAME]: JoinGameMessage;
  [REALTIME_OPCODES.SUBMIT_MOVE]: SubmitMoveMessage;
  [REALTIME_OPCODES.FORFEIT_GAME]: ForfeitGameMessage;
  [REALTIME_OPCODES.GAME_SNAPSHOT]: GameSnapshotMessage;
  [REALTIME_OPCODES.MOVE_REJECTED]: MoveRejectedMessage;
  [REALTIME_OPCODES.PLAYER_PRESENCE]: PlayerPresenceMessage;
  [REALTIME_OPCODES.GAME_COMPLETED]: GameCompletedMessage;
}

export type ClientRealtimeOpcode =
  | typeof REALTIME_OPCODES.JOIN_GAME
  | typeof REALTIME_OPCODES.SUBMIT_MOVE
  | typeof REALTIME_OPCODES.FORFEIT_GAME;

export type ServerRealtimeOpcode =
  | typeof REALTIME_OPCODES.GAME_SNAPSHOT
  | typeof REALTIME_OPCODES.MOVE_REJECTED
  | typeof REALTIME_OPCODES.PLAYER_PRESENCE
  | typeof REALTIME_OPCODES.GAME_COMPLETED;

export type ClientMessageByOpcode = Pick<
  RealtimeMessageByOpcode,
  ClientRealtimeOpcode
>;

export type ServerMessageByOpcode = Pick<
  RealtimeMessageByOpcode,
  ServerRealtimeOpcode
>;
