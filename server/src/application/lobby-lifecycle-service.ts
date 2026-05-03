import type {
  GameRepository,
  LobbyEventPublisher,
  MatchRegistry,
  PlayerRepository
} from "../domain/contracts";
import { Game } from "../domain/game";
import {
  DEFAULT_GRID_DIMENSIONS,
  MAX_GRID_DOTS,
  MIN_GRID_DOTS
} from "shared";
import type { GridDimensions } from "shared";
import type { GameStorageRecord } from "../domain/game-storage";
import type { PlayerRecord } from "../domain/player";
import type {
  JsonMap
} from "../runtime/json";
import { optionalIsoString, toNumber } from "../runtime/json";

export class LobbyLifecycleService {
  constructor(
    private readonly games: GameRepository,
    private readonly players: PlayerRepository,
    private readonly matches: MatchRegistry,
    private readonly lobbyEvents: LobbyEventPublisher,
    private readonly idGenerator: () => string = createGameId
  ) {}

  create(ctx: RuntimeContext, payload: JsonMap): JsonMap {
    const player = this.players.upsert(ctx, payload.displayName);
    const grid = gridFromPayload(payload.grid);
    const now = new Date().toISOString();
    const created = Game.createWaiting(this.idGenerator(), player, grid, now);

    this.games.create(created.game.toStorage());
    const matchId = this.matches.findOrCreate(created.game.toStorage().gameId);
    this.lobbyEvents.publish("game_created", created.game.toStorage().gameId, "waiting");

    return {
      ok: true,
      gameId: created.game.toStorage().gameId,
      matchId,
      playerSeat: created.playerSeat,
      snapshot: created.game.snapshot
    };
  }

  list(ctx: RuntimeContext, payload: JsonMap, limit: number): JsonMap {
    const player = ctx.userId ? this.players.upsert(ctx, payload.displayName) : null;
    const rows = this.games.listLobbyGames(player ? player.id : undefined, limit);
    const openGames: JsonMap[] = [];
    const myGames: JsonMap[] = [];

    appendSummaries(openGames, rows.openGames, this.matches);
    appendSummaries(myGames, rows.myGames, this.matches);

    return { ok: true, openGames, myGames, games: openGames };
  }

  join(
    ctx: RuntimeContext,
    payload: JsonMap,
    gameId: string
  ): { ok: true; response: JsonMap; player: PlayerRecord; startedGame: boolean } | { ok: false; code: string; message: string } {
    const player = this.players.upsert(ctx, payload.displayName);
    const record = this.games.load(gameId);
    if (!record) {
      return { ok: false, code: "game_not_found", message: "Game was not found." };
    }

    const game = Game.fromStorage(record.value);
    const joined = game.seatPlayer(player, new Date().toISOString());
    if (!joined.ok) {
      return joined;
    }

    record.value = game.toStorage();
    try {
      this.games.save(record);
    } catch (error) {
      return { ok: false, code: "game_full", message: "Game was updated by another player. Try refreshing the lobby." };
    }

    const matchId = this.matches.findOrCreate(gameId);
    if (joined.startedGame) {
      this.lobbyEvents.publish("game_started", gameId, "active");
    }

    return {
      ok: true,
      player,
      startedGame: joined.startedGame,
      response: {
        ok: true,
        gameId,
        matchId,
        playerSeat: joined.playerSeat,
        snapshot: joined.snapshot
      }
    };
  }

  rejoin(
    ctx: RuntimeContext,
    payload: JsonMap,
    gameId: string,
    previousMatchId?: string | null
  ): { ok: true; response: JsonMap; player: PlayerRecord } | { ok: false; code: string; message: string } {
    const player = this.players.upsert(ctx, payload.displayName);
    const record = this.games.load(gameId);
    if (!record) {
      return { ok: false, code: "game_not_found", message: "Game was not found." };
    }

    const game = Game.fromStorage(record.value);
    const rejoined = game.rejoinSeat(player, new Date().toISOString());
    if (!rejoined.ok) {
      return rejoined;
    }

    record.value = game.toStorage();
    this.games.save(record);
    this.players.touch(player.id);

    const matchId = this.matches.findOrCreate(gameId);
    return {
      ok: true,
      player,
      response: {
        ok: true,
        gameId,
        matchId,
        previousMatchId,
        matchReplaced: previousMatchId ? previousMatchId !== matchId : false,
        playerSeat: rejoined.playerSeat,
        snapshot: rejoined.snapshot
      }
    };
  }

  cancel(
    ctx: RuntimeContext,
    payload: JsonMap,
    gameId: string
  ): { ok: true; response: JsonMap; player: PlayerRecord } | { ok: false; code: string; message: string } {
    const player = this.players.upsert(ctx, payload.displayName);
    const record = this.games.load(gameId);
    if (!record) {
      return { ok: false, code: "game_not_found", message: "Game was not found." };
    }

    const game = Game.fromStorage(record.value);
    const canceled = game.cancel(player.id, new Date().toISOString());
    if (!canceled.ok) {
      return canceled;
    }

    record.value = game.toStorage();
    this.games.save(record);
    this.players.touch(player.id);
    this.lobbyEvents.publish("game_canceled", gameId, "canceled");

    return {
      ok: true,
      player,
      response: { ok: true, gameId, status: "canceled" }
    };
  }
}

function appendSummaries(
  target: JsonMap[],
  records: GameStorageRecord[],
  matches: MatchRegistry
): void {
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    target.push(gameSummaryFromRecord(record, matches.findOrCreate(record.value.gameId)));
  }
}

function gameSummaryFromRecord(record: GameStorageRecord, matchId: string): JsonMap {
  return {
    gameId: record.value.gameId,
    matchId,
    status: record.value.status,
    grid: {
      dotRows: record.value.grid.dotRows,
      dotColumns: record.value.grid.dotColumns
    },
    playerSeats: record.value.playerSeats,
    createdAt: record.value.createdAt,
    updatedAt: record.value.updatedAt,
    startedAt: optionalIsoString(record.value.startedAt)
  };
}

export function gridFromPayload(value: unknown): GridDimensions {
  const grid = value && typeof value === "object" ? value as JsonMap : {};
  const dotRows = toNumber(grid.dotRows);
  const dotColumns = toNumber(grid.dotColumns);

  if (!isValidGridSize(dotRows) || !isValidGridSize(dotColumns)) {
    return { ...DEFAULT_GRID_DIMENSIONS };
  }

  return { dotRows, dotColumns };
}

export function limitFromPayload(value: unknown): number {
  const requestedLimit = toNumber(value);
  if (!isFinite(requestedLimit) || requestedLimit < 1) {
    return 25;
  }

  return Math.min(50, Math.floor(requestedLimit));
}

function isValidGridSize(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= MIN_GRID_DOTS && value <= MAX_GRID_DOTS;
}

function createGameId(): string {
  return "game-" + new Date().getTime().toString(36) + "-" + Math.floor(Math.random() * 1000000000).toString(36);
}
