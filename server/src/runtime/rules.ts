import {
  applyMove,
  createInitialSnapshot
} from "shared";
import type {
  RuntimeApplyMoveResult,
  RuntimeClaimedBox,
  RuntimeEdgeId,
  RuntimeGameSnapshot,
  RuntimeGameStatus,
  RuntimeGridDimensions,
  RuntimeMoveIntent,
  RuntimePlayerSeat,
  RuntimeScoreByPlayerId
} from "./types";

export function createRuntimeInitialSnapshot(
  gameId: string,
  grid: RuntimeGridDimensions,
  playerSeats: RuntimePlayerSeat[],
  status: RuntimeGameStatus,
  now: string
): RuntimeGameSnapshot {
  return createInitialSnapshot({
    gameId,
    grid,
    playerSeats,
    status: status === "active" ? "active" : "waiting",
    now
  }) as RuntimeGameSnapshot;
}

export function applyRuntimeMove(
  snapshot: RuntimeGameSnapshot,
  intent: RuntimeMoveIntent,
  now: string
): RuntimeApplyMoveResult {
  return applyMove(snapshot, intent, { now }) as RuntimeApplyMoveResult;
}

export function copyEdges(edges: RuntimeEdgeId[] | undefined): RuntimeEdgeId[] {
  const copiedEdges: RuntimeEdgeId[] = [];
  const edgeList = edges || [];
  for (let index = 0; index < edgeList.length; index += 1) {
    copiedEdges.push({
      orientation: edgeList[index].orientation,
      row: edgeList[index].row,
      column: edgeList[index].column
    });
  }

  return copiedEdges;
}

export function copyClaimedBoxes(boxes: RuntimeClaimedBox[] | undefined): RuntimeClaimedBox[] {
  const copiedBoxes: RuntimeClaimedBox[] = [];
  const boxList = boxes || [];
  for (let index = 0; index < boxList.length; index += 1) {
    copiedBoxes.push({
      row: boxList[index].row,
      column: boxList[index].column,
      claimedByPlayerId: boxList[index].claimedByPlayerId
    });
  }

  return copiedBoxes;
}

export function copyScores(scores: RuntimeScoreByPlayerId | undefined): RuntimeScoreByPlayerId {
  const copiedScores: RuntimeScoreByPlayerId = {};
  const playerIds = Object.keys(scores || {});
  for (let index = 0; index < playerIds.length; index += 1) {
    copiedScores[playerIds[index]] = (scores as RuntimeScoreByPlayerId)[playerIds[index]];
  }

  return copiedScores;
}
