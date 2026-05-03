import { describe, expect, it } from "vitest";
import { REALTIME_OPCODES } from "shared";
import type { GameSnapshot } from "shared";
import { MatchMessagePublisher } from "./match-message-publisher";

function dispatcher(messages: Array<{ opcode: number; payload: unknown; presences: nkruntime.Presence[] | null }>): nkruntime.MatchDispatcher {
  return {
    broadcastMessage: (opcode: number, data: string, presences: nkruntime.Presence[] | null) => {
      messages.push({ opcode, payload: JSON.parse(data), presences });
    }
  } as nkruntime.MatchDispatcher;
}

function snapshot(): GameSnapshot {
  return {
    gameId: "game-1",
    grid: { dotRows: 2, dotColumns: 2 },
    status: "active",
    playerSeats: [],
    drawnEdges: [],
    claimedBoxes: [],
    scores: {},
    moveCount: 0,
    version: 1,
    createdAt: "",
    updatedAt: ""
  };
}

describe("MatchMessagePublisher", () => {
  it("publishes unchanged snapshot and completion payload shapes", () => {
    const sent: Array<{ opcode: number; payload: unknown; presences: nkruntime.Presence[] | null }> = [];
    const publisher = new MatchMessagePublisher();
    const finalSnapshot = snapshot();

    publisher.publishSnapshot(dispatcher(sent), finalSnapshot, "move_accepted");
    publisher.publishCompleted(dispatcher(sent), "game-1", finalSnapshot, {
      finalScores: { p1: 1 },
      moveCount: 3
    });

    expect(sent).toEqual([
      {
        opcode: REALTIME_OPCODES.GAME_SNAPSHOT,
        payload: { type: "game_snapshot", snapshot: finalSnapshot, reason: "move_accepted" },
        presences: null
      },
      {
        opcode: REALTIME_OPCODES.GAME_COMPLETED,
        payload: {
          type: "game_completed",
          gameId: "game-1",
          finalSnapshot,
          result: { finalScores: { p1: 1 }, moveCount: 3 },
          finalScores: { p1: 1 },
          moveCount: 3
        },
        presences: null
      }
    ]);
  });

  it("publishes rejection and presence opcodes", () => {
    const sent: Array<{ opcode: number; payload: unknown; presences: nkruntime.Presence[] | null }> = [];
    const publisher = new MatchMessagePublisher();
    const presence = { userId: "p1" } as nkruntime.Presence;

    publisher.rejectMove(dispatcher(sent), "game-1", "p1", "stale_snapshot", "Stale.", 2, [presence]);
    publisher.publishPresence(dispatcher(sent), "game-1", "p1", "disconnected");

    expect(sent).toEqual([
      {
        opcode: REALTIME_OPCODES.MOVE_REJECTED,
        payload: {
          type: "move_rejected",
          gameId: "game-1",
          playerId: "p1",
          code: "stale_snapshot",
          reason: "Stale.",
          currentVersion: 2
        },
        presences: [presence]
      },
      {
        opcode: REALTIME_OPCODES.PLAYER_PRESENCE,
        payload: {
          type: "player_presence",
          gameId: "game-1",
          playerId: "p1",
          connectionStatus: "disconnected"
        },
        presences: null
      }
    ]);
  });
});
