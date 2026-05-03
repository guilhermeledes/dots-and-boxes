import { describe, expect, it } from "vitest";
import { Game } from "./game";
import type { RuntimePlayerRecord } from "../runtime/types";

const NOW = "2026-05-03T10:00:00.000Z";
const NEXT = "2026-05-03T10:01:00.000Z";

function player(id: string): RuntimePlayerRecord {
  return {
    id,
    nakamaUserId: id,
    displayName: id,
    createdAt: NOW,
    lastSeenAt: NOW
  };
}

describe("Game aggregate", () => {
  it("creates a waiting game and starts when the second player is seated", () => {
    const created = Game.createWaiting("game-1", player("p1"), { dotRows: 2, dotColumns: 2 }, NOW);

    expect(created.game.toStorage()).toMatchObject({
      gameId: "game-1",
      status: "waiting",
      playerSeats: [{ playerId: "p1", seatIndex: 0 }],
      snapshot: { status: "waiting", version: 0 }
    });

    const joined = created.game.seatPlayer(player("p2"), NEXT);

    expect(joined).toMatchObject({
      ok: true,
      startedGame: true,
      playerSeat: { playerId: "p2", seatIndex: 1 },
      snapshot: { status: "active", currentTurnPlayerId: "p1", version: 1 }
    });
    expect(created.game.toStorage()).toMatchObject({
      status: "active",
      scores: { p1: 0, p2: 0 },
      startedAt: NEXT
    });
  });

  it("applies accepted moves through shared rules and records move history", () => {
    const created = Game.createWaiting("game-1", player("p1"), { dotRows: 2, dotColumns: 2 }, NOW);
    created.game.seatPlayer(player("p2"), NEXT);

    const moved = created.game.applyMove(
      {
        gameId: "game-1",
        playerId: "p1",
        edge: { orientation: "horizontal", row: 0, column: 0 },
        knownVersion: 1
      },
      "2026-05-03T10:02:00.000Z"
    );

    expect(moved).toMatchObject({
      ok: true,
      move: { sequence: 1, playerId: "p1" },
      snapshot: { moveCount: 1, version: 2, currentTurnPlayerId: "p2" }
    });
    expect(created.game.toStorage().moves).toHaveLength(1);
  });

  it("rejects stale moves without mutating the game", () => {
    const created = Game.createWaiting("game-1", player("p1"), { dotRows: 2, dotColumns: 2 }, NOW);
    created.game.seatPlayer(player("p2"), NEXT);

    const rejected = created.game.applyMove(
      {
        gameId: "game-1",
        playerId: "p1",
        edge: { orientation: "horizontal", row: 0, column: 0 },
        knownVersion: 0
      },
      "2026-05-03T10:02:00.000Z"
    );

    expect(rejected).toMatchObject({ ok: false, code: "stale_snapshot", snapshotVersion: 1 });
    expect(created.game.toStorage().moves).toHaveLength(0);
  });

  it("completes an active game by forfeit", () => {
    const created = Game.createWaiting("game-1", player("p1"), { dotRows: 2, dotColumns: 2 }, NOW);
    created.game.seatPlayer(player("p2"), NEXT);

    const forfeited = created.game.completeByForfeit("p1", "2026-05-03T10:03:00.000Z");

    expect(forfeited).toMatchObject({
      ok: true,
      snapshot: { status: "completed", currentTurnPlayerId: undefined },
      result: {
        winnerPlayerId: "p2",
        completionReason: "forfeit",
        forfeitedPlayerId: "p1"
      }
    });
    expect(created.game.toStorage()).toMatchObject({
      status: "completed",
      outcome: { winnerPlayerId: "p2" }
    });
  });
});
