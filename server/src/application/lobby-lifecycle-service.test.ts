import { describe, expect, it } from "vitest";
import { LobbyLifecycleService } from "./lobby-lifecycle-service";
import type {
  GameRepository,
  LobbyEventPublisher,
  MatchRegistry,
  PlayerRepository
} from "../domain/contracts";
import type {
  GameStatus,
  LobbyRealtimeEventReason
} from "shared";
import type { GameStorageRecord, GameStorageValue } from "../domain/game-storage";
import type { PlayerRecord } from "../domain/player";

const ctx = { userId: "p1", username: "Player 1" } as RuntimeContext;

class FakePlayers implements PlayerRepository {
  upsert(): PlayerRecord {
    return { id: "p1", nakamaUserId: "p1", displayName: "Player 1", createdAt: "", lastSeenAt: "" };
  }
  findByNakamaUserId(): PlayerRecord | null {
    return null;
  }
  touch(): void {}
}

class FakeGames implements GameRepository {
  records: { [gameId: string]: GameStorageRecord } = {};
  saves = 0;

  create(game: GameStorageValue): void {
    this.records[game.gameId] = { value: game, version: "v1" };
  }
  load(gameId: string): GameStorageRecord | null {
    return this.records[gameId] || null;
  }
  require(gameId: string): GameStorageRecord {
    const record = this.load(gameId);
    if (!record) {
      throw new Error("missing");
    }
    return record;
  }
  save(record: GameStorageRecord): void {
    this.saves += 1;
    this.records[record.value.gameId] = record;
  }
  listLobbyGames(): { openGames: GameStorageRecord[]; myGames: GameStorageRecord[] } {
    return { openGames: [], myGames: [] };
  }
  getStoredMatchId(): string | null {
    return null;
  }
  storeMatchId(): void {}
}

class FakeMatches implements MatchRegistry {
  findOrCreate(gameId: string): string {
    return "match-" + gameId;
  }
}

class FakePublisher implements LobbyEventPublisher {
  events: Array<{ reason: LobbyRealtimeEventReason; gameId: string; status: GameStatus }> = [];
  publish(reason: LobbyRealtimeEventReason, gameId: string, status: GameStatus): void {
    this.events.push({ reason, gameId, status });
  }
}

describe("LobbyLifecycleService", () => {
  it("creates a durable game before publishing lobby invalidation", () => {
    const games = new FakeGames();
    const publisher = new FakePublisher();
    const service = new LobbyLifecycleService(games, new FakePlayers(), new FakeMatches(), publisher, () => "game-1");

    const response = service.create(ctx, {});

    expect(response).toMatchObject({ ok: true, gameId: "game-1", matchId: "match-game-1" });
    expect(games.records["game-1"].value.status).toBe("waiting");
    expect(publisher.events).toEqual([{ reason: "game_created", gameId: "game-1", status: "waiting" }]);
  });

  it("cancels waiting games through the aggregate and publishes after saving", () => {
    const games = new FakeGames();
    const publisher = new FakePublisher();
    const service = new LobbyLifecycleService(games, new FakePlayers(), new FakeMatches(), publisher, () => "game-1");
    service.create(ctx, {});

    const canceled = service.cancel(ctx, {}, "game-1");

    expect(canceled).toMatchObject({ ok: true, response: { status: "canceled" } });
    expect(games.saves).toBe(1);
    expect(games.records["game-1"].value.status).toBe("canceled");
    expect(publisher.events[publisher.events.length - 1]).toEqual({
      reason: "game_canceled",
      gameId: "game-1",
      status: "canceled"
    });
  });
});
