import type {
  GameStatus,
  GridDimensions,
  LobbyRealtimeEventReason,
  MoveAcceptedResult,
  MoveIntent,
  MoveRejectedResult,
  PlayerSeat
} from "shared";
import type { GameStorageRecord, GameStorageValue } from "./game-storage";
import type { PlayerRecord } from "./player";

export interface GameRepository {
  create(game: GameStorageValue): void;
  load(gameId: string): GameStorageRecord | null;
  require(gameId: string): GameStorageRecord;
  save(record: GameStorageRecord): void;
  listLobbyGames(
    playerId: string | undefined,
    limit: number
  ): { openGames: GameStorageRecord[]; myGames: GameStorageRecord[] };
  getStoredMatchId(gameId: string): string | null;
  storeMatchId(gameId: string, matchId: string): void;
}

export interface PlayerRepository {
  upsert(ctx: RuntimeContext, requestedDisplayName?: unknown): PlayerRecord;
  findByNakamaUserId(nakamaUserId: string): PlayerRecord | null;
  touch(playerId: string): void;
}

export interface MatchRegistry {
  findOrCreate(gameId: string): string;
}

export interface LobbyEventPublisher {
  publish(reason: LobbyRealtimeEventReason, gameId: string, status: GameStatus): void;
}

export type GameCommandResult<T> =
  | ({ ok: true } & T)
  | { ok: false; code: string; message: string };

export interface CreateGameResult {
  gameId: string;
  playerSeat: PlayerSeat;
  grid: GridDimensions;
}

export type SubmitMoveResult =
  | ({ ok: true } & MoveAcceptedResult)
  | ({ ok: false } & MoveRejectedResult);

export interface SubmitMoveCommand {
  intent: MoveIntent;
  now: string;
}
