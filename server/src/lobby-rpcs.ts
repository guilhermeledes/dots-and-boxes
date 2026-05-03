import {
  cancelDurableGame,
  createDurableGame,
  getStoredMatchId,
  listLobbyGames,
  joinDurableGame,
  rejoinDurableGame,
  storeMatchId,
  upsertRuntimePlayer
} from "./persistence";
import {
  DEFAULT_DOT_COLUMNS,
  DEFAULT_DOT_ROWS,
  MAX_GRID_DOTS,
  MATCH_MODULE_NAME,
  MIN_GRID_DOTS
} from "./runtime-types";
import type {
  RuntimeGameStorageRecord,
  RuntimeGridDimensions,
  RuntimeJsonMap
} from "./runtime-types";
import {
  errorToMessage,
  optionalIsoString,
  parseJsonObject,
  rpcLobbyError,
  rpcOk,
  stringifyJson,
  toNumber
} from "./runtime-json";
import { publishLobbyEvent } from "./lobby-stream";

export function rpcCreateGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    const parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    const player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    const grid = gridFromPayload(parsed.value.grid);
    const created = createDurableGame(nk, player, grid);
    const matchId = findOrCreateMatch(nk, created.gameId);
    publishLobbyEvent(nk, "game_created", created.gameId, "waiting");

    logger.info("created durable game %s for player %s", created.gameId, player.id);

    return rpcOk({
      ok: true,
      gameId: created.gameId,
      matchId,
      playerSeat: created.playerSeat,
      snapshot: created.snapshot
    });
  } catch (error) {
    logger.error("create_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to create game.");
  }
}

export function rpcListGames(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    const parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    const player = ctx.userId ? upsertRuntimePlayer(ctx, nk, parsed.value.displayName) : null;

    const limit = limitFromPayload(parsed.value.limit);
    const rows = listLobbyGames(nk, player ? player.id : undefined, limit);
    const openGames: RuntimeJsonMap[] = [];
    const myGames: RuntimeJsonMap[] = [];

    for (let index = 0; index < rows.openGames.length; index += 1) {
      const record = rows.openGames[index];
      const gameId = record.value.gameId;
      const matchId = findOrCreateMatch(nk, gameId);
      openGames.push(gameSummaryFromRecord(record, matchId));
    }

    for (let index = 0; index < rows.myGames.length; index += 1) {
      const record = rows.myGames[index];
      const gameId = record.value.gameId;
      const matchId = findOrCreateMatch(nk, gameId);
      myGames.push(gameSummaryFromRecord(record, matchId));
    }

    return rpcOk({ ok: true, openGames, myGames, games: openGames });
  } catch (error) {
    logger.error("list_games failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to list games.");
  }
}

export function rpcCancelGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    const parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    const gameId = stringField(parsed.value, "gameId");
    if (!gameId) {
      return rpcLobbyError("invalid_request", "gameId is required.");
    }

    const player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    if (!requestPlayerMatches(parsed.value, player.id, ctx.userId)) {
      return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
    }

    const canceled = cancelDurableGame(nk, gameId, player.id);
    if (!canceled.ok) {
      return rpcLobbyError(canceled.code, canceled.message, gameId);
    }

    logger.info("player %s canceled waiting durable game %s", player.id, gameId);
    publishLobbyEvent(nk, "game_canceled", gameId, "canceled");
    return rpcOk({ ok: true, gameId, status: "canceled" });
  } catch (error) {
    logger.error("cancel_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to cancel game.");
  }
}

export function rpcJoinGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    const parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    const gameId = stringField(parsed.value, "gameId");
    if (!gameId) {
      return rpcLobbyError("invalid_request", "gameId is required.");
    }

    const player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    if (!requestPlayerMatches(parsed.value, player.id, ctx.userId)) {
      return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
    }

    const joined = joinDurableGame(nk, gameId, player);
    if (!joined.ok) {
      return rpcLobbyError(joined.code, joined.message, gameId);
    }

    const matchId = findOrCreateMatch(nk, gameId);
    logger.info("player %s joined durable game %s", player.id, gameId);
    if (joined.startedGame) {
      publishLobbyEvent(nk, "game_started", gameId, "active");
    }

    return rpcOk({
      ok: true,
      gameId,
      matchId,
      playerSeat: joined.playerSeat,
      snapshot: joined.snapshot
    });
  } catch (error) {
    logger.error("join_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to join game.");
  }
}

export function rpcRejoinGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    const parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    const gameId = stringField(parsed.value, "gameId");
    if (!gameId) {
      return rpcLobbyError("invalid_request", "gameId is required.");
    }

    const previousMatchId = stringField(parsed.value, "lastKnownMatchId");
    const player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    if (!requestPlayerMatches(parsed.value, player.id, ctx.userId)) {
      return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
    }

    const rejoined = rejoinDurableGame(nk, gameId, player);
    if (!rejoined.ok) {
      return rpcLobbyError(rejoined.code, rejoined.message, gameId);
    }

    const matchId = findOrCreateMatch(nk, gameId);
    logger.info("player %s rejoined durable game %s", player.id, gameId);

    return rpcOk({
      ok: true,
      gameId,
      matchId,
      previousMatchId,
      matchReplaced: previousMatchId ? previousMatchId !== matchId : false,
      playerSeat: rejoined.playerSeat,
      snapshot: rejoined.snapshot
    });
  } catch (error) {
    logger.error("rejoin_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to rejoin game.");
  }
}

export function findOrCreateMatch(nk: Nakama, gameId: string): string {
  const storedMatchId = getStoredMatchId(nk, gameId);
  const label = matchLabel(gameId);
  const matches = nk.matchList(100, true, undefined, undefined, undefined, undefined);
  for (let index = 0; index < matches.length; index += 1) {
    if (storedMatchId && matches[index].matchId === storedMatchId) {
      return storedMatchId;
    }

    if (matches[index].label === label) {
      storeMatchId(nk, gameId, matches[index].matchId);
      return matches[index].matchId;
    }
  }

  const matchId = nk.matchCreate(MATCH_MODULE_NAME, { gameId });
  storeMatchId(nk, gameId, matchId);
  return matchId;
}

export function matchLabel(gameId: string): string {
  return stringifyJson({ gameId });
}

function gameSummaryFromRecord(record: RuntimeGameStorageRecord, matchId: string): RuntimeJsonMap {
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

function gridFromPayload(value: unknown): RuntimeGridDimensions {
  const grid = value && typeof value === "object" ? value as RuntimeJsonMap : {};
  const dotRows = toNumber(grid.dotRows);
  const dotColumns = toNumber(grid.dotColumns);

  if (!isValidGridSize(dotRows) || !isValidGridSize(dotColumns)) {
    return { dotRows: DEFAULT_DOT_ROWS, dotColumns: DEFAULT_DOT_COLUMNS };
  }

  return { dotRows, dotColumns };
}

function isValidGridSize(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= MIN_GRID_DOTS && value <= MAX_GRID_DOTS;
}

function limitFromPayload(value: unknown): number {
  const requestedLimit = toNumber(value);
  if (!isFinite(requestedLimit) || requestedLimit < 1) {
    return 25;
  }

  return Math.min(50, Math.floor(requestedLimit));
}

export function stringField(value: RuntimeJsonMap, field: string): string | null {
  const fieldValue = value[field];
  return typeof fieldValue === "string" && fieldValue.trim().length > 0 ? fieldValue.trim() : null;
}

function requestPlayerMatches(
  value: RuntimeJsonMap,
  durablePlayerId: string,
  nakamaUserId?: string
): boolean {
  const requestedPlayerId = stringField(value, "playerId");
  return !requestedPlayerId || requestedPlayerId === durablePlayerId || requestedPlayerId === nakamaUserId;
}
