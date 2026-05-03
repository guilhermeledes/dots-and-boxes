import {
  getRuntimePlayerByNakamaUserId,
  getSeatForPlayer,
  forfeitDurableGame,
  persistAcceptedMove,
  requireLatestSnapshot,
  updateSeatConnection
} from "./persistence";
import { matchLabel, stringField } from "./lobby-rpcs";
import { publishLobbyEvent } from "./lobby-stream";
import { applyRuntimeMove } from "./runtime-rules";
import {
  OPCODE_GAME_COMPLETED,
  OPCODE_GAME_SNAPSHOT,
  OPCODE_FORFEIT_GAME,
  OPCODE_MOVE_REJECTED,
  OPCODE_PLAYER_PRESENCE,
  OPCODE_SUBMIT_MOVE
} from "./runtime-types";
import type {
  PersistentMatchState,
  RuntimeConnectionStatus,
  RuntimeMoveIntent,
  RuntimeMoveRejectedCode,
  RuntimeJsonMap
} from "./runtime-types";
import {
  errorToMessage,
  messageDataToString,
  parseJsonObject,
  sendServerMessage,
  toNumber
} from "./runtime-json";

export const persistentMatchHandler: nkruntime.MatchHandler<PersistentMatchState> = {
  matchInit,
  matchJoinAttempt,
  matchJoin,
  matchLeave,
  matchLoop,
  matchTerminate,
  matchSignal
};

function matchInit(
  _ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  params: nkruntime.JsonMap
): { state: PersistentMatchState; tickRate: number; label: string } {
  const gameId = typeof params.gameId === "string" ? params.gameId : "";
  if (!gameId) {
    throw { message: "gameId match parameter is required.", code: nkruntime.Codes.INVALID_ARGUMENT };
  }

  const snapshot = requireLatestSnapshot(nk, gameId);
  logger.info("initialized match for durable game %s at snapshot version %s", gameId, snapshot.version);

  return {
    state: {
      gameId,
      snapshot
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
  const player = getRuntimePlayerByNakamaUserId(nk, presence.userId);
  if (!player) {
    return { state, accept: false, rejectMessage: "Player is not registered." };
  }

  const snapshot = requireLatestSnapshot(nk, state.gameId);
  if (snapshot.status === "completed" || snapshot.status === "canceled") {
    return { state, accept: false, rejectMessage: "Game is already finished." };
  }

  const seat = getSeatForPlayer(nk, state.gameId, player.id);
  if (!seat) {
    return { state, accept: false, rejectMessage: "Player is not seated in this game." };
  }

  return { state, accept: true };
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
  let latestSnapshot = requireLatestSnapshot(nk, state.gameId);
  for (let index = 0; index < presences.length; index += 1) {
    const player = getRuntimePlayerByNakamaUserId(nk, presences[index].userId);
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
      null
    );
    broadcastPresence(dispatcher, state.gameId, player.id, "connected");
    logger.info("player %s connected to durable game %s", player.id, state.gameId);
  }

  state.snapshot = latestSnapshot;
  return { state };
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
  for (let index = 0; index < presences.length; index += 1) {
    const player = getRuntimePlayerByNakamaUserId(nk, presences[index].userId);
    if (!player) {
      continue;
    }

    updateSeatConnection(nk, state.gameId, player.id, false);
    broadcastPresence(dispatcher, state.gameId, player.id, "disconnected");
    logger.info("player %s disconnected from durable game %s", player.id, state.gameId);
  }

  state.snapshot = requireLatestSnapshot(nk, state.gameId);
  return { state };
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
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (message.opCode !== OPCODE_SUBMIT_MOVE) {
      if (message.opCode === OPCODE_FORFEIT_GAME) {
        state = handleForfeitGameMessage(logger, nk, dispatcher, state, message);
      }
      continue;
    }

    state = handleSubmitMoveMessage(logger, nk, dispatcher, state, message);
  }

  return { state };
}

function handleForfeitGameMessage(
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  state: PersistentMatchState,
  message: nkruntime.MatchMessage
): PersistentMatchState {
  const parsed = parseForfeitGameMessage(message);
  if (!parsed.ok) {
    rejectMove(dispatcher, state.gameId, "", "invalid_message", parsed.reason, state.snapshot.version, [message.sender]);
    return state;
  }

  if (parsed.gameId !== state.gameId) {
    rejectMove(
      dispatcher,
      state.gameId,
      parsed.playerId,
      "invalid_message",
      "Forfeit gameId does not match this match.",
      state.snapshot.version,
      [message.sender]
    );
    return state;
  }

  const senderPlayer = getRuntimePlayerByNakamaUserId(nk, message.sender.userId);
  if (!senderPlayer || senderPlayer.id !== parsed.playerId) {
    rejectMove(
      dispatcher,
      state.gameId,
      parsed.playerId,
      "player_not_seated",
      "Forfeit sender does not match a seated player.",
      state.snapshot.version,
      [message.sender]
    );
    return state;
  }

  const forfeited = forfeitDurableGame(nk, state.gameId, parsed.playerId);
  if (!forfeited.ok) {
    rejectMove(
      dispatcher,
      state.gameId,
      parsed.playerId,
      forfeitErrorToRejectedCode(forfeited.code),
      forfeited.message,
      state.snapshot.version,
      [message.sender]
    );
    return state;
  }

  state.snapshot = forfeited.snapshot;
  publishLobbyEvent(nk, "game_completed", state.gameId, "completed");
  sendServerMessage(
    dispatcher,
    OPCODE_GAME_SNAPSHOT,
    {
      type: "game_snapshot",
      snapshot: forfeited.snapshot,
      reason: "completed"
    },
    null
  );
  sendServerMessage(
    dispatcher,
    OPCODE_GAME_COMPLETED,
    {
      type: "game_completed",
      gameId: state.gameId,
      finalSnapshot: forfeited.snapshot,
      result: forfeited.result,
      finalScores: forfeited.result.finalScores,
      moveCount: forfeited.result.moveCount
    },
    null
  );
  logger.info("player %s forfeited durable game %s", parsed.playerId, state.gameId);

  return state;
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
  return { state };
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
  return { state, data };
}

function handleSubmitMoveMessage(
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  state: PersistentMatchState,
  message: nkruntime.MatchMessage
): PersistentMatchState {
  const parsed = parseSubmitMoveMessage(message);
  if (!parsed.ok) {
    rejectMove(dispatcher, state.gameId, "", "invalid_message", parsed.reason, state.snapshot.version, [message.sender]);
    return state;
  }

  const intent = parsed.intent;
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

  const senderPlayer = getRuntimePlayerByNakamaUserId(nk, message.sender.userId);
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

  const latestSnapshot = requireLatestSnapshot(nk, state.gameId);
  const result = applyRuntimeMove(latestSnapshot, intent, new Date().toISOString());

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
    publishLobbyEvent(nk, "game_completed", state.gameId, "completed");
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
  const parsed = parseJsonObject(messageDataToString(message.data));
  if (!parsed.ok) {
    return { ok: false, reason: parsed.message };
  }

  const moveValue = parsed.value.move && typeof parsed.value.move === "object"
    ? parsed.value.move as RuntimeJsonMap
    : parsed.value;
  const gameId = stringField(moveValue, "gameId");
  const playerId = stringField(moveValue, "playerId");
  const edgeValue = moveValue.edge && typeof moveValue.edge === "object" ? moveValue.edge as RuntimeJsonMap : null;
  const knownVersion = toNumber(moveValue.knownVersion);

  if (!gameId || !playerId || !edgeValue || !isFinite(knownVersion)) {
    return { ok: false, reason: "Move intent is missing required fields." };
  }

  const orientation = stringField(edgeValue, "orientation");
  const row = toNumber(edgeValue.row);
  const column = toNumber(edgeValue.column);

  if ((orientation !== "horizontal" && orientation !== "vertical") || !isFinite(row) || !isFinite(column)) {
    return { ok: false, reason: "Move intent edge is invalid." };
  }

  return {
    ok: true,
    intent: {
      gameId,
      playerId,
      edge: {
        orientation,
        row,
        column
      },
      knownVersion
    }
  };
}

function parseForfeitGameMessage(
  message: nkruntime.MatchMessage
): { ok: true; gameId: string; playerId: string } | { ok: false; reason: string } {
  const parsed = parseJsonObject(messageDataToString(message.data));
  if (!parsed.ok) {
    return { ok: false, reason: parsed.message };
  }

  const gameId = stringField(parsed.value, "gameId");
  const playerId = stringField(parsed.value, "playerId");
  if (!gameId || !playerId || parsed.value.type !== "forfeit_game") {
    return { ok: false, reason: "Forfeit message is missing required fields." };
  }

  return { ok: true, gameId, playerId };
}

function forfeitErrorToRejectedCode(code: string): RuntimeMoveRejectedCode {
  if (
    code === "game_not_found" ||
    code === "game_not_active" ||
    code === "game_already_finished" ||
    code === "player_not_seated" ||
    code === "invalid_game_state"
  ) {
    return code;
  }

  return "internal_error";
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
      gameId,
      playerId,
      code,
      reason,
      currentVersion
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
      gameId,
      playerId,
      connectionStatus
    },
    null
  );
}
