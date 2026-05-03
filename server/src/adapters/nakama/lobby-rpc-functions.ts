import { LOBBY_RPC_IDS } from "shared";

import { NakamaAdapterFactory } from "./nakama-adapter-factory";

function createLobbyRpcAdapter(nk: Nakama) {
  return new NakamaAdapterFactory(nk).createLobbyRpcAdapter();
}

function createLobbyStreamRpcAdapter(nk: Nakama) {
  return new NakamaAdapterFactory(nk).createLobbyStreamRpcAdapter();
}

export const create_game = function create_game(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.CREATE_GAME, ctx, logger, nk, payload);
};

export const list_games = function list_games(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.LIST_GAMES, ctx, logger, nk, payload);
};

export const join_game = function join_game(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.JOIN_GAME, ctx, logger, nk, payload);
};

export const rejoin_game = function rejoin_game(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.REJOIN_GAME, ctx, logger, nk, payload);
};

export const cancel_game = function cancel_game(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.CANCEL_GAME, ctx, logger, nk, payload);
};

export const join_lobby = function join_lobby(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.JOIN_LOBBY, ctx, logger, nk, payload);
};

export const leave_lobby = function leave_lobby(ctx: RuntimeContext, logger: Logger, nk: Nakama, payload: string): string {
  return dispatchLobbyRpc(LOBBY_RPC_IDS.LEAVE_LOBBY, ctx, logger, nk, payload);
};

function dispatchLobbyRpc(
  fallbackRpcId: string,
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  payload: string
): string {
  const rpcId = rpcIdFromPayload(payload) ?? rpcIdFromLogger(logger) ?? fallbackRpcId;
  const lobbyRpcAdapter = createLobbyRpcAdapter(nk);

  switch (rpcId) {
    case LOBBY_RPC_IDS.CREATE_GAME:
      return lobbyRpcAdapter.createGame(ctx, logger, nk, payload);
    case LOBBY_RPC_IDS.LIST_GAMES:
      return lobbyRpcAdapter.listGames(ctx, logger, nk, payload);
    case LOBBY_RPC_IDS.JOIN_GAME:
      return lobbyRpcAdapter.joinGame(ctx, logger, nk, payload);
    case LOBBY_RPC_IDS.REJOIN_GAME:
      return lobbyRpcAdapter.rejoinGame(ctx, logger, nk, payload);
    case LOBBY_RPC_IDS.CANCEL_GAME:
      return lobbyRpcAdapter.cancelGame(ctx, logger, nk, payload);
    case LOBBY_RPC_IDS.JOIN_LOBBY:
      return createLobbyStreamRpcAdapter(nk).joinLobby(ctx, logger, nk);
    case LOBBY_RPC_IDS.LEAVE_LOBBY:
      return createLobbyStreamRpcAdapter(nk).leaveLobby(ctx, logger, nk);
    default:
      logger.error("unknown lobby RPC id: %s", rpcId);
      throw new Error("Unknown lobby RPC id.");
  }
}

function rpcIdFromLogger(logger: Logger): string | null {
  const fields = logger.getFields();
  const rpcId = fields["rpc_id"];
  return typeof rpcId === "string" ? rpcId : null;
}

function rpcIdFromPayload(payload: string): string | null {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }

  if (!isJsonObject(value)) {
    return null;
  }

  const rpcId = value["rpcId"];
  if (typeof rpcId === "string" && isLobbyRpcId(rpcId)) {
    return rpcId;
  }

  if ("limit" in value || "status" in value || "cursor" in value) {
    return LOBBY_RPC_IDS.LIST_GAMES;
  }

  if ("lastKnownMatchId" in value) {
    return LOBBY_RPC_IDS.REJOIN_GAME;
  }

  return null;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLobbyRpcId(value: string): boolean {
  return (
    value === LOBBY_RPC_IDS.CREATE_GAME ||
    value === LOBBY_RPC_IDS.LIST_GAMES ||
    value === LOBBY_RPC_IDS.JOIN_GAME ||
    value === LOBBY_RPC_IDS.REJOIN_GAME ||
    value === LOBBY_RPC_IDS.CANCEL_GAME ||
    value === LOBBY_RPC_IDS.JOIN_LOBBY ||
    value === LOBBY_RPC_IDS.LEAVE_LOBBY
  );
}
