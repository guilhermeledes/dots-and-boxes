var MATCH_MODULE_NAME = "dots_and_boxes";
var DEFAULT_DOT_ROWS = 5;
var DEFAULT_DOT_COLUMNS = 5;
var MAX_V1_PLAYERS = 2;

var RPC_CREATE_GAME = "create_game";
var RPC_LIST_GAMES = "list_games";
var RPC_JOIN_GAME = "join_game";
var RPC_REJOIN_GAME = "rejoin_game";

var OPCODE_SUBMIT_MOVE = 2;
var OPCODE_GAME_SNAPSHOT = 101;
var OPCODE_MOVE_REJECTED = 102;
var OPCODE_PLAYER_PRESENCE = 103;
var OPCODE_GAME_COMPLETED = 104;

type RuntimeSqlRow = { [column: string]: unknown };
type RuntimeGameStatus = "waiting" | "active" | "completed";
type RuntimeEdgeOrientation = "horizontal" | "vertical";
type RuntimeConnectionStatus = "connected" | "disconnected";
type RuntimeMoveRejectedCode =
  | "game_not_found"
  | "game_not_active"
  | "player_not_seated"
  | "not_player_turn"
  | "invalid_game_state"
  | "edge_out_of_bounds"
  | "edge_already_drawn"
  | "stale_snapshot"
  | "invalid_message"
  | "internal_error";

interface RuntimeGridDimensions {
  dotRows: number;
  dotColumns: number;
}

interface RuntimePlayerRecord {
  id: string;
  displayName: string;
  nakamaUserId: string;
  createdAt: string;
  lastSeenAt: string;
}

interface RuntimePlayerSeat {
  playerId: string;
  seatIndex: number;
  displayName: string;
  connectionStatus: RuntimeConnectionStatus;
  joinedAt: string;
  lastSeenAt?: string;
}

interface RuntimeEdgeId {
  orientation: RuntimeEdgeOrientation;
  row: number;
  column: number;
}

interface RuntimeBoxId {
  row: number;
  column: number;
}

interface RuntimeClaimedBox extends RuntimeBoxId {
  claimedByPlayerId: string;
}

interface RuntimeMoveIntent {
  gameId: string;
  playerId: string;
  edge: RuntimeEdgeId;
  knownVersion: number;
}

interface RuntimeAcceptedMove {
  gameId: string;
  sequence: number;
  playerId: string;
  edge: RuntimeEdgeId;
  completedBoxes: RuntimeBoxId[];
  createdAt: string;
}

interface RuntimeGameResult {
  winnerPlayerId?: string;
  draw: boolean;
  finalScores: RuntimeScoreByPlayerId;
  moveCount: number;
  completedAt: string;
}

interface RuntimeScoreByPlayerId {
  [playerId: string]: number;
}

interface RuntimeGameSnapshot {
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

interface RuntimeMoveAcceptedResult {
  status: "accepted";
  snapshot: RuntimeGameSnapshot;
  move: RuntimeAcceptedMove;
  completedBoxes: RuntimeClaimedBox[];
  gameResult?: RuntimeGameResult;
}

interface RuntimeMoveRejectedResult {
  status: "rejected";
  code: RuntimeMoveRejectedCode;
  reason: string;
  snapshotVersion: number;
}

type RuntimeApplyMoveResult = RuntimeMoveAcceptedResult | RuntimeMoveRejectedResult;

interface PersistentMatchState extends nkruntime.MatchState {
  gameId: string;
  snapshot: RuntimeGameSnapshot;
}
