import {
  LOBBY_STREAM_LABEL,
  LOBBY_STREAM_MODE
} from "./runtime-types";
import type {
  RuntimeGameStatus,
  RuntimeLobbyEventReason,
  RuntimeJsonMap
} from "./runtime-types";
import {
  makeNakamaError,
  rpcOk,
  stringifyJson
} from "./runtime-json";

const LOBBY_STREAM: nkruntime.Stream = {
  mode: LOBBY_STREAM_MODE,
  label: LOBBY_STREAM_LABEL
};

export function rpcJoinLobby(ctx: RuntimeContext, logger: Logger, nk: Nakama): string {
  requireStreamContext(ctx);
  nk.streamUserJoin(ctx.userId as string, ctx.sessionId as string, LOBBY_STREAM, false, false, "");
  logger.info("user %s joined lobby stream", ctx.userId);
  return rpcOk({ ok: true });
}

export function rpcLeaveLobby(ctx: RuntimeContext, logger: Logger, nk: Nakama): string {
  requireStreamContext(ctx);
  nk.streamUserLeave(ctx.userId as string, ctx.sessionId as string, LOBBY_STREAM);
  logger.info("user %s left lobby stream", ctx.userId);
  return rpcOk({ ok: true });
}

export function publishLobbyEvent(
  nk: Nakama,
  reason: RuntimeLobbyEventReason,
  gameId: string,
  status: RuntimeGameStatus
): void {
  const event: RuntimeJsonMap = {
    type: "lobby_realtime_event",
    reason,
    gameId,
    status,
    occurredAt: new Date().toISOString()
  };

  nk.streamSend(LOBBY_STREAM, stringifyJson(event));
}

function requireStreamContext(ctx: RuntimeContext): void {
  if (!ctx.userId || !ctx.sessionId) {
    throw makeNakamaError("A connected socket session is required.", nkruntime.Codes.UNAUTHENTICATED);
  }
}
