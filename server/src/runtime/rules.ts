import {
  applyMove,
  createInitialSnapshot
} from "shared";
import type {
  ApplyMoveResult,
  ClaimedBox,
  EdgeId,
  GameSnapshot,
  GameStatus,
  GridDimensions,
  MoveIntent,
  PlayerSeat,
  ScoreByPlayerId
} from "shared";

export function createRuntimeInitialSnapshot(
  gameId: string,
  grid: GridDimensions,
  playerSeats: PlayerSeat[],
  status: GameStatus,
  now: string
): GameSnapshot {
  return createInitialSnapshot({
    gameId,
    grid,
    playerSeats,
    status: status === "active" ? "active" : "waiting",
    now
  }) as GameSnapshot;
}

export function applyRuntimeMove(
  snapshot: GameSnapshot,
  intent: MoveIntent,
  now: string
): ApplyMoveResult {
  return applyMove(snapshot, intent, { now }) as ApplyMoveResult;
}

export function copyEdges(edges: EdgeId[] | undefined): EdgeId[] {
  const copiedEdges: EdgeId[] = [];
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

export function copyClaimedBoxes(boxes: ClaimedBox[] | undefined): ClaimedBox[] {
  const copiedBoxes: ClaimedBox[] = [];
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

export function copyScores(scores: ScoreByPlayerId | undefined): ScoreByPlayerId {
  const copiedScores: ScoreByPlayerId = {};
  const playerIds = Object.keys(scores || {});
  for (let index = 0; index < playerIds.length; index += 1) {
    copiedScores[playerIds[index]] = (scores as ScoreByPlayerId)[playerIds[index]];
  }

  return copiedScores;
}
