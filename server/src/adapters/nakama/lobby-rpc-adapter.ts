import {
  limitFromPayload,
  LobbyLifecycleService
} from "../../application/lobby-lifecycle-service";
import type { RuntimeJsonMap } from "../../runtime/types";
import {
  errorToMessage,
  parseJsonObject,
  rpcLobbyError,
  rpcOk,
  stringField
} from "../../runtime/json";

export type LobbyRpcLifecycle = Pick<
  LobbyLifecycleService,
  "create" | "list" | "join" | "rejoin" | "cancel"
>;

export class LobbyRpcAdapter {
  constructor(private readonly lifecycle: LobbyRpcLifecycle) {}

  createGame = (ctx: RuntimeContext, logger: Logger, _nk: Nakama, payload: string): string => {
    try {
      const parsed = parsePayload(payload);
      if (!parsed.ok) {
        return rpcLobbyError("invalid_request", parsed.message);
      }

      const response = this.lifecycle.create(ctx, parsed.value);
      logger.info("created durable game %s", response.gameId);
      return rpcOk(response);
    } catch (error) {
      logger.error("create_game failed: %s", errorToMessage(error));
      return rpcLobbyError("internal_error", "Unable to create game.");
    }
  };

  listGames = (ctx: RuntimeContext, logger: Logger, _nk: Nakama, payload: string): string => {
    try {
      const parsed = parsePayload(payload);
      if (!parsed.ok) {
        return rpcLobbyError("invalid_request", parsed.message);
      }

      return rpcOk(this.lifecycle.list(ctx, parsed.value, limitFromPayload(parsed.value.limit)));
    } catch (error) {
      logger.error("list_games failed: %s", errorToMessage(error));
      return rpcLobbyError("internal_error", "Unable to list games.");
    }
  };

  cancelGame = (ctx: RuntimeContext, logger: Logger, _nk: Nakama, payload: string): string => {
    try {
      const parsed = parsePayload(payload);
      if (!parsed.ok) {
        return rpcLobbyError("invalid_request", parsed.message);
      }

      const gameId = stringField(parsed.value, "gameId");
      if (!gameId) {
        return rpcLobbyError("invalid_request", "gameId is required.");
      }

      const playerId = authenticatedRequestPlayerId(parsed.value, ctx);
      if (playerId === false) {
        return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
      }

      const canceled = this.lifecycle.cancel(ctx, parsed.value, gameId);
      if (!canceled.ok) {
        return rpcLobbyError(canceled.code, canceled.message, gameId);
      }

      logger.info("player %s canceled waiting durable game %s", canceled.player.id, gameId);
      return rpcOk(canceled.response);
    } catch (error) {
      logger.error("cancel_game failed: %s", errorToMessage(error));
      return rpcLobbyError("internal_error", "Unable to cancel game.");
    }
  };

  joinGame = (ctx: RuntimeContext, logger: Logger, _nk: Nakama, payload: string): string => {
    try {
      const parsed = parsePayload(payload);
      if (!parsed.ok) {
        return rpcLobbyError("invalid_request", parsed.message);
      }

      const gameId = stringField(parsed.value, "gameId");
      if (!gameId) {
        return rpcLobbyError("invalid_request", "gameId is required.");
      }

      if (authenticatedRequestPlayerId(parsed.value, ctx) === false) {
        return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
      }

      const joined = this.lifecycle.join(ctx, parsed.value, gameId);
      if (!joined.ok) {
        return rpcLobbyError(joined.code, joined.message, gameId);
      }

      logger.info("player %s joined durable game %s", joined.player.id, gameId);
      return rpcOk(joined.response);
    } catch (error) {
      logger.error("join_game failed: %s", errorToMessage(error));
      return rpcLobbyError("internal_error", "Unable to join game.");
    }
  };

  rejoinGame = (ctx: RuntimeContext, logger: Logger, _nk: Nakama, payload: string): string => {
    try {
      const parsed = parsePayload(payload);
      if (!parsed.ok) {
        return rpcLobbyError("invalid_request", parsed.message);
      }

      const gameId = stringField(parsed.value, "gameId");
      if (!gameId) {
        return rpcLobbyError("invalid_request", "gameId is required.");
      }

      if (authenticatedRequestPlayerId(parsed.value, ctx) === false) {
        return rpcLobbyError("invalid_request", "playerId does not match the authenticated player.", gameId);
      }

      const previousMatchId = stringField(parsed.value, "lastKnownMatchId");
      const rejoined = this.lifecycle.rejoin(ctx, parsed.value, gameId, previousMatchId);
      if (!rejoined.ok) {
        return rpcLobbyError(rejoined.code, rejoined.message, gameId);
      }

      logger.info("player %s rejoined durable game %s", rejoined.player.id, gameId);
      return rpcOk(rejoined.response);
    } catch (error) {
      logger.error("rejoin_game failed: %s", errorToMessage(error));
      return rpcLobbyError("internal_error", "Unable to rejoin game.");
    }
  };
}

function parsePayload(payload: string): { ok: true; value: RuntimeJsonMap } | { ok: false; message: string } {
  return parseJsonObject(payload);
}

function authenticatedRequestPlayerId(value: RuntimeJsonMap, ctx: RuntimeContext): string | false {
  const requestedPlayerId = stringField(value, "playerId");
  if (!requestedPlayerId || requestedPlayerId === ctx.userId) {
    return requestedPlayerId || "";
  }

  return false;
}
