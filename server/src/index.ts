var InitModule: InitModule = function (_ctx, logger, nk, initializer) {
  nk.sqlExec("UPDATE games SET current_match_id = NULL WHERE status <> 'completed'");

  initializer.registerRpc(RPC_CREATE_GAME, rpcCreateGame);
  initializer.registerRpc(RPC_LIST_GAMES, rpcListGames);
  initializer.registerRpc(RPC_JOIN_GAME, rpcJoinGame);
  initializer.registerRpc(RPC_REJOIN_GAME, rpcRejoinGame);
  initializer.registerMatch(MATCH_MODULE_NAME, persistentMatchHandler);

  logger.info("dots-and-boxes runtime initialized", {
    matchModule: MATCH_MODULE_NAME,
    rpcs: [RPC_CREATE_GAME, RPC_LIST_GAMES, RPC_JOIN_GAME, RPC_REJOIN_GAME]
  });
};
