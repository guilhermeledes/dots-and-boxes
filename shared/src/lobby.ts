import type { GameId, GameStatus, GridDimensions } from "./game";
import type { PlayerId, PlayerSeat } from "./player";
import type { GameSnapshot } from "./snapshot";

export type NakamaMatchId = string;

export type LobbyGameStatus = Extract<GameStatus, "waiting" | "active" | "completed">;

export type LobbyErrorCode =
  | "game_not_found"
  | "game_not_joinable"
  | "game_full"
  | "player_not_seated"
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

