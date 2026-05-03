export const MATCH_MODULE_NAME = "dots_and_boxes";
export const DEFAULT_DOT_ROWS = 5;
export const DEFAULT_DOT_COLUMNS = 5;
export const MIN_GRID_DOTS = 2;
export const MAX_GRID_DOTS = 8;
export const MAX_V1_PLAYERS = 2;

export const RPC_CREATE_GAME = "create_game";
export const RPC_LIST_GAMES = "list_games";
export const RPC_JOIN_GAME = "join_game";
export const RPC_REJOIN_GAME = "rejoin_game";
export const RPC_CANCEL_GAME = "cancel_game";
export const RPC_JOIN_LOBBY = "join_lobby";
export const RPC_LEAVE_LOBBY = "leave_lobby";

export const LOBBY_STREAM_MODE = 8;
export const LOBBY_STREAM_LABEL = "dots-lobby-v1";

export const OPCODE_FORFEIT_GAME = 3;
export const OPCODE_SUBMIT_MOVE = 2;
export const OPCODE_GAME_SNAPSHOT = 101;
export const OPCODE_MOVE_REJECTED = 102;
export const OPCODE_PLAYER_PRESENCE = 103;
export const OPCODE_GAME_COMPLETED = 104;

export const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";
export const PLAYER_COLLECTION = "dots_players";
export const GAME_COLLECTION = "dots_games";

export type RuntimeJsonMap = { [key: string]: unknown };
export type RuntimeGameStatus = "waiting" | "active" | "completed" | "canceled";
export type RuntimeLobbyEventReason = "game_created" | "game_started" | "game_canceled" | "game_completed";
export type RuntimeGameCompletionReason = "board_filled" | "forfeit";
export type RuntimeEdgeOrientation = "horizontal" | "vertical";
export type RuntimeConnectionStatus = "connected" | "disconnected";
export type RuntimeMoveRejectedCode =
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

export interface RuntimeGridDimensions {
  dotRows: number;
  dotColumns: number;
}

export interface RuntimePlayerRecord {
  id: string;
  displayName: string;
  nakamaUserId: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface RuntimePlayerSeat {
  playerId: string;
  seatIndex: number;
  displayName: string;
  connectionStatus: RuntimeConnectionStatus;
  joinedAt: string;
  lastSeenAt?: string;
}

export interface RuntimeEdgeId {
  orientation: RuntimeEdgeOrientation;
  row: number;
  column: number;
}

export interface RuntimeBoxId {
  row: number;
  column: number;
}

export interface RuntimeClaimedBox extends RuntimeBoxId {
  claimedByPlayerId: string;
}

export interface RuntimeMoveIntent {
  gameId: string;
  playerId: string;
  edge: RuntimeEdgeId;
  knownVersion: number;
}

export interface RuntimeAcceptedMove {
  gameId: string;
  sequence: number;
  playerId: string;
  edge: RuntimeEdgeId;
  completedBoxes: RuntimeBoxId[];
  createdAt: string;
}

export interface RuntimeGameResult {
  winnerPlayerId?: string;
  draw: boolean;
  finalScores: RuntimeScoreByPlayerId;
  moveCount: number;
  completedAt: string;
  completionReason: RuntimeGameCompletionReason;
  forfeitedPlayerId?: string;
}

export interface RuntimeScoreByPlayerId {
  [playerId: string]: number;
}

export interface RuntimeGameSnapshot {
  gameId: string;
  grid: RuntimeGridDimensions;
  status: RuntimeGameStatus;
  playerSeats: RuntimePlayerSeat[];
  currentTurnPlayerId?: string;
  drawnEdges: RuntimeEdgeId[];
  claimedBoxes: RuntimeClaimedBox[];
  scores: RuntimeScoreByPlayerId;
  moveCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface RuntimeMoveAcceptedResult {
  status: "accepted";
  snapshot: RuntimeGameSnapshot;
  move: RuntimeAcceptedMove;
  completedBoxes: RuntimeClaimedBox[];
  gameResult?: RuntimeGameResult;
}

export interface RuntimeMoveRejectedResult {
  status: "rejected";
  code: RuntimeMoveRejectedCode;
  reason: string;
  snapshotVersion: number;
}

export type RuntimeApplyMoveResult = RuntimeMoveAcceptedResult | RuntimeMoveRejectedResult;

export interface PersistentMatchState extends nkruntime.MatchState {
  gameId: string;
  snapshot: RuntimeGameSnapshot;
}

export interface RuntimePlayerStorageValue {
  playerId: string;
  displayName: string;
  nakamaUserId: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface RuntimeGameStorageValue {
  gameId: string;
  status: RuntimeGameStatus;
  grid: RuntimeGridDimensions;
  playerSeats: RuntimePlayerSeat[];
  scores: RuntimeScoreByPlayerId;
  snapshot: RuntimeGameSnapshot;
  moves: RuntimeAcceptedMove[];
  currentMatchId?: string;
  outcome?: RuntimeGameResult;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface RuntimeGameStorageRecord {
  value: RuntimeGameStorageValue;
  version?: string;
}
