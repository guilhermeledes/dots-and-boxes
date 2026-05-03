import {
  LOBBY_STREAM_LABEL,
  LOBBY_STREAM_MODE
} from "../../runtime/constants";
import {
  makeNakamaError,
  rpcOk
} from "../../runtime/json";

const LOBBY_STREAM: nkruntime.Stream = {
  mode: LOBBY_STREAM_MODE,
  label: LOBBY_STREAM_LABEL
};

export class LobbyStreamRpcAdapter {
  constructor(private readonly stream: nkruntime.Stream = LOBBY_STREAM) {}

  joinLobby = (ctx: RuntimeContext, logger: Logger, nk: Nakama): string => {
    this.requireStreamContext(ctx);
    nk.streamUserJoin(ctx.userId as string, ctx.sessionId as string, this.stream, false, false, "");
    logger.info("user %s joined lobby stream", ctx.userId);
    return rpcOk({ ok: true });
  };

  leaveLobby = (ctx: RuntimeContext, logger: Logger, nk: Nakama): string => {
    this.requireStreamContext(ctx);
    nk.streamUserLeave(ctx.userId as string, ctx.sessionId as string, this.stream);
    logger.info("user %s left lobby stream", ctx.userId);
    return rpcOk({ ok: true });
  };

  private requireStreamContext(ctx: RuntimeContext): void {
    if (!ctx.userId || !ctx.sessionId) {
      throw makeNakamaError("A connected socket session is required.", nkruntime.Codes.UNAUTHENTICATED);
    }
  }
}
