var persistentMatchHandler: nkruntime.MatchHandler<PersistentMatchState> = {
  matchInit: matchInit,
  matchJoinAttempt: matchJoinAttempt,
  matchJoin: matchJoin,
  matchLeave: matchLeave,
  matchLoop: matchLoop,
  matchTerminate: matchTerminate,
  matchSignal: matchSignal
};

function matchInit(
  _ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  params: nkruntime.JsonMap
): { state: PersistentMatchState; tickRate: number; label: string } {
  var gameId = typeof params.gameId === "string" ? params.gameId : "";
  if (!gameId) {
    throw makeNakamaError("gameId match parameter is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  var snapshot = requireLatestSnapshot(nk, gameId);
  logger.info("initialized match for durable game %s at snapshot version %s", gameId, snapshot.version);

  return {
    state: {
      gameId: gameId,
      snapshot: snapshot
    },
    tickRate: 1,
    label: matchLabel(gameId)
  };
}

function matchJoinAttempt(
  _ctx: RuntimeContext,
  _logger: Logger,
  nk: Nakama,
  _dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  presence: nkruntime.Presence
): { state: PersistentMatchState; accept: boolean; rejectMessage?: string } {
  var player = getRuntimePlayerByNakamaUserId(nk, presence.userId);
  if (!player) {
    return { state: state, accept: false, rejectMessage: "Player is not registered." };
  }

  var seat = getSeatForPlayer(nk, state.gameId, player.id);
  if (!seat) {
    return { state: state, accept: false, rejectMessage: "Player is not seated in this game." };
  }

  return { state: state, accept: true };
}

function matchJoin(
  _ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  presences: nkruntime.Presence[]
): { state: PersistentMatchState } {
  var latestSnapshot = requireLatestSnapshot(nk, state.gameId);
  for (var index = 0; index < presences.length; index += 1) {
    var player = getRuntimePlayerByNakamaUserId(nk, presences[index].userId);
    if (!player) {
      continue;
    }

    updateSeatConnection(nk, state.gameId, player.id, true);
    latestSnapshot = requireLatestSnapshot(nk, state.gameId);

    sendServerMessage(
      dispatcher,
      OPCODE_GAME_SNAPSHOT,
      {
        type: "game_snapshot",
        snapshot: latestSnapshot,
        reason: "joined"
      },
      [presences[index]]
    );
    broadcastPresence(dispatcher, state.gameId, player.id, "connected");
    logger.info("player %s connected to durable game %s", player.id, state.gameId);
  }

  state.snapshot = latestSnapshot;
  return { state: state };
}

function matchLeave(
  _ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  presences: nkruntime.Presence[]
): { state: PersistentMatchState } {
  for (var index = 0; index < presences.length; index += 1) {
    var player = getRuntimePlayerByNakamaUserId(nk, presences[index].userId);
    if (!player) {
      continue;
    }

    updateSeatConnection(nk, state.gameId, player.id, false);
    broadcastPresence(dispatcher, state.gameId, player.id, "disconnected");
    logger.info("player %s disconnected from durable game %s", player.id, state.gameId);
  }

  state.snapshot = requireLatestSnapshot(nk, state.gameId);
  return { state: state };
}

function matchLoop(
  _ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  messages: nkruntime.MatchMessage[]
): { state: PersistentMatchState } {
  for (var index = 0; index < messages.length; index += 1) {
    var message = messages[index];
    if (message.opCode !== OPCODE_SUBMIT_MOVE) {
      continue;
    }

    state = handleSubmitMoveMessage(logger, nk, dispatcher, state, message);
  }

  return { state: state };
}

function matchTerminate(
  _ctx: RuntimeContext,
  logger: Logger,
  _nk: Nakama,
  _dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  graceSeconds: number
): { state: PersistentMatchState } {
  logger.info("terminating match for durable game %s with grace %s", state.gameId, graceSeconds);
  return { state: state };
}

function matchSignal(
  _ctx: RuntimeContext,
  _logger: Logger,
  _nk: Nakama,
  _dispatcher: nkruntime.MatchDispatcher,
  _tick: number,
  state: PersistentMatchState,
  data: string
): { state: PersistentMatchState; data?: string } {
  return { state: state, data: data };
}

function handleSubmitMoveMessage(
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  state: PersistentMatchState,
  message: nkruntime.MatchMessage
): PersistentMatchState {
  var parsed = parseSubmitMoveMessage(message);
  if (!parsed.ok) {
    rejectMove(dispatcher, state.gameId, "", "invalid_message", parsed.reason, state.snapshot.version, [message.sender]);
    return state;
  }

  var intent = parsed.intent;
  if (intent.gameId !== state.gameId) {
    rejectMove(
      dispatcher,
      state.gameId,
      intent.playerId,
      "invalid_message",
      "Move intent gameId does not match this match.",
      state.snapshot.version,
      [message.sender]
    );
    return state;
  }

  var senderPlayer = getRuntimePlayerByNakamaUserId(nk, message.sender.userId);
  if (!senderPlayer || senderPlayer.id !== intent.playerId) {
    rejectMove(
      dispatcher,
      state.gameId,
      intent.playerId,
      "player_not_seated",
      "Move sender does not match a seated player.",
      state.snapshot.version,
      [message.sender]
    );
    return state;
  }

  var latestSnapshot = requireLatestSnapshot(nk, state.gameId);
  var result = applyRuntimeMove(latestSnapshot, intent, new Date().toISOString());

  if (result.status === "rejected") {
    rejectMove(
      dispatcher,
      state.gameId,
      intent.playerId,
      result.code,
      result.reason,
      result.snapshotVersion,
      [message.sender]
    );
    logger.info("rejected move for durable game %s: %s", state.gameId, result.code);
    state.snapshot = latestSnapshot;
    return state;
  }

  try {
    persistAcceptedMove(nk, result);
  } catch (error) {
    logger.error("failed to persist accepted move for durable game %s: %s", state.gameId, errorToMessage(error));
    rejectMove(
      dispatcher,
      state.gameId,
      intent.playerId,
      "internal_error",
      "Move could not be persisted.",
      latestSnapshot.version,
      [message.sender]
    );
    state.snapshot = latestSnapshot;
    return state;
  }

  state.snapshot = result.snapshot;
  sendServerMessage(
    dispatcher,
    OPCODE_GAME_SNAPSHOT,
    {
      type: "game_snapshot",
      snapshot: result.snapshot,
      reason: result.snapshot.status === "completed" ? "completed" : "move_accepted"
    },
    null
  );

  if (result.gameResult) {
    sendServerMessage(
      dispatcher,
      OPCODE_GAME_COMPLETED,
      {
        type: "game_completed",
        gameId: state.gameId,
        finalSnapshot: result.snapshot,
        result: result.gameResult,
        finalScores: result.gameResult.finalScores,
        moveCount: result.gameResult.moveCount
      },
      null
    );
    logger.info("completed durable game %s", state.gameId);
  } else {
    logger.info("accepted move %s for durable game %s", result.move.sequence, state.gameId);
  }

  return state;
}

function parseSubmitMoveMessage(
  message: nkruntime.MatchMessage
): { ok: true; intent: RuntimeMoveIntent } | { ok: false; reason: string } {
  var parsed = parseJsonObject(messageDataToString(message.data));
  if (!parsed.ok) {
    return { ok: false, reason: parsed.message };
  }

  var moveValue = parsed.value.move && typeof parsed.value.move === "object"
    ? parsed.value.move as RuntimeSqlRow
    : parsed.value;
  var gameId = stringField(moveValue, "gameId");
  var playerId = stringField(moveValue, "playerId");
  var edgeValue = moveValue.edge && typeof moveValue.edge === "object" ? moveValue.edge as RuntimeSqlRow : null;
  var knownVersion = toNumber(moveValue.knownVersion);

  if (!gameId || !playerId || !edgeValue || !isFinite(knownVersion)) {
    return { ok: false, reason: "Move intent is missing required fields." };
  }

  var orientation = stringField(edgeValue, "orientation");
  var row = toNumber(edgeValue.row);
  var column = toNumber(edgeValue.column);

  if ((orientation !== "horizontal" && orientation !== "vertical") || !isFinite(row) || !isFinite(column)) {
    return { ok: false, reason: "Move intent edge is invalid." };
  }

  return {
    ok: true,
    intent: {
      gameId: gameId,
      playerId: playerId,
      edge: {
        orientation: orientation,
        row: row,
        column: column
      },
      knownVersion: knownVersion
    }
  };
}

function rejectMove(
  dispatcher: nkruntime.MatchDispatcher,
  gameId: string,
  playerId: string,
  code: RuntimeMoveRejectedCode,
  reason: string,
  currentVersion: number,
  presences: nkruntime.Presence[]
): void {
  sendServerMessage(
    dispatcher,
    OPCODE_MOVE_REJECTED,
    {
      type: "move_rejected",
      gameId: gameId,
      playerId: playerId,
      code: code,
      reason: reason,
      currentVersion: currentVersion
    },
    presences
  );
}

function broadcastPresence(
  dispatcher: nkruntime.MatchDispatcher,
  gameId: string,
  playerId: string,
  connectionStatus: RuntimeConnectionStatus
): void {
  sendServerMessage(
    dispatcher,
    OPCODE_PLAYER_PRESENCE,
    {
      type: "player_presence",
      gameId: gameId,
      playerId: playerId,
      connectionStatus: connectionStatus
    },
    null
  );
}
