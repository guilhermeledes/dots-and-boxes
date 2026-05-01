function rpcCreateGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    var parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    var player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    var grid = gridFromPayload(parsed.value.grid);
    var created = createDurableGame(nk, player, grid);
    var matchId = findOrCreateMatch(nk, created.gameId);

    logger.info("created durable game %s for player %s", created.gameId, player.id);

    return rpcOk({
      ok: true,
      gameId: created.gameId,
      matchId: matchId,
      playerSeat: created.playerSeat,
      snapshot: created.snapshot
    });
  } catch (error) {
    logger.error("create_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to create game.");
  }
}

function rpcListGames(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    var parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    if (ctx.userId) {
      upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    }

    var limit = limitFromPayload(parsed.value.limit);
    var rows = listJoinableGames(nk, limit);
    var games: RuntimeSqlRow[] = [];

    for (var index = 0; index < rows.length; index += 1) {
      var row = rows[index];
      var gameId = String(row.id);
      var matchId = findOrCreateMatch(nk, gameId);
      games.push({
        gameId: gameId,
        matchId: matchId,
        status: String(row.status),
        grid: {
          dotRows: toNumber(row.grid_height),
          dotColumns: toNumber(row.grid_width)
        },
        playerSeats: getSeatsForGame(nk, gameId),
        createdAt: toIsoString(row.created_at),
        updatedAt: toIsoString(row.updated_at),
        startedAt: optionalIsoString(row.started_at)
      });
    }

    return rpcOk({ ok: true, games: games });
  } catch (error) {
    logger.error("list_games failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to list games.");
  }
}

function rpcJoinGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    var parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    var gameId = stringField(parsed.value, "gameId");
    if (!gameId) {
      return rpcLobbyError("invalid_request", "gameId is required.");
    }

    var player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    if (!requestPlayerMatches(parsed.value, player.id)) {
      return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
    }

    var joined = joinDurableGame(nk, gameId, player);
    if (!joined.ok) {
      return rpcLobbyError(joined.code, joined.message, gameId);
    }

    var matchId = findOrCreateMatch(nk, gameId);
    logger.info("player %s joined durable game %s", player.id, gameId);

    return rpcOk({
      ok: true,
      gameId: gameId,
      matchId: matchId,
      playerSeat: joined.playerSeat,
      snapshot: joined.snapshot
    });
  } catch (error) {
    logger.error("join_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to join game.");
  }
}

function rpcRejoinGame(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  try {
    var parsed = parseJsonObject(payload);
    if (!parsed.ok) {
      return rpcLobbyError("invalid_request", parsed.message);
    }

    var gameId = stringField(parsed.value, "gameId");
    if (!gameId) {
      return rpcLobbyError("invalid_request", "gameId is required.");
    }

    var previousMatchId = stringField(parsed.value, "lastKnownMatchId");
    var player = upsertRuntimePlayer(ctx, nk, parsed.value.displayName);
    if (!requestPlayerMatches(parsed.value, player.id)) {
      return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
    }

    var rejoined = rejoinDurableGame(nk, gameId, player);
    if (!rejoined.ok) {
      return rpcLobbyError(rejoined.code, rejoined.message, gameId);
    }

    var matchId = findOrCreateMatch(nk, gameId);
    logger.info("player %s rejoined durable game %s", player.id, gameId);

    return rpcOk({
      ok: true,
      gameId: gameId,
      matchId: matchId,
      previousMatchId: previousMatchId,
      matchReplaced: previousMatchId ? previousMatchId !== matchId : false,
      playerSeat: rejoined.playerSeat,
      snapshot: rejoined.snapshot
    });
  } catch (error) {
    logger.error("rejoin_game failed: %s", errorToMessage(error));
    return rpcLobbyError("internal_error", "Unable to rejoin game.");
  }
}

function findOrCreateMatch(nk: Nakama, gameId: string): string {
  var storedMatchId = getStoredMatchId(nk, gameId);
  if (storedMatchId) {
    return storedMatchId;
  }

  var label = matchLabel(gameId);
  var matches = nk.matchList(100, true, undefined, undefined, undefined, undefined);
  for (var index = 0; index < matches.length; index += 1) {
    if (matches[index].label === label) {
      storeMatchId(nk, gameId, matches[index].matchId);
      return matches[index].matchId;
    }
  }

  var matchId = nk.matchCreate(MATCH_MODULE_NAME, { gameId: gameId });
  storeMatchId(nk, gameId, matchId);
  return matchId;
}

function matchLabel(gameId: string): string {
  return stringifyJson({ gameId: gameId });
}

function getStoredMatchId(nk: Nakama, gameId: string): string | null {
  var row = sqlOne(nk, "SELECT current_match_id FROM games WHERE id = $1::uuid", [gameId]);
  return row && row.current_match_id ? String(row.current_match_id) : null;
}

function storeMatchId(nk: Nakama, gameId: string, matchId: string): void {
  nk.sqlExec("UPDATE games SET current_match_id = $2, updated_at = now() WHERE id = $1::uuid", [gameId, matchId]);
}

function gridFromPayload(value: unknown): RuntimeGridDimensions {
  var grid = value && typeof value === "object" ? value as RuntimeSqlRow : {};
  var dotRows = toNumber(grid.dotRows);
  var dotColumns = toNumber(grid.dotColumns);

  if (!isValidGridSize(dotRows) || !isValidGridSize(dotColumns)) {
    return { dotRows: DEFAULT_DOT_ROWS, dotColumns: DEFAULT_DOT_COLUMNS };
  }

  return { dotRows: dotRows, dotColumns: dotColumns };
}

function isValidGridSize(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= 2;
}

function limitFromPayload(value: unknown): number {
  var requestedLimit = toNumber(value);
  if (!isFinite(requestedLimit) || requestedLimit < 1) {
    return 25;
  }

  return Math.min(50, Math.floor(requestedLimit));
}

function stringField(value: RuntimeSqlRow, field: string): string | null {
  var fieldValue = value[field];
  return typeof fieldValue === "string" && fieldValue.trim().length > 0 ? fieldValue.trim() : null;
}

function requestPlayerMatches(value: RuntimeSqlRow, durablePlayerId: string): boolean {
  var requestedPlayerId = stringField(value, "playerId");
  return !requestedPlayerId || requestedPlayerId === durablePlayerId;
}
