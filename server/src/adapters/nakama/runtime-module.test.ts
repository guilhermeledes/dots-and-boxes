import { describe, expect, it } from "vitest";
import {
  MATCH_MODULE_NAME,
  RPC_CANCEL_GAME,
  RPC_CREATE_GAME,
  RPC_JOIN_GAME,
  RPC_JOIN_LOBBY,
  RPC_LEAVE_LOBBY,
  RPC_LIST_GAMES,
  RPC_REJOIN_GAME
} from "../../runtime/types";
import type { RuntimeAdapterFactory } from "./runtime-module";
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
        expect(registeredHandler).toBe(handler);
      }
    } as Initializer;

    new NakamaRuntimeModule(factory).register({ info: () => undefined } as unknown as Logger, initializer);

    expect(registeredRpcs).toEqual([
      RPC_CREATE_GAME,
      RPC_LIST_GAMES,
      RPC_JOIN_GAME,
      RPC_REJOIN_GAME,
      RPC_CANCEL_GAME,
      RPC_JOIN_LOBBY,
      RPC_LEAVE_LOBBY
    ]);
    expect(registeredMatches).toEqual([MATCH_MODULE_NAME]);
  });
});
