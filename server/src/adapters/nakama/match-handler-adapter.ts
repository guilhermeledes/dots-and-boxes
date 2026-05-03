import type { MatchGameplayService } from "../../application/match-gameplay-service";
import { matchLabel } from "../../infrastructure/nakama-match-registry";
import { REALTIME_OPCODES } from "shared";
import type { GameSnapshot, MoveIntent } from "shared";
import type { PersistentMatchState } from "../../runtime/match-state";
import {
  type JsonMap,
  messageDataToString,
  parseJsonObject,
  stringField,
  toNumber
} from "../../runtime/json";
import { MatchMessagePublisher } from "./match-message-publisher";

export type MatchGameplay = Pick<
  MatchGameplayService,
  "initialize" | "authorizeJoin" | "connect" | "disconnect" | "submitMove" | "forfeit"
>;

export class MatchHandlerAdapter {
  readonly handler: nkruntime.MatchHandler<PersistentMatchState>;

  constructor(
    private readonly gameplay: MatchGameplay,
    private readonly messages: MatchMessagePublisher,
    private readonly matchLabelForGame: (gameId: string) => string = matchLabel
  ) {
    this.handler = {
      matchInit: this.matchInit,
      matchJoinAttempt: this.matchJoinAttempt,
      matchJoin: this.matchJoin,
      matchLeave: this.matchLeave,
      matchLoop: this.matchLoop,
      matchTerminate: this.matchTerminate,
      matchSignal: this.matchSignal
    };
  }

  private matchInit = (
    _ctx: RuntimeContext,
    logger: Logger,
    _nk: Nakama,
    params: nkruntime.JsonMap
  ): { state: PersistentMatchState; tickRate: number; label: string } => {
    const gameId = typeof params.gameId === "string" ? params.gameId : "";
    if (!gameId) {
      throw { message: "gameId match parameter is required.", code: nkruntime.Codes.INVALID_ARGUMENT };
    }

    const snapshot = this.gameplay.initialize(gameId);
    logger.info("initialized match for durable game %s at snapshot version %s", gameId, snapshot.version);

    return {
      state: {
        gameId,
        snapshot
      },
      tickRate: 1,
      label: this.matchLabelForGame(gameId)
    };
  };

  private matchJoinAttempt = (
    _ctx: RuntimeContext,
    _logger: Logger,
    _nk: Nakama,
    _dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    presence: nkruntime.Presence,
    _metadata: nkruntime.JsonMap
  ): { state: PersistentMatchState; accept: boolean; rejectMessage?: string } => {
    const authorized = this.gameplay.authorizeJoin(state.gameId, presence.userId);
    return authorized.ok
      ? { state, accept: true }
      : { state, accept: false, rejectMessage: authorized.message };
  };

  private matchJoin = (
    _ctx: RuntimeContext,
    logger: Logger,
    _nk: Nakama,
    dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    presences: nkruntime.Presence[]
  ): { state: PersistentMatchState } => {
    let latestSnapshot = this.gameplay.initialize(state.gameId);
    for (let index = 0; index < presences.length; index += 1) {
      const connected = this.gameplay.connect(state.gameId, presences[index].userId);
      if (!connected.ok) {
        continue;
      }

      latestSnapshot = connected.snapshot;
      this.messages.publishSnapshot(dispatcher, latestSnapshot, "joined");
      this.messages.publishPresence(dispatcher, state.gameId, connected.player.id, "connected");
      logger.info("player %s connected to durable game %s", connected.player.id, state.gameId);
    }

    state.snapshot = latestSnapshot;
    return { state };
  };

  private matchLeave = (
    _ctx: RuntimeContext,
    logger: Logger,
    _nk: Nakama,
    dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    presences: nkruntime.Presence[]
  ): { state: PersistentMatchState } => {
    for (let index = 0; index < presences.length; index += 1) {
      const disconnected = this.gameplay.disconnect(state.gameId, presences[index].userId);
      if (!disconnected.ok) {
        continue;
      }

      this.messages.publishPresence(dispatcher, state.gameId, disconnected.player.id, "disconnected");
      logger.info("player %s disconnected from durable game %s", disconnected.player.id, state.gameId);
    }

    state.snapshot = this.gameplay.initialize(state.gameId);
    return { state };
  };

  private matchLoop = (
    _ctx: RuntimeContext,
    logger: Logger,
    _nk: Nakama,
    dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    matchMessages: nkruntime.MatchMessage[]
  ): { state: PersistentMatchState } => {
    for (let index = 0; index < matchMessages.length; index += 1) {
      const message = matchMessages[index];
      if (message.opCode !== REALTIME_OPCODES.SUBMIT_MOVE) {
        if (message.opCode === REALTIME_OPCODES.FORFEIT_GAME) {
          state = this.handleForfeitGameMessage(logger, dispatcher, state, message);
        }
        continue;
      }

      state = this.handleSubmitMoveMessage(logger, dispatcher, state, message);
    }

    return { state };
  };

  private matchTerminate = (
    _ctx: RuntimeContext,
    logger: Logger,
    _nk: Nakama,
    _dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    graceSeconds: number
  ): { state: PersistentMatchState } => {
    logger.info("terminating match for durable game %s with grace %s", state.gameId, graceSeconds);
    return { state };
  };

  private matchSignal = (
    _ctx: RuntimeContext,
    _logger: Logger,
    _nk: Nakama,
    _dispatcher: nkruntime.MatchDispatcher,
    _tick: number,
    state: PersistentMatchState,
    data: string
  ): { state: PersistentMatchState; data?: string } => ({ state, data });

  private handleSubmitMoveMessage(
    logger: Logger,
    dispatcher: nkruntime.MatchDispatcher,
    state: PersistentMatchState,
    message: nkruntime.MatchMessage
  ): PersistentMatchState {
    const parsed = parseSubmitMoveMessage(message);
    if (!parsed.ok) {
      this.messages.rejectMove(dispatcher, state.gameId, "", "invalid_message", parsed.reason, state.snapshot.version, [message.sender]);
      return state;
    }

    const intent = parsed.intent;
    if (intent.gameId !== state.gameId) {
      this.messages.rejectMove(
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

    const result = this.gameplay.submitMove(state.gameId, message.sender.userId, intent);

    if (!result.ok) {
      this.messages.rejectMove(
        dispatcher,
        state.gameId,
        intent.playerId,
        result.code,
        result.reason,
        result.currentVersion || state.snapshot.version,
        [message.sender]
      );
      logger.info("rejected move for durable game %s: %s", state.gameId, result.code);
      if (result.snapshot) {
        state.snapshot = result.snapshot;
      }
      return state;
    }

    state.snapshot = result.snapshot;
    this.messages.publishSnapshot(
      dispatcher,
      result.snapshot,
      result.snapshot.status === "completed" ? "completed" : "move_accepted"
    );

    if (result.gameResult) {
      this.messages.publishCompleted(dispatcher, state.gameId, result.snapshot, result.gameResult);
      logger.info("completed durable game %s", state.gameId);
    } else {
      logger.info("accepted move %s for durable game %s", result.move.sequence, state.gameId);
    }

    return state;
  }

  private handleForfeitGameMessage(
    logger: Logger,
    dispatcher: nkruntime.MatchDispatcher,
    state: PersistentMatchState,
    message: nkruntime.MatchMessage
  ): PersistentMatchState {
    const parsed = parseForfeitGameMessage(message);
    if (!parsed.ok) {
      this.messages.rejectMove(dispatcher, state.gameId, "", "invalid_message", parsed.reason, state.snapshot.version, [message.sender]);
      return state;
    }

    if (parsed.gameId !== state.gameId) {
      this.messages.rejectMove(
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

    const forfeited = this.gameplay.forfeit(state.gameId, message.sender.userId, parsed.playerId);
    if (!forfeited.ok) {
      this.messages.rejectMove(
        dispatcher,
        state.gameId,
        parsed.playerId,
        forfeited.code,
        forfeited.reason,
        forfeited.currentVersion || state.snapshot.version,
        [message.sender]
      );
      return state;
    }

    state.snapshot = forfeited.snapshot;
    this.messages.publishSnapshot(dispatcher, forfeited.snapshot, "completed");
    this.messages.publishCompleted(dispatcher, state.gameId, forfeited.snapshot, forfeited.result);
    logger.info("player %s forfeited durable game %s", parsed.playerId, state.gameId);

    return state;
  }
}

function parseSubmitMoveMessage(
  message: nkruntime.MatchMessage
): { ok: true; intent: MoveIntent } | { ok: false; reason: string } {
  const parsed = parseJsonObject(messageDataToString(message.data));
  if (!parsed.ok) {
    return { ok: false, reason: parsed.message };
  }

  const moveValue = parsed.value.move && typeof parsed.value.move === "object"
    ? parsed.value.move as JsonMap
    : parsed.value;
  const gameId = stringField(moveValue, "gameId");
  const playerId = stringField(moveValue, "playerId");
  const edgeValue = moveValue.edge && typeof moveValue.edge === "object" ? moveValue.edge as JsonMap : null;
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

export function initialMatchState(gameId: string, snapshot: GameSnapshot): PersistentMatchState {
  return { gameId, snapshot };
}
