import { LOBBY_RPC_IDS } from "shared";
import {
  cancel_game,
  create_game,
  join_game,
  join_lobby,
  leave_lobby,
  list_games,
  rejoin_game
} from "./adapters/nakama/lobby-rpc-functions";
import {
  dotsMatchInit,
  dotsMatchJoin,
  dotsMatchJoinAttempt,
  dotsMatchLeave,
  dotsMatchLoop,
  dotsMatchSignal,
  dotsMatchTerminate
} from "./adapters/nakama/match-handler-functions";
import { MATCH_MODULE_NAME } from "./runtime/constants";

function InitModule(_ctx: RuntimeContext, logger: Logger, nk: Nakama, initializer: Initializer): void {
  initializer.registerRpc(LOBBY_RPC_IDS.CREATE_GAME, create_game);
  initializer.registerRpc(LOBBY_RPC_IDS.LIST_GAMES, list_games);
  initializer.registerRpc(LOBBY_RPC_IDS.JOIN_GAME, join_game);
  initializer.registerRpc(LOBBY_RPC_IDS.REJOIN_GAME, rejoin_game);
  initializer.registerRpc(LOBBY_RPC_IDS.CANCEL_GAME, cancel_game);
  initializer.registerRpc(LOBBY_RPC_IDS.JOIN_LOBBY, join_lobby);
  initializer.registerRpc(LOBBY_RPC_IDS.LEAVE_LOBBY, leave_lobby);
  initializer.registerMatch(MATCH_MODULE_NAME, {
    matchInit: dotsMatchInit,
    matchJoinAttempt: dotsMatchJoinAttempt,
    matchJoin: dotsMatchJoin,
    matchLeave: dotsMatchLeave,
    matchLoop: dotsMatchLoop,
    matchTerminate: dotsMatchTerminate,
    matchSignal: dotsMatchSignal
  });

  logger.info(
    "dots-and-boxes runtime initialized with match module %s and RPCs %s",
    MATCH_MODULE_NAME,
    [
      LOBBY_RPC_IDS.CREATE_GAME,
      LOBBY_RPC_IDS.LIST_GAMES,
      LOBBY_RPC_IDS.JOIN_GAME,
      LOBBY_RPC_IDS.REJOIN_GAME,
      LOBBY_RPC_IDS.CANCEL_GAME,
      LOBBY_RPC_IDS.JOIN_LOBBY,
      LOBBY_RPC_IDS.LEAVE_LOBBY
    ].join(",")
  );
}

// Keep the global runtime entrypoint visible after Rollup tree-shaking.
const initModuleRef: InitModule | undefined = InitModule;
!initModuleRef && InitModule.bind(null);
