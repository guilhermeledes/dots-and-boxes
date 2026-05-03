import type {
  RuntimeApplyMoveResult,
  RuntimeAcceptedMove,
  RuntimeBoxId,
  RuntimeClaimedBox,
  RuntimeEdgeId,
  RuntimeGameResult,
  RuntimeGameSnapshot,
  RuntimeGameStatus,
  RuntimeGridDimensions,
  RuntimeMoveIntent,
  RuntimeMoveRejectedCode,
  RuntimeMoveRejectedResult,
  RuntimePlayerSeat,
  RuntimeScoreByPlayerId
} from "./runtime-types";

// SPEC_DEVIATION: The server runtime still duplicates the shared rules behavior here.
// Reason: this refactor is limited to runtime modernization and Storage Engine persistence;
// shared-rules consolidation is deferred until after the bundle pipeline is stable.
export function createRuntimeInitialSnapshot(
  gameId: string,
  grid: RuntimeGridDimensions,
  playerSeats: RuntimePlayerSeat[],
  status: RuntimeGameStatus,
  now: string
): RuntimeGameSnapshot {
  let orderedSeats = sortPlayerSeats(playerSeats);

  return {
    gameId: gameId,
    grid: { dotRows: grid.dotRows, dotColumns: grid.dotColumns },
    status: status,
    playerSeats: copyPlayerSeats(orderedSeats),
    currentTurnPlayerId: status === "active" && orderedSeats.length > 0 ? orderedSeats[0].playerId : undefined,
    drawnEdges: [],
    claimedBoxes: [],
    scores: initializeScores(orderedSeats),
    moveCount: 0,
    version: 0,
    createdAt: now,
    updatedAt: now,
    startedAt: status === "active" ? now : undefined
  };
}

export function applyRuntimeMove(
  snapshot: RuntimeGameSnapshot,
  intent: RuntimeMoveIntent,
  now: string
): RuntimeApplyMoveResult {
  if (intent.knownVersion !== snapshot.version) {
    return rejectRuntimeMove("stale_snapshot", "Move was submitted for a stale snapshot version.", snapshot);
  }

  if (snapshot.status !== "active") {
    return rejectRuntimeMove("game_not_active", "Game is not active.", snapshot);
  }

  let orderedSeats = sortPlayerSeats(snapshot.playerSeats);
  let movingSeat = findPlayerSeat(orderedSeats, intent.playerId);

  if (!movingSeat) {
    return rejectRuntimeMove("player_not_seated", "Player is not seated in this game.", snapshot);
  }

  if (!snapshot.currentTurnPlayerId) {
    return rejectRuntimeMove("invalid_game_state", "Active game is missing a current turn player.", snapshot);
  }

  if (!findPlayerSeat(orderedSeats, snapshot.currentTurnPlayerId)) {
    return rejectRuntimeMove("invalid_game_state", "Current turn player is not seated in this game.", snapshot);
  }

  if (intent.playerId !== snapshot.currentTurnPlayerId) {
    return rejectRuntimeMove("not_player_turn", "It is not this player's turn.", snapshot);
  }

  if (!isRuntimeEdgeInBounds(intent.edge, snapshot.grid)) {
    return rejectRuntimeMove("edge_out_of_bounds", "Edge is outside the grid bounds.", snapshot);
  }

  let drawnEdgeKeys = edgeKeyMap(snapshot.drawnEdges);
  let edgeKey = canonicalRuntimeEdgeKey(intent.edge);

  if (drawnEdgeKeys[edgeKey]) {
    return rejectRuntimeMove("edge_already_drawn", "Edge has already been drawn.", snapshot);
  }

  let nextEdge = copyEdge(intent.edge);
  let nextDrawnEdges = copyEdges(snapshot.drawnEdges);
  nextDrawnEdges.push(nextEdge);

  let nextDrawnEdgeKeys = edgeKeyMap(nextDrawnEdges);
  let existingClaimedBoxKeys = claimedBoxKeyMap(snapshot.claimedBoxes);
  let adjacentBoxes = adjacentRuntimeBoxesForEdge(intent.edge, snapshot.grid);
  let completedBoxes: RuntimeClaimedBox[] = [];

  for (let adjacentIndex = 0; adjacentIndex < adjacentBoxes.length; adjacentIndex += 1) {
    let adjacentBox = adjacentBoxes[adjacentIndex];
    if (existingClaimedBoxKeys[canonicalRuntimeBoxKey(adjacentBox)]) {
      continue;
    }

    if (boxIsComplete(adjacentBox, nextDrawnEdgeKeys)) {
      completedBoxes.push({
        row: adjacentBox.row,
        column: adjacentBox.column,
        claimedByPlayerId: intent.playerId
      });
    }
  }

  let nextScores = copyScores(snapshot.scores);
  for (let seatIndex = 0; seatIndex < orderedSeats.length; seatIndex += 1) {
    if (nextScores[orderedSeats[seatIndex].playerId] === undefined) {
      nextScores[orderedSeats[seatIndex].playerId] = 0;
    }
  }
  nextScores[intent.playerId] = (nextScores[intent.playerId] || 0) + completedBoxes.length;

  let moveCount = snapshot.moveCount + 1;
  let completed = nextDrawnEdges.length === totalRuntimeLegalEdgeCount(snapshot.grid);
  let nextTurnPlayerId = snapshot.currentTurnPlayerId;

  if (!completed) {
    nextTurnPlayerId = completedBoxes.length > 0 ? intent.playerId : nextRuntimePlayerId(orderedSeats, intent.playerId);
  }

  let nextSnapshot: RuntimeGameSnapshot = {
    gameId: snapshot.gameId,
    grid: { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns },
    status: completed ? "completed" : "active",
    playerSeats: copyPlayerSeats(snapshot.playerSeats),
    currentTurnPlayerId: nextTurnPlayerId,
    drawnEdges: nextDrawnEdges,
    claimedBoxes: copyClaimedBoxes(snapshot.claimedBoxes).concat(completedBoxes),
    scores: nextScores,
    moveCount: moveCount,
    version: snapshot.version + 1,
    createdAt: snapshot.createdAt,
    updatedAt: now,
    startedAt: snapshot.startedAt,
    completedAt: completed ? now : snapshot.completedAt
  };

  let acceptedMove: RuntimeAcceptedMove = {
    gameId: intent.gameId,
    sequence: moveCount,
    playerId: intent.playerId,
    edge: nextEdge,
    completedBoxes: copyBoxes(completedBoxes),
    createdAt: now
  };

  return {
    status: "accepted",
    snapshot: nextSnapshot,
    move: acceptedMove,
    completedBoxes: completedBoxes,
    gameResult: completed ? buildRuntimeGameResult(nextScores, moveCount, now) : undefined
  };
}

function rejectRuntimeMove(
  code: RuntimeMoveRejectedCode,
  reason: string,
  snapshot: RuntimeGameSnapshot
): RuntimeMoveRejectedResult {
  return {
    status: "rejected",
    code: code,
    reason: reason,
    snapshotVersion: snapshot.version
  };
}

function canonicalRuntimeEdgeKey(edge: RuntimeEdgeId): string {
  return edge.orientation + ":" + edge.row + ":" + edge.column;
}

function canonicalRuntimeBoxKey(box: RuntimeBoxId): string {
  return box.row + ":" + box.column;
}

function isRuntimeEdgeInBounds(edge: RuntimeEdgeId, grid: RuntimeGridDimensions): boolean {
  if (!isNonNegativeInteger(edge.row) || !isNonNegativeInteger(edge.column)) {
    return false;
  }

  if (edge.orientation === "horizontal") {
    return edge.row < grid.dotRows && edge.column < grid.dotColumns - 1;
  }

  if (edge.orientation === "vertical") {
    return edge.row < grid.dotRows - 1 && edge.column < grid.dotColumns;
  }

  return false;
}

function totalRuntimeLegalEdgeCount(grid: RuntimeGridDimensions): number {
  return grid.dotRows * (grid.dotColumns - 1) + (grid.dotRows - 1) * grid.dotColumns;
}

function adjacentRuntimeBoxesForEdge(edge: RuntimeEdgeId, grid: RuntimeGridDimensions): RuntimeBoxId[] {
  let boxes: RuntimeBoxId[] = [];

  if (edge.orientation === "horizontal") {
    if (edge.row > 0) {
      boxes.push({ row: edge.row - 1, column: edge.column });
    }
    if (edge.row < grid.dotRows - 1) {
      boxes.push({ row: edge.row, column: edge.column });
    }
  } else {
    if (edge.column > 0) {
      boxes.push({ row: edge.row, column: edge.column - 1 });
    }
    if (edge.column < grid.dotColumns - 1) {
      boxes.push({ row: edge.row, column: edge.column });
    }
  }

  return boxes;
}

function boxIsComplete(box: RuntimeBoxId, edgeKeys: { [key: string]: boolean }): boolean {
  let edges = runtimeBoxEdges(box);
  for (let index = 0; index < edges.length; index += 1) {
    if (!edgeKeys[canonicalRuntimeEdgeKey(edges[index])]) {
      return false;
    }
  }

  return true;
}

function runtimeBoxEdges(box: RuntimeBoxId): RuntimeEdgeId[] {
  return [
    { orientation: "horizontal", row: box.row, column: box.column },
    { orientation: "horizontal", row: box.row + 1, column: box.column },
    { orientation: "vertical", row: box.row, column: box.column },
    { orientation: "vertical", row: box.row, column: box.column + 1 }
  ];
}

function buildRuntimeGameResult(
  scores: RuntimeScoreByPlayerId,
  moveCount: number,
  completedAt: string
): RuntimeGameResult {
  let playerIds = Object.keys(scores);
  let highestScore = -1;
  let winners: string[] = [];

  for (let index = 0; index < playerIds.length; index += 1) {
    let playerId = playerIds[index];
    let score = scores[playerId];

    if (score > highestScore) {
      highestScore = score;
      winners = [playerId];
    } else if (score === highestScore) {
      winners.push(playerId);
    }
  }

  return {
    winnerPlayerId: winners.length === 1 ? winners[0] : undefined,
    draw: winners.length !== 1,
    finalScores: copyScores(scores),
    moveCount: moveCount,
    completedAt: completedAt,
    completionReason: "board_filled"
  };
}

function nextRuntimePlayerId(playerSeats: RuntimePlayerSeat[], currentPlayerId: string): string {
  for (let index = 0; index < playerSeats.length; index += 1) {
    if (playerSeats[index].playerId === currentPlayerId) {
      return playerSeats[(index + 1) % playerSeats.length].playerId;
    }
  }

  return currentPlayerId;
}

function initializeScores(playerSeats: RuntimePlayerSeat[]): RuntimeScoreByPlayerId {
  let scores: RuntimeScoreByPlayerId = {};
  for (let index = 0; index < playerSeats.length; index += 1) {
    scores[playerSeats[index].playerId] = 0;
  }

  return scores;
}

function sortPlayerSeats(playerSeats: RuntimePlayerSeat[] | undefined): RuntimePlayerSeat[] {
  let seats = copyPlayerSeats(playerSeats);
  seats.sort(function (left, right) {
    return left.seatIndex - right.seatIndex;
  });
  return seats;
}

function findPlayerSeat(playerSeats: RuntimePlayerSeat[], playerId: string): RuntimePlayerSeat | null {
  for (let index = 0; index < playerSeats.length; index += 1) {
    if (playerSeats[index].playerId === playerId) {
      return playerSeats[index];
    }
  }

  return null;
}

function edgeKeyMap(edges: RuntimeEdgeId[] | undefined): { [key: string]: boolean } {
  let edgeKeys: { [key: string]: boolean } = {};
  let edgeList = edges || [];
  for (let index = 0; index < edgeList.length; index += 1) {
    edgeKeys[canonicalRuntimeEdgeKey(edgeList[index])] = true;
  }

  return edgeKeys;
}

function claimedBoxKeyMap(boxes: RuntimeClaimedBox[] | undefined): { [key: string]: boolean } {
  let boxKeys: { [key: string]: boolean } = {};
  let boxList = boxes || [];
  for (let index = 0; index < boxList.length; index += 1) {
    boxKeys[canonicalRuntimeBoxKey(boxList[index])] = true;
  }

  return boxKeys;
}

function copyPlayerSeats(playerSeats: RuntimePlayerSeat[] | undefined): RuntimePlayerSeat[] {
  let seats: RuntimePlayerSeat[] = [];
  let seatList = playerSeats || [];
  for (let index = 0; index < seatList.length; index += 1) {
    let seat = seatList[index];
    seats.push({
      playerId: seat.playerId,
      seatIndex: seat.seatIndex,
      displayName: seat.displayName,
      connectionStatus: seat.connectionStatus,
      joinedAt: seat.joinedAt,
      lastSeenAt: seat.lastSeenAt
    });
  }

  return seats;
}

export function copyEdges(edges: RuntimeEdgeId[] | undefined): RuntimeEdgeId[] {
  let copiedEdges: RuntimeEdgeId[] = [];
  let edgeList = edges || [];
  for (let index = 0; index < edgeList.length; index += 1) {
    copiedEdges.push(copyEdge(edgeList[index]));
  }

  return copiedEdges;
}

function copyEdge(edge: RuntimeEdgeId): RuntimeEdgeId {
  return { orientation: edge.orientation, row: edge.row, column: edge.column };
}

export function copyClaimedBoxes(boxes: RuntimeClaimedBox[] | undefined): RuntimeClaimedBox[] {
  let copiedBoxes: RuntimeClaimedBox[] = [];
  let boxList = boxes || [];
  for (let index = 0; index < boxList.length; index += 1) {
    copiedBoxes.push({
      row: boxList[index].row,
      column: boxList[index].column,
      claimedByPlayerId: boxList[index].claimedByPlayerId
    });
  }

  return copiedBoxes;
}

function copyBoxes(boxes: RuntimeBoxId[]): RuntimeBoxId[] {
  let copiedBoxes: RuntimeBoxId[] = [];
  for (let index = 0; index < boxes.length; index += 1) {
    copiedBoxes.push({ row: boxes[index].row, column: boxes[index].column });
  }

  return copiedBoxes;
}

export function copyScores(scores: RuntimeScoreByPlayerId | undefined): RuntimeScoreByPlayerId {
  let copiedScores: RuntimeScoreByPlayerId = {};
  let playerIds = Object.keys(scores || {});
  for (let index = 0; index < playerIds.length; index += 1) {
    copiedScores[playerIds[index]] = (scores as RuntimeScoreByPlayerId)[playerIds[index]];
  }

  return copiedScores;
}

function isNonNegativeInteger(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= 0;
}
