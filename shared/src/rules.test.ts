import { describe, expect, it } from "vitest";
import type { GameSnapshot } from "./snapshot";
import type { EdgeId } from "./move";
import type { PlayerSeat } from "./player";
import {
  applyMove,
  canonicalBoxKey,
  canonicalEdgeKey,
  createInitialSnapshot,
  isEdgeInBounds,
  totalLegalEdgeCount
} from "./rules";

const NOW = "2026-04-30T10:00:00.000Z";
const NEXT = "2026-04-30T10:01:00.000Z";

function seat(playerId: string, seatIndex: number): PlayerSeat {
  return {
    playerId,
    seatIndex,
    displayName: playerId,
    connectionStatus: "connected",
    joinedAt: NOW
  };
}

const seats = [seat("p1", 0), seat("p2", 1)];

function activeSnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    ...createInitialSnapshot({
      gameId: "game-1",
      playerSeats: seats,
      status: "active",
      now: NOW
    }),
    currentTurnPlayerId: "p1",
    ...overrides
  };
}

function move(edge: EdgeId, playerId = "p1", knownVersion = 0) {
  return {
    gameId: "game-1",
    playerId,
    edge,
    knownVersion
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);

    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }

  return value;
}

describe("canonical edge helpers", () => {
  it("creates deterministic edge and box keys", () => {
    expect(canonicalEdgeKey({ orientation: "horizontal", row: 1, column: 2 })).toBe(
      "horizontal:1:2"
    );
    expect(canonicalBoxKey({ row: 3, column: 4 })).toBe("3:4");
  });

  it("validates horizontal and vertical edge bounds", () => {
    const grid = { dotRows: 5, dotColumns: 5 };

    expect(isEdgeInBounds({ orientation: "horizontal", row: 4, column: 3 }, grid)).toBe(true);
    expect(isEdgeInBounds({ orientation: "vertical", row: 3, column: 4 }, grid)).toBe(true);
    expect(isEdgeInBounds({ orientation: "horizontal", row: 5, column: 0 }, grid)).toBe(false);
    expect(isEdgeInBounds({ orientation: "horizontal", row: 0, column: 4 }, grid)).toBe(false);
    expect(isEdgeInBounds({ orientation: "vertical", row: 4, column: 0 }, grid)).toBe(false);
    expect(isEdgeInBounds({ orientation: "vertical", row: 0, column: 5 }, grid)).toBe(false);
    expect(isEdgeInBounds({ orientation: "vertical", row: -1, column: 0 }, grid)).toBe(false);
  });

  it("counts all legal edges for a dot grid", () => {
    expect(totalLegalEdgeCount({ dotRows: 5, dotColumns: 5 })).toBe(40);
    expect(totalLegalEdgeCount({ dotRows: 2, dotColumns: 2 })).toBe(4);
  });
});

describe("createInitialSnapshot", () => {
  it("creates a default waiting 5x5 snapshot", () => {
    const snapshot = createInitialSnapshot({ gameId: "game-1", now: NOW });

    expect(snapshot).toMatchObject({
      gameId: "game-1",
      grid: { dotRows: 5, dotColumns: 5 },
      status: "waiting",
      currentTurnPlayerId: undefined,
      drawnEdges: [],
      claimedBoxes: [],
      scores: {},
      moveCount: 0,
      version: 0,
      createdAt: NOW,
      updatedAt: NOW
    });
  });

  it("creates a custom active snapshot with one score per player seat", () => {
    const snapshot = createInitialSnapshot({
      gameId: "game-1",
      grid: { dotRows: 3, dotColumns: 4 },
      playerSeats: [...seats, seat("p3", 2)],
      status: "active",
      now: NOW
    });

    expect(snapshot.grid).toEqual({ dotRows: 3, dotColumns: 4 });
    expect(snapshot.currentTurnPlayerId).toBe("p1");
    expect(snapshot.scores).toEqual({ p1: 0, p2: 0, p3: 0 });
    expect(snapshot.startedAt).toBe(NOW);
  });

  it("rejects invalid grid dimensions", () => {
    expect(() =>
      createInitialSnapshot({ gameId: "game-1", grid: { dotRows: 1, dotColumns: 2 } })
    ).toThrow(RangeError);
    expect(() =>
      createInitialSnapshot({ gameId: "game-1", grid: { dotRows: 2.5, dotColumns: 2 } })
    ).toThrow(RangeError);
    expect(() =>
      createInitialSnapshot({ gameId: "game-1", grid: { dotRows: 9, dotColumns: 5 } })
    ).toThrow(RangeError);
  });

  it("accepts the largest supported v1 grid", () => {
    const snapshot = createInitialSnapshot({
      gameId: "game-1",
      grid: { dotRows: 8, dotColumns: 8 },
      now: NOW
    });

    expect(snapshot.grid).toEqual({ dotRows: 8, dotColumns: 8 });
  });
});

describe("applyMove rejection", () => {
  it("rejects stale known versions", () => {
    const snapshot = activeSnapshot({ version: 2 });
    const result = applyMove(snapshot, move({ orientation: "horizontal", row: 0, column: 0 }, "p1", 1));

    expect(result).toMatchObject({ status: "rejected", code: "stale_snapshot", snapshotVersion: 2 });
    expect(snapshot.drawnEdges).toEqual([]);
  });

  it("rejects inactive games", () => {
    const result = applyMove(activeSnapshot({ status: "waiting" }), move({ orientation: "horizontal", row: 0, column: 0 }));

    expect(result).toMatchObject({ status: "rejected", code: "game_not_active" });
  });

  it("rejects unseated and out-of-turn players", () => {
    expect(
      applyMove(activeSnapshot(), move({ orientation: "horizontal", row: 0, column: 0 }, "p3"))
    ).toMatchObject({ status: "rejected", code: "player_not_seated" });

    expect(
      applyMove(activeSnapshot(), move({ orientation: "horizontal", row: 0, column: 0 }, "p2"))
    ).toMatchObject({ status: "rejected", code: "not_player_turn" });
  });

  it("rejects malformed active snapshots", () => {
    const result = applyMove(
      activeSnapshot({ currentTurnPlayerId: undefined }),
      move({ orientation: "horizontal", row: 0, column: 0 })
    );

    expect(result).toMatchObject({ status: "rejected", code: "invalid_game_state" });
  });

  it("rejects out-of-bounds and duplicate edges", () => {
    expect(
      applyMove(activeSnapshot(), move({ orientation: "horizontal", row: 5, column: 0 }))
    ).toMatchObject({ status: "rejected", code: "edge_out_of_bounds" });

    expect(
      applyMove(
        activeSnapshot({ drawnEdges: [{ orientation: "vertical", row: 0, column: 0 }] }),
        move({ orientation: "vertical", row: 0, column: 0 })
      )
    ).toMatchObject({ status: "rejected", code: "edge_already_drawn" });
  });
});

describe("applyMove accepted transitions", () => {
  it("draws an edge, increments move metadata, and rotates a normal turn", () => {
    const result = applyMove(
      activeSnapshot(),
      move({ orientation: "horizontal", row: 0, column: 0 }),
      { now: NEXT }
    );

    expect(result).toMatchObject({
      status: "accepted",
      completedBoxes: [],
      move: {
        sequence: 1,
        playerId: "p1",
        edge: { orientation: "horizontal", row: 0, column: 0 },
        createdAt: NEXT
      }
    });

    expect(result.status === "accepted" && result.snapshot).toMatchObject({
      drawnEdges: [{ orientation: "horizontal", row: 0, column: 0 }],
      currentTurnPlayerId: "p2",
      moveCount: 1,
      version: 1,
      updatedAt: NEXT
    });
  });

  it("claims one completed box, increments score, and awards a bonus turn", () => {
    const snapshot = activeSnapshot({
      grid: { dotRows: 2, dotColumns: 2 },
      drawnEdges: [
        { orientation: "horizontal", row: 0, column: 0 },
        { orientation: "vertical", row: 0, column: 0 },
        { orientation: "vertical", row: 0, column: 1 }
      ]
    });

    const result = applyMove(snapshot, move({ orientation: "horizontal", row: 1, column: 0 }));

    expect(result).toMatchObject({
      status: "accepted",
      completedBoxes: [{ row: 0, column: 0, claimedByPlayerId: "p1" }]
    });
    expect(result.status === "accepted" && result.snapshot.scores).toEqual({ p1: 1, p2: 0 });
    expect(result.status === "accepted" && result.snapshot.currentTurnPlayerId).toBe("p1");
  });

  it("claims two boxes completed by one edge", () => {
    const snapshot = activeSnapshot({
      grid: { dotRows: 2, dotColumns: 3 },
      drawnEdges: [
        { orientation: "horizontal", row: 0, column: 0 },
        { orientation: "horizontal", row: 1, column: 0 },
        { orientation: "vertical", row: 0, column: 0 },
        { orientation: "horizontal", row: 0, column: 1 },
        { orientation: "horizontal", row: 1, column: 1 },
        { orientation: "vertical", row: 0, column: 2 }
      ]
    });

    const result = applyMove(snapshot, move({ orientation: "vertical", row: 0, column: 1 }));

    expect(result.status).toBe("accepted");
    expect(result.status === "accepted" && result.completedBoxes).toEqual([
      { row: 0, column: 0, claimedByPlayerId: "p1" },
      { row: 0, column: 1, claimedByPlayerId: "p1" }
    ]);
    expect(result.status === "accepted" && result.snapshot.scores.p1).toBe(2);
  });

  it("does not mutate frozen input snapshots", () => {
    const snapshot = deepFreeze(activeSnapshot());
    const before = structuredClone(snapshot);

    const result = applyMove(snapshot, move({ orientation: "horizontal", row: 0, column: 0 }));

    expect(result.status).toBe("accepted");
    expect(snapshot).toEqual(before);
    expect(result.status === "accepted" && result.snapshot).not.toBe(snapshot);
  });
});

describe("game completion", () => {
  it("completes with a winner after the final move", () => {
    const snapshot = activeSnapshot({
      grid: { dotRows: 2, dotColumns: 2 },
      drawnEdges: [
        { orientation: "horizontal", row: 0, column: 0 },
        { orientation: "vertical", row: 0, column: 0 },
        { orientation: "vertical", row: 0, column: 1 }
      ],
      scores: { p1: 0, p2: 0 }
    });

    const result = applyMove(snapshot, move({ orientation: "horizontal", row: 1, column: 0 }), {
      now: NEXT
    });

    expect(result).toMatchObject({
      status: "accepted",
      gameResult: {
        winnerPlayerId: "p1",
        draw: false,
        finalScores: { p1: 1, p2: 0 },
        moveCount: 1,
        completedAt: NEXT,
        completionReason: "board_filled"
      }
    });
    expect(result.status === "accepted" && result.snapshot.status).toBe("completed");
    expect(result.status === "accepted" && result.snapshot.completedAt).toBe(NEXT);
  });

  it("completes with a draw after the final move", () => {
    const snapshot = activeSnapshot({
      grid: { dotRows: 2, dotColumns: 3 },
      drawnEdges: [
        { orientation: "horizontal", row: 0, column: 0 },
        { orientation: "horizontal", row: 1, column: 0 },
        { orientation: "vertical", row: 0, column: 0 },
        { orientation: "vertical", row: 0, column: 1 },
        { orientation: "horizontal", row: 0, column: 1 },
        { orientation: "vertical", row: 0, column: 2 }
      ],
      claimedBoxes: [{ row: 0, column: 0, claimedByPlayerId: "p2" }],
      scores: { p1: 0, p2: 1 }
    });

    const result = applyMove(snapshot, move({ orientation: "horizontal", row: 1, column: 1 }), {
      now: NEXT
    });

    expect(result.status).toBe("accepted");
    expect(result.status === "accepted" && result.gameResult).toEqual({
      draw: true,
      finalScores: { p1: 1, p2: 1 },
      moveCount: 1,
      completedAt: NEXT,
      completionReason: "board_filled"
    });
  });
});
