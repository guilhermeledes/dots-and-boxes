function sqlOne(nk: Nakama, sql: string, args?: unknown[]): RuntimeSqlRow | null {
  var rows = nk.sqlQuery(sql, args ?? []);
  return rows.length > 0 ? rows[0] : null;
}

function upsertRuntimePlayer(
  ctx: RuntimeContext,
  nk: Nakama,
  requestedDisplayName?: unknown
): RuntimePlayerRecord {
  if (!ctx.userId) {
    throw makeNakamaError("Authenticated Nakama user is required.", nkruntime.Codes.UNAUTHENTICATED);
  }

  var displayName = normalizeDisplayName(requestedDisplayName, ctx);
  var row = sqlOne(
    nk,
    "INSERT INTO players (nakama_user_id, display_name, last_seen_at) " +
      "VALUES ($1::uuid, $2, now()) " +
      "ON CONFLICT (nakama_user_id) DO UPDATE " +
      "SET display_name = EXCLUDED.display_name, last_seen_at = now() " +
      "RETURNING id, display_name, nakama_user_id, created_at, last_seen_at",
    [ctx.userId, displayName]
  );

  if (!row) {
    throw makeNakamaError("Unable to upsert player.", nkruntime.Codes.INTERNAL);
  }

  return playerRecordFromRow(row);
}

function getRuntimePlayerByNakamaUserId(nk: Nakama, nakamaUserId: string): RuntimePlayerRecord | null {
  var row = sqlOne(
    nk,
    "SELECT id, display_name, nakama_user_id, created_at, last_seen_at " +
      "FROM players WHERE nakama_user_id = $1::uuid",
    [nakamaUserId]
  );

  return row ? playerRecordFromRow(row) : null;
}

function touchRuntimePlayer(nk: Nakama, playerId: string): void {
  nk.sqlExec("UPDATE players SET last_seen_at = now() WHERE id = $1::uuid", [playerId]);
}

function updateSeatConnection(nk: Nakama, gameId: string, playerId: string, connected: boolean): void {
  nk.sqlExec(
    "UPDATE game_players " +
      "SET connected = $3, last_seen_at = now() " +
      "WHERE game_id = $1::uuid AND player_id = $2::uuid",
    [gameId, playerId, connected]
  );
  touchRuntimePlayer(nk, playerId);
}

function createDurableGame(
  nk: Nakama,
  player: RuntimePlayerRecord,
  grid: RuntimeGridDimensions
): { gameId: string; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } {
  var gameRow = sqlOne(
    nk,
    "INSERT INTO games (status, grid_width, grid_height) " +
      "VALUES ('waiting', $1, $2) " +
      "RETURNING id, created_at, updated_at",
    [grid.dotColumns, grid.dotRows]
  );

  if (!gameRow) {
    throw makeNakamaError("Unable to create game.", nkruntime.Codes.INTERNAL);
  }

  var gameId = String(gameRow.id);
  var seatRow = sqlOne(
    nk,
    "INSERT INTO game_players (game_id, player_id, seat_index, connected) " +
      "VALUES ($1::uuid, $2::uuid, 0, true) " +
      "RETURNING player_id, seat_index, connected, joined_at, last_seen_at",
    [gameId, player.id]
  );

  if (!seatRow) {
    throw makeNakamaError("Unable to seat creator.", nkruntime.Codes.INTERNAL);
  }

  var playerSeat = playerSeatFromRow(seatRow, player.displayName);
  var snapshot = createRuntimeInitialSnapshot(
    gameId,
    grid,
    [playerSeat],
    "waiting",
    toIsoString(gameRow.created_at)
  );

  persistSnapshot(nk, snapshot);
  return { gameId: gameId, playerSeat: playerSeat, snapshot: snapshot };
}

function listJoinableGames(nk: Nakama, limit: number): RuntimeSqlRow[] {
  return nk.sqlQuery(
    "SELECT g.id, g.status, g.grid_width, g.grid_height, g.created_at, g.updated_at, g.started_at, " +
      "COUNT(gp.player_id)::int AS player_count " +
      "FROM games g " +
      "LEFT JOIN game_players gp ON gp.game_id = g.id " +
      "WHERE g.status = 'waiting' " +
      "GROUP BY g.id " +
      "HAVING COUNT(gp.player_id) < $1 " +
      "ORDER BY g.updated_at DESC " +
      "LIMIT $2",
    [MAX_V1_PLAYERS, limit]
  );
}

function joinDurableGame(
  nk: Nakama,
  gameId: string,
  player: RuntimePlayerRecord
): { ok: true; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } | { ok: false; code: string; message: string } {
  var gameRow = sqlOne(
    nk,
    "SELECT id, status FROM games WHERE id = $1::uuid",
    [gameId]
  );

  if (!gameRow) {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }

  var status = String(gameRow.status) as RuntimeGameStatus;
  var existingSeat = getSeatForPlayer(nk, gameId, player.id);

  if (existingSeat) {
    updateSeatConnection(nk, gameId, player.id, true);
    existingSeat.connectionStatus = "connected";
    existingSeat.lastSeenAt = new Date().toISOString();
    return {
      ok: true,
      playerSeat: existingSeat,
      snapshot: requireLatestSnapshot(nk, gameId)
    };
  }

  if (status === "completed") {
    return { ok: false, code: "game_not_joinable", message: "Completed games do not accept new seats." };
  }

  if (status !== "waiting") {
    return { ok: false, code: "game_not_joinable", message: "Game is not waiting for new players." };
  }

  var joinRow = sqlOne(
    nk,
    "WITH locked_game AS ( " +
      "SELECT id FROM games WHERE id = $1::uuid AND status = 'waiting' FOR UPDATE " +
      "), seat_count AS ( " +
      "SELECT COUNT(*)::int AS count FROM game_players WHERE game_id = $1::uuid " +
      "), inserted_seat AS ( " +
      "INSERT INTO game_players (game_id, player_id, seat_index, connected) " +
      "SELECT $1::uuid, $2::uuid, seat_count.count, true FROM locked_game, seat_count " +
      "WHERE seat_count.count < $3 " +
      "ON CONFLICT (game_id, player_id) DO UPDATE SET connected = true, last_seen_at = now() " +
      "RETURNING player_id, seat_index, connected, joined_at, last_seen_at " +
      "), first_seat AS ( " +
      "SELECT player_id FROM game_players WHERE game_id = $1::uuid ORDER BY seat_index ASC LIMIT 1 " +
      "), updated_game AS ( " +
      "UPDATE games SET " +
      "status = CASE WHEN (SELECT count + 1 FROM seat_count) >= $3 THEN 'active' ELSE status END, " +
      "current_turn_player_id = CASE " +
      "WHEN (SELECT count + 1 FROM seat_count) >= $3 AND current_turn_player_id IS NULL " +
      "THEN (SELECT player_id FROM first_seat) ELSE current_turn_player_id END, " +
      "started_at = CASE " +
      "WHEN (SELECT count + 1 FROM seat_count) >= $3 AND started_at IS NULL " +
      "THEN now() ELSE started_at END, " +
      "updated_at = now() " +
      "WHERE id = $1::uuid AND EXISTS (SELECT 1 FROM inserted_seat) " +
      "RETURNING id " +
      ") SELECT * FROM inserted_seat",
    [gameId, player.id, MAX_V1_PLAYERS]
  );

  if (!joinRow) {
    return { ok: false, code: "game_full", message: "Game is full." };
  }

  var playerSeat = playerSeatFromRow(joinRow, player.displayName);
  var snapshot = rebuildAndPersistSnapshotFromDatabase(nk, gameId);
  return { ok: true, playerSeat: playerSeat, snapshot: snapshot };
}

function rejoinDurableGame(
  nk: Nakama,
  gameId: string,
  player: RuntimePlayerRecord
): { ok: true; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } | { ok: false; code: string; message: string } {
  var seat = getSeatForPlayer(nk, gameId, player.id);
  if (!seat) {
    var gameExists = sqlOne(nk, "SELECT id FROM games WHERE id = $1::uuid", [gameId]);
    if (!gameExists) {
      return { ok: false, code: "game_not_found", message: "Game was not found." };
    }

    return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
  }

  updateSeatConnection(nk, gameId, player.id, true);
  seat.connectionStatus = "connected";
  seat.lastSeenAt = new Date().toISOString();
  return { ok: true, playerSeat: seat, snapshot: requireLatestSnapshot(nk, gameId) };
}

function getSeatForPlayer(nk: Nakama, gameId: string, playerId: string): RuntimePlayerSeat | null {
  var row = sqlOne(
    nk,
    "SELECT gp.player_id, gp.seat_index, gp.connected, gp.joined_at, gp.last_seen_at, p.display_name " +
      "FROM game_players gp " +
      "JOIN players p ON p.id = gp.player_id " +
      "WHERE gp.game_id = $1::uuid AND gp.player_id = $2::uuid",
    [gameId, playerId]
  );

  return row ? playerSeatFromJoinedRow(row) : null;
}

function getSeatsForGame(nk: Nakama, gameId: string): RuntimePlayerSeat[] {
  var rows = nk.sqlQuery(
    "SELECT gp.player_id, gp.seat_index, gp.connected, gp.joined_at, gp.last_seen_at, p.display_name, gp.score " +
      "FROM game_players gp " +
      "JOIN players p ON p.id = gp.player_id " +
      "WHERE gp.game_id = $1::uuid " +
      "ORDER BY gp.seat_index ASC",
    [gameId]
  );
  var seats: RuntimePlayerSeat[] = [];

  for (var index = 0; index < rows.length; index += 1) {
    seats.push(playerSeatFromJoinedRow(rows[index]));
  }

  return seats;
}

function requireLatestSnapshot(nk: Nakama, gameId: string): RuntimeGameSnapshot {
  var snapshot = loadLatestSnapshot(nk, gameId);
  if (!snapshot) {
    throw makeNakamaError("Game snapshot was not found.", nkruntime.Codes.NOT_FOUND);
  }

  return snapshot;
}

function loadLatestSnapshot(nk: Nakama, gameId: string): RuntimeGameSnapshot | null {
  var row = sqlOne(
    nk,
    "SELECT g.id, g.status, g.grid_width, g.grid_height, g.current_turn_player_id, g.move_count, " +
      "g.created_at, g.updated_at, g.started_at, g.completed_at, gs.state_json, gs.version " +
      "FROM games g " +
      "JOIN game_snapshots gs ON gs.game_id = g.id " +
      "WHERE g.id = $1::uuid",
    [gameId]
  );

  if (!row) {
    return null;
  }

  var snapshot = snapshotFromJson(row.state_json);
  snapshot.gameId = String(row.id);
  snapshot.status = String(row.status) as RuntimeGameStatus;
  snapshot.grid = {
    dotRows: toNumber(row.grid_height),
    dotColumns: toNumber(row.grid_width)
  };
  snapshot.currentTurnPlayerId = row.current_turn_player_id ? String(row.current_turn_player_id) : undefined;
  snapshot.moveCount = toNumber(row.move_count);
  snapshot.version = toNumber(row.version);
  snapshot.createdAt = toIsoString(row.created_at);
  snapshot.updatedAt = toIsoString(row.updated_at);
  snapshot.startedAt = optionalIsoString(row.started_at);
  snapshot.completedAt = optionalIsoString(row.completed_at);
  snapshot.playerSeats = getSeatsForGame(nk, gameId);
  snapshot.scores = loadScores(nk, gameId, snapshot.scores);

  return snapshot;
}

function rebuildAndPersistSnapshotFromDatabase(nk: Nakama, gameId: string): RuntimeGameSnapshot {
  var gameRow = sqlOne(
    nk,
    "SELECT id, status, grid_width, grid_height, current_turn_player_id, move_count, " +
      "created_at, updated_at, started_at, completed_at FROM games WHERE id = $1::uuid",
    [gameId]
  );

  if (!gameRow) {
    throw makeNakamaError("Game was not found.", nkruntime.Codes.NOT_FOUND);
  }

  var existingSnapshot = requireLatestSnapshot(nk, gameId);
  var seats = getSeatsForGame(nk, gameId);
  var snapshot: RuntimeGameSnapshot = {
    gameId: gameId,
    grid: {
      dotRows: toNumber(gameRow.grid_height),
      dotColumns: toNumber(gameRow.grid_width)
    },
    status: String(gameRow.status) as RuntimeGameStatus,
    playerSeats: seats,
    currentTurnPlayerId: gameRow.current_turn_player_id ? String(gameRow.current_turn_player_id) : undefined,
    drawnEdges: copyEdges(existingSnapshot.drawnEdges),
    claimedBoxes: copyClaimedBoxes(existingSnapshot.claimedBoxes),
    scores: loadScores(nk, gameId, existingSnapshot.scores),
    moveCount: toNumber(gameRow.move_count),
    version: existingSnapshot.version + 1,
    createdAt: toIsoString(gameRow.created_at),
    updatedAt: toIsoString(gameRow.updated_at),
    startedAt: optionalIsoString(gameRow.started_at),
    completedAt: optionalIsoString(gameRow.completed_at)
  };

  persistSnapshot(nk, snapshot);
  return snapshot;
}

function persistSnapshot(nk: Nakama, snapshot: RuntimeGameSnapshot): void {
  nk.sqlExec(
    "INSERT INTO game_snapshots (game_id, version, state_json, updated_at) " +
      "VALUES ($1::uuid, $2, $3::jsonb, now()) " +
      "ON CONFLICT (game_id) DO UPDATE " +
      "SET version = EXCLUDED.version, state_json = EXCLUDED.state_json, updated_at = now()",
    [snapshot.gameId, snapshot.version, stringifyJson(snapshot)]
  );
}

function persistAcceptedMove(
  nk: Nakama,
  accepted: RuntimeMoveAcceptedResult
): void {
  var snapshot = accepted.snapshot;
  var scorePlayerIds = Object.keys(snapshot.scores);
  var args: unknown[] = [
    accepted.move.gameId,
    accepted.move.sequence,
    accepted.move.playerId,
    accepted.move.edge.orientation,
    accepted.move.edge.row,
    accepted.move.edge.column,
    accepted.completedBoxes.length,
    snapshot.status,
    snapshot.currentTurnPlayerId ?? null,
    accepted.gameResult && !accepted.gameResult.draw ? accepted.gameResult.winnerPlayerId ?? null : null,
    accepted.gameResult ? accepted.gameResult.draw : false,
    snapshot.moveCount,
    snapshot.completedAt ?? null,
    snapshot.version,
    stringifyJson(snapshot),
    accepted.gameResult ? stringifyJson(accepted.gameResult.finalScores) : stringifyJson(snapshot.scores),
    accepted.gameResult ? accepted.gameResult.completedAt : null
  ];
  var scoreValues: string[] = [];

  for (var index = 0; index < scorePlayerIds.length; index += 1) {
    args.push(scorePlayerIds[index], snapshot.scores[scorePlayerIds[index]]);
    var playerPlaceholder = "$" + (args.length - 1) + "::uuid";
    var scorePlaceholder = "$" + args.length + "::integer";
    scoreValues.push("(" + playerPlaceholder + ", " + scorePlaceholder + ")");
  }

  var scoreInputSql = scoreValues.length > 0
    ? "score_input(player_id, score) AS (VALUES " + scoreValues.join(", ") + "), " +
      "updated_scores AS ( " +
      "UPDATE game_players gp SET score = score_input.score, last_seen_at = now() " +
      "FROM score_input WHERE gp.game_id = $1::uuid AND gp.player_id = score_input.player_id RETURNING gp.player_id " +
      "), "
    : "updated_scores AS (SELECT NULL::uuid AS player_id WHERE false), ";

  var sql =
    "WITH inserted_move AS ( " +
    "INSERT INTO moves (game_id, sequence, player_id, orientation, edge_row, edge_column, completed_box_count) " +
    "VALUES ($1::uuid, $2, $3::uuid, $4, $5, $6, $7) RETURNING game_id " +
    "), " +
    scoreInputSql +
    "updated_game AS ( " +
    "UPDATE games SET status = $8, current_turn_player_id = $9::uuid, winner_player_id = $10::uuid, " +
    "draw = $11, move_count = $12, completed_at = $13::timestamptz, updated_at = now() " +
    "WHERE id = $1::uuid RETURNING id, created_at, started_at " +
    "), upsert_snapshot AS ( " +
    "INSERT INTO game_snapshots (game_id, version, state_json, updated_at) " +
    "VALUES ($1::uuid, $14, $15::jsonb, now()) " +
    "ON CONFLICT (game_id) DO UPDATE SET version = EXCLUDED.version, state_json = EXCLUDED.state_json, updated_at = now() " +
    "RETURNING game_id " +
    "), upsert_outcome AS ( " +
    "INSERT INTO match_outcomes (game_id, winner_player_id, draw, final_scores_json, move_count, duration_seconds, completed_at) " +
    "SELECT $1::uuid, $10::uuid, $11, $16::jsonb, $12, " +
    "GREATEST(0, EXTRACT(EPOCH FROM ($17::timestamptz - COALESCE(updated_game.started_at, updated_game.created_at)))::integer), " +
    "$17::timestamptz FROM updated_game WHERE $8 = 'completed' " +
    "ON CONFLICT (game_id) DO UPDATE SET winner_player_id = EXCLUDED.winner_player_id, draw = EXCLUDED.draw, " +
    "final_scores_json = EXCLUDED.final_scores_json, move_count = EXCLUDED.move_count, " +
    "duration_seconds = EXCLUDED.duration_seconds, completed_at = EXCLUDED.completed_at " +
    "RETURNING game_id " +
    ") SELECT 1 FROM inserted_move, updated_game, upsert_snapshot";

  nk.sqlQuery(sql, args);
}

function loadScores(
  nk: Nakama,
  gameId: string,
  fallbackScores: RuntimeScoreByPlayerId
): RuntimeScoreByPlayerId {
  var rows = nk.sqlQuery("SELECT player_id, score FROM game_players WHERE game_id = $1::uuid", [gameId]);
  var scores = copyScores(fallbackScores);

  for (var index = 0; index < rows.length; index += 1) {
    scores[String(rows[index].player_id)] = toNumber(rows[index].score);
  }

  return scores;
}

function playerRecordFromRow(row: RuntimeSqlRow): RuntimePlayerRecord {
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    nakamaUserId: String(row.nakama_user_id),
    createdAt: toIsoString(row.created_at),
    lastSeenAt: toIsoString(row.last_seen_at)
  };
}

function playerSeatFromRow(row: RuntimeSqlRow, displayName: string): RuntimePlayerSeat {
  return {
    playerId: String(row.player_id),
    seatIndex: toNumber(row.seat_index),
    displayName: displayName,
    connectionStatus: toBoolean(row.connected) ? "connected" : "disconnected",
    joinedAt: toIsoString(row.joined_at),
    lastSeenAt: optionalIsoString(row.last_seen_at)
  };
}

function playerSeatFromJoinedRow(row: RuntimeSqlRow): RuntimePlayerSeat {
  return playerSeatFromRow(row, String(row.display_name));
}

function snapshotFromJson(value: unknown): RuntimeGameSnapshot {
  if (typeof value === "string") {
    return JSON.parse(value) as RuntimeGameSnapshot;
  }

  if (isArray(value)) {
    var bytes = value as number[];
    var text = "";
    for (var index = 0; index < bytes.length; index += 1) {
      text += String.fromCharCode(bytes[index]);
    }
    return JSON.parse(text) as RuntimeGameSnapshot;
  }

  return JSON.parse(JSON.stringify(value)) as RuntimeGameSnapshot;
}

function normalizeDisplayName(value: unknown, ctx: RuntimeContext): string {
  var candidate = typeof value === "string" ? value : ctx.username;
  if (!candidate || candidate.trim().length === 0) {
    candidate = "Player " + String(ctx.userId).slice(0, 8);
  }

  return candidate.trim();
}
