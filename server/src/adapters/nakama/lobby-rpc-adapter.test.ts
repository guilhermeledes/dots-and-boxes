import { describe, expect, it } from "vitest";
import type { PlayerRecord } from "../../domain/player";
import type { JsonMap } from "../../runtime/json";
import { LobbyRpcAdapter, type LobbyRpcLifecycle } from "./lobby-rpc-adapter";

const ctx = { userId: "p1", username: "Player 1" } as RuntimeContext;
const logger = {
  info: () => undefined,
  error: () => undefined
} as unknown as Logger;

const player: PlayerRecord = {
  id: "p1",
  nakamaUserId: "p1",
  displayName: "Player 1",
  createdAt: "",
  lastSeenAt: ""
};

class FakeLifecycle implements LobbyRpcLifecycle {
  create(): JsonMap {
    return { ok: true, gameId: "game-1", matchId: "match-1" };
  }
  list(): JsonMap {
    return { ok: true, openGames: [], myGames: [], games: [] };
  }
  join(): ReturnType<LobbyRpcLifecycle["join"]> {
    return { ok: true, player, startedGame: true, response: { ok: true, gameId: "game-1" } };
  }
  rejoin(): ReturnType<LobbyRpcLifecycle["rejoin"]> {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }
  cancel(): ReturnType<LobbyRpcLifecycle["cancel"]> {
    return { ok: true, player, response: { ok: true, gameId: "game-1", status: "canceled" } };
  }
}

describe("LobbyRpcAdapter", () => {
  it("serializes successful lifecycle responses", () => {
    const adapter = new LobbyRpcAdapter(new FakeLifecycle());

    const response = JSON.parse(adapter.createGame(ctx, logger, {} as Nakama, "{}"));

    expect(response).toEqual({ ok: true, gameId: "game-1", matchId: "match-1" });
  });

  it("serializes lifecycle errors with the durable game id", () => {
    const adapter = new LobbyRpcAdapter(new FakeLifecycle());

    const response = JSON.parse(adapter.rejoinGame(ctx, logger, {} as Nakama, JSON.stringify({ gameId: "game-1" })));

    expect(response).toEqual({
      ok: false,
      code: "game_not_found",
      message: "Game was not found.",
      gameId: "game-1"
    });
  });

  it("rejects payloads that spoof another authenticated player", () => {
    const adapter = new LobbyRpcAdapter(new FakeLifecycle());

    const response = JSON.parse(adapter.joinGame(ctx, logger, {} as Nakama, JSON.stringify({
      gameId: "game-1",
      playerId: "p2"
    })));

    expect(response).toEqual({
      ok: false,
      code: "invalid_request",
      message: "playerId does not match the authenticated player.",
      gameId: "game-1"
    });
  });
});
