import { describe, expect, it } from "vitest";
import { LOBBY_RPC_IDS } from "shared";
import { MATCH_MODULE_NAME } from "../../runtime/constants";
import type { RuntimeAdapterFactory } from "./runtime-module";
import {
  dotsMatchInit,
  dotsMatchJoin,
  dotsMatchJoinAttempt,
  dotsMatchLeave,
  dotsMatchLoop,
  dotsMatchSignal,
  dotsMatchTerminate
} from "./match-handler-functions";
import { NakamaRuntimeModule } from "./runtime-module";

function noopRpc(): string {
  return "{}";
}

describe("NakamaRuntimeModule", () => {
  it("registers the stable RPC ids and match module", () => {
    const registeredRpcs: string[] = [];
    const registeredMatches: string[] = [];
    const handler = {} as nkruntime.MatchHandler;
    const factory: RuntimeAdapterFactory = {
      createLobbyRpcAdapter: () => ({
        createGame: noopRpc,
        listGames: noopRpc,
        joinGame: noopRpc,
        rejoinGame: noopRpc,
        cancelGame: noopRpc
      }),
      createLobbyStreamRpcAdapter: () => ({
        joinLobby: noopRpc,
        leaveLobby: noopRpc
      }),
      createMatchHandlerAdapter: () => ({ handler })
    };
    const initializer = {
      registerRpc: (id: string) => {
        registeredRpcs.push(id);
      },
      registerMatch: (name: string, registeredHandler: nkruntime.MatchHandler) => {
        registeredMatches.push(name);
        expect(registeredHandler).toEqual({
          matchInit: dotsMatchInit,
          matchJoinAttempt: dotsMatchJoinAttempt,
          matchJoin: dotsMatchJoin,
          matchLeave: dotsMatchLeave,
          matchLoop: dotsMatchLoop,
          matchTerminate: dotsMatchTerminate,
          matchSignal: dotsMatchSignal
        });
      }
    } as Initializer;

    new NakamaRuntimeModule(factory).register({ info: () => undefined } as unknown as Logger, initializer);

    expect(registeredRpcs).toEqual([
      LOBBY_RPC_IDS.CREATE_GAME,
      LOBBY_RPC_IDS.LIST_GAMES,
      LOBBY_RPC_IDS.JOIN_GAME,
      LOBBY_RPC_IDS.REJOIN_GAME,
      LOBBY_RPC_IDS.CANCEL_GAME,
      LOBBY_RPC_IDS.JOIN_LOBBY,
      LOBBY_RPC_IDS.LEAVE_LOBBY
    ]);
    expect(registeredMatches).toEqual([MATCH_MODULE_NAME]);
  });
});
