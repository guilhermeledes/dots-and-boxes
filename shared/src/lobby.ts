import type { GameId, GameStatus, GridDimensions } from "./game";
import type { PlayerId, PlayerSeat } from "./player";
import type { GameSnapshot } from "./snapshot";

export type NakamaMatchId = string;

export type LobbyGameStatus = GameStatus;

export const LOBBY_RPC_IDS = {
  CREATE_GAME: "create_game",
  LIST_GAMES: "list_games",
  JOIN_GAME: "join_game",
  REJOIN_GAME: "rejoin_game",
  CANCEL_GAME: "cancel_game",
  JOIN_LOBBY: "join_lobby",
  LEAVE_LOBBY: "leave_lobby"
} as const;

export type LobbyRpcId = (typeof LOBBY_RPC_IDS)[keyof typeof LOBBY_RPC_IDS];

export type LobbyRealtimeEventReason =
  | "game_created"
  | "game_started"
  | "game_canceled"
  | "game_completed";

export interface LobbyRealtimeEvent {
  type: "lobby_realtime_event";
  reason: LobbyRealtimeEventReason;
  gameId: GameId;
  status: LobbyGameStatus;
  occurredAt: string;
}

export type LobbyErrorCode =
  | "game_not_found"
  | "game_not_joinable"
  | "game_full"
  | "player_not_seated"
  | "game_not_cancelable"
  | "game_not_active"
  | "game_already_finished"
  | "invalid_request"
  | "internal_error";

export interface LobbyErrorResponse {
  ok: false;
  code: LobbyErrorCode;
  message: string;
  gameId?: GameId;
}

export interface LobbyGameSummary {
  gameId: GameId;
  matchId: NakamaMatchId;
  status: LobbyGameStatus;
  grid: GridDimensions;
  playerSeats: PlayerSeat[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
}

export interface CreateGameRequest {
  playerId: PlayerId;
  grid?: GridDimensions;
}

export interface CreateGameSuccessResponse {
  ok: true;
  gameId: GameId;
  matchId: NakamaMatchId;
  playerSeat: PlayerSeat;
  snapshot: GameSnapshot;
}

export type CreateGameResponse = CreateGameSuccessResponse | LobbyErrorResponse;

export interface ListGamesRequest {
  playerId?: PlayerId;
  status?: LobbyGameStatus;
  limit?: number;
  cursor?: string;
}

export interface ListGamesResponse {
  ok: true;
  openGames: LobbyGameSummary[];
  myGames: LobbyGameSummary[];
  games: LobbyGameSummary[];
  nextCursor?: string;
}

export interface JoinGameRequest {
  gameId: GameId;
  playerId: PlayerId;
}

export interface JoinGameSuccessResponse {
  ok: true;
  gameId: GameId;
  matchId: NakamaMatchId;
  playerSeat: PlayerSeat;
  snapshot: GameSnapshot;
}

export type JoinGameResponse = JoinGameSuccessResponse | LobbyErrorResponse;

export interface CancelGameRequest {
  gameId: GameId;
  playerId: PlayerId;
}

export interface CancelGameSuccessResponse {
  ok: true;
  gameId: GameId;
  status: Extract<GameStatus, "canceled">;
}

export type CancelGameResponse = CancelGameSuccessResponse | LobbyErrorResponse;

export interface RejoinGameRequest {
  gameId: GameId;
  playerId: PlayerId;
  lastKnownMatchId?: NakamaMatchId;
}

export interface RejoinGameSuccessResponse {
  ok: true;
  gameId: GameId;
  matchId: NakamaMatchId;
  previousMatchId?: NakamaMatchId;
  matchReplaced: boolean;
  playerSeat: PlayerSeat;
  snapshot: GameSnapshot;
}

export type RejoinGameResponse = RejoinGameSuccessResponse | LobbyErrorResponse;
