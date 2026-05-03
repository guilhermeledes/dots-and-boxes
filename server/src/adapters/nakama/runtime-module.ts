import { MATCH_MODULE_NAME } from "../../runtime/types";
import {
  RPC_CANCEL_GAME,
  RPC_CREATE_GAME,
  RPC_JOIN_GAME,
  RPC_JOIN_LOBBY,
  RPC_LEAVE_LOBBY,
  RPC_LIST_GAMES,
  RPC_REJOIN_GAME
} from "../../runtime/types";
import type { LobbyRpcAdapter } from "./lobby-rpc-adapter";
import type { LobbyStreamRpcAdapter } from "./lobby-stream-rpc-adapter";
import type { MatchHandlerAdapter } from "./match-handler-adapter";

export interface RuntimeAdapterFactory {
  createLobbyRpcAdapter(): Pick<LobbyRpcAdapter, "createGame" | "listGames" | "joinGame" | "rejoinGame" | "cancelGame">;
  createLobbyStreamRpcAdapter(): Pick<LobbyStreamRpcAdapter, "joinLobby" | "leaveLobby">;
  createMatchHandlerAdapter(): Pick<MatchHandlerAdapter, "handler">;
}

export class NakamaRuntimeModule {
  constructor(private readonly factory: RuntimeAdapterFactory) {}

  register(logger: Logger, initializer: Initializer): void {
    const lobbyRpcAdapter = this.factory.createLobbyRpcAdapter();
    const lobbyStreamRpcAdapter = this.factory.createLobbyStreamRpcAdapter();
    const matchHandlerAdapter = this.factory.createMatchHandlerAdapter();

    initializer.registerRpc(RPC_CREATE_GAME, lobbyRpcAdapter.createGame);
    initializer.registerRpc(RPC_LIST_GAMES, lobbyRpcAdapter.listGames);
    initializer.registerRpc(RPC_JOIN_GAME, lobbyRpcAdapter.joinGame);
    initializer.registerRpc(RPC_REJOIN_GAME, lobbyRpcAdapter.rejoinGame);
    initializer.registerRpc(RPC_CANCEL_GAME, lobbyRpcAdapter.cancelGame);
    initializer.registerRpc(RPC_JOIN_LOBBY, lobbyStreamRpcAdapter.joinLobby);
    initializer.registerRpc(RPC_LEAVE_LOBBY, lobbyStreamRpcAdapter.leaveLobby);
    initializer.registerMatch(MATCH_MODULE_NAME, matchHandlerAdapter.handler);

    logger.info("dots-and-boxes runtime initialized", {
      matchModule: MATCH_MODULE_NAME,
      rpcs: [
        RPC_CREATE_GAME,
        RPC_LIST_GAMES,
        RPC_JOIN_GAME,
        RPC_REJOIN_GAME,
        RPC_CANCEL_GAME,
        RPC_JOIN_LOBBY,
        RPC_LEAVE_LOBBY
      ]
    });
  }
}
