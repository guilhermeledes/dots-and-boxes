import { rpcCancelGame, rpcCreateGame, rpcJoinGame, rpcListGames, rpcRejoinGame } from "./lobby-rpcs";
import { rpcJoinLobby, rpcLeaveLobby } from "./lobby-stream";
import { persistentMatchHandler } from "./match-handler";
import {
  MATCH_MODULE_NAME,
  RPC_CREATE_GAME,
  RPC_CANCEL_GAME,
  RPC_JOIN_GAME,
  RPC_JOIN_LOBBY,
  RPC_LEAVE_LOBBY,
  RPC_LIST_GAMES,
  RPC_REJOIN_GAME
} from "./runtime-types";

const InitModule: InitModule = function (_ctx, logger, _nk, initializer) {
  initializer.registerRpc(RPC_CREATE_GAME, rpcCreateGame);
  initializer.registerRpc(RPC_LIST_GAMES, rpcListGames);
  initializer.registerRpc(RPC_JOIN_GAME, rpcJoinGame);
  initializer.registerRpc(RPC_REJOIN_GAME, rpcRejoinGame);
  initializer.registerRpc(RPC_CANCEL_GAME, rpcCancelGame);
  initializer.registerRpc(RPC_JOIN_LOBBY, rpcJoinLobby);
  initializer.registerRpc(RPC_LEAVE_LOBBY, rpcLeaveLobby);
  initializer.registerMatch(MATCH_MODULE_NAME, persistentMatchHandler);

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
};

// Keep the global runtime entrypoint visible after Rollup tree-shaking.
const initModuleRef: InitModule | undefined = InitModule;
!initModuleRef && InitModule.bind(null);
