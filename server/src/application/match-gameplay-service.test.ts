import { describe, expect, it } from "vitest";
import { MatchGameplayService } from "./match-gameplay-service";
import { Game } from "../domain/game";
import type {
  GameRepository,
  LobbyEventPublisher,
  PlayerRepository
} from "../domain/contracts";
import type {
  RuntimeGameStatus,
  RuntimeGameStorageRecord,
  RuntimeGameStorageValue,
  RuntimeLobbyEventReason,
  RuntimePlayerRecord
} from "../runtime/types";

const NOW = "2026-05-03T10:00:00.000Z";

function player(id: string): RuntimePlayerRecord {
  return { id, nakamaUserId: id, displayName: id, createdAt: NOW, lastSeenAt: NOW };
}

class FakePlayers implements PlayerRepository {
  upsert(): RuntimePlayerRecord {
    return player("p1");
  }
  findByNakamaUserId(nakamaUserId: string): RuntimePlayerRecord | null {
    return nakamaUserId === "p1" || nakamaUserId === "p2" ? player(nakamaUserId) : null;
  }
  touch(): void {}
}

class FakeGames implements GameRepository {
  saves = 0;
  record: RuntimeGameStorageRecord;

  constructor() {
    const created = Game.createWaiting("game-1", player("p1"), { dotRows: 2, dotColumns: 2 }, NOW);
    created.game.seatPlayer(player("p2"), "2026-05-03T10:01:00.000Z");
    this.record = { value: created.game.toStorage(), version: "v1" };
  }

  create(game: RuntimeGameStorageValue): void {
    this.record = { value: game, version: "v1" };
  }
  load(): RuntimeGameStorageRecord | null {
    return this.record;
  }
  require(): RuntimeGameStorageRecord {
    return this.record;
  }
  save(record: RuntimeGameStorageRecord): void {
    this.saves += 1;
    this.record = record;
  }
  listLobbyGames(): { openGames: RuntimeGameStorageRecord[]; myGames: RuntimeGameStorageRecord[] } {
    return { openGames: [], myGames: [] };
  }
  getStoredMatchId(): string | null {
    return null;
  }
  storeMatchId(): void {}
}

class FakePublisher implements LobbyEventPublisher {
  events: Array<{ reason: RuntimeLobbyEventReason; gameId: string; status: RuntimeGameStatus }> = [];
  publish(reason: RuntimeLobbyEventReason, gameId: string, status: RuntimeGameStatus): void {
    this.events.push({ reason, gameId, status });
  }
}

describe("MatchGameplayService", () => {
  it("persists accepted moves and returns a broadcastable snapshot", () => {
    const games = new FakeGames();
    const service = new MatchGameplayService(games, new FakePlayers(), new FakePublisher());

    const moved = service.submitMove("game-1", "p1", {
      gameId: "game-1",
      playerId: "p1",
      edge: { orientation: "horizontal", row: 0, column: 0 },
      knownVersion: 1
    });

    expect(moved).toMatchObject({ ok: true, move: { sequence: 1 }, snapshot: { version: 2 } });
    expect(games.saves).toBe(1);
    expect(games.record.value.moves).toHaveLength(1);
  });

  it("rejects invalid moves without saving", () => {
    const games = new FakeGames();
    const service = new MatchGameplayService(games, new FakePlayers(), new FakePublisher());

    const rejected = service.submitMove("game-1", "p1", {
      gameId: "game-1",
      playerId: "p1",
      edge: { orientation: "horizontal", row: 0, column: 0 },
      knownVersion: 0
    });

    expect(rejected).toMatchObject({ ok: false, code: "stale_snapshot", currentVersion: 1 });
    expect(games.saves).toBe(0);
  });

  it("persists forfeit completion before publishing completion invalidation", () => {
    const games = new FakeGames();
    const publisher = new FakePublisher();
    const service = new MatchGameplayService(games, new FakePlayers(), publisher);

    const forfeited = service.forfeit("game-1", "p1", "p1");

    expect(forfeited).toMatchObject({ ok: true, result: { winnerPlayerId: "p2" } });
    expect(games.saves).toBe(1);
    expect(games.record.value.status).toBe("completed");
    expect(publisher.events).toEqual([{ reason: "game_completed", gameId: "game-1", status: "completed" }]);
  });
});
