import type {
  RuntimeGameStatus,
  RuntimeGameStorageRecord,
  RuntimeGameStorageValue,
  RuntimeGridDimensions,
  RuntimeLobbyEventReason,
  RuntimeMoveAcceptedResult,
  RuntimeMoveIntent,
  RuntimeMoveRejectedResult,
  RuntimePlayerRecord,
  RuntimePlayerSeat
} from "../runtime/types";

export interface GameRepository {
  create(game: RuntimeGameStorageValue): void;
  load(gameId: string): RuntimeGameStorageRecord | null;
  require(gameId: string): RuntimeGameStorageRecord;
  save(record: RuntimeGameStorageRecord): void;
  listLobbyGames(
    playerId: string | undefined,
    limit: number
  ): { openGames: RuntimeGameStorageRecord[]; myGames: RuntimeGameStorageRecord[] };
  getStoredMatchId(gameId: string): string | null;
  storeMatchId(gameId: string, matchId: string): void;
}

export interface PlayerRepository {
  upsert(ctx: RuntimeContext, requestedDisplayName?: unknown): RuntimePlayerRecord;
  findByNakamaUserId(nakamaUserId: string): RuntimePlayerRecord | null;
  touch(playerId: string): void;
}

export interface MatchRegistry {
  findOrCreate(gameId: string): string;
}

export interface LobbyEventPublisher {
  publish(reason: RuntimeLobbyEventReason, gameId: string, status: RuntimeGameStatus): void;
}

export type GameCommandResult<T> =
  | ({ ok: true } & T)
  | { ok: false; code: string; message: string };

export interface CreateGameResult {
  gameId: string;
  playerSeat: RuntimePlayerSeat;
  grid: RuntimeGridDimensions;
}

export type SubmitMoveResult =
  | ({ ok: true } & RuntimeMoveAcceptedResult)
  | ({ ok: false } & RuntimeMoveRejectedResult);

export interface SubmitMoveCommand {
  intent: RuntimeMoveIntent;
  now: string;
}
