import type { GameResult, GameStatus, GridDimensions } from "./game";
import { DEFAULT_GRID_DIMENSIONS, isSupportedGridDimensions } from "./game";
import type { AcceptedMove, BoxId, ClaimedBox, EdgeId, MoveIntent, MoveRejectedCode } from "./move";
import type { PlayerId, PlayerSeat, ScoreByPlayerId } from "./player";
import type { GameSnapshot } from "./snapshot";

export interface CreateInitialSnapshotOptions {
  gameId: string;
  grid?: GridDimensions;
  playerSeats?: PlayerSeat[];
  status?: Extract<GameStatus, "waiting" | "active">;
  now?: string;
}

export interface ApplyMoveOptions {
  now?: string;
}

export interface MoveAcceptedResult {
  status: "accepted";
  snapshot: GameSnapshot;
  move: AcceptedMove;
  completedBoxes: ClaimedBox[];
  gameResult?: GameResult;
}

export interface MoveRejectedResult {
  status: "rejected";
  code: MoveRejectedCode;
  reason: string;
  snapshotVersion: number;
}

export type ApplyMoveResult = MoveAcceptedResult | MoveRejectedResult;

export function createInitialSnapshot(options: CreateInitialSnapshotOptions): GameSnapshot {
  const grid = options.grid ?? DEFAULT_GRID_DIMENSIONS;
  assertValidGrid(grid);

  const now = options.now ?? new Date().toISOString();
  const playerSeats = copyPlayerSeats(options.playerSeats ?? []);
  const status = options.status ?? "waiting";
  const scores = initializeScores(playerSeats);

  return {
    gameId: options.gameId,
    grid: { dotRows: grid.dotRows, dotColumns: grid.dotColumns },
    status,
    playerSeats: copyPlayerSeats(playerSeats),
    currentTurnPlayerId: status === "active" ? playerSeats[0]?.playerId : undefined,
    drawnEdges: [],
    claimedBoxes: [],
    scores,
    moveCount: 0,
    version: 0,
    createdAt: now,
    updatedAt: now,
    startedAt: status === "active" ? now : undefined
  };
}

export function applyMove(
  snapshot: GameSnapshot,
  intent: MoveIntent,
  options: ApplyMoveOptions = {}
): ApplyMoveResult {
  if (intent.knownVersion !== snapshot.version) {
    return reject("stale_snapshot", "Move was submitted for a stale snapshot version.", snapshot);
  }

  if (snapshot.status !== "active") {
    return reject("game_not_active", "Game is not active.", snapshot);
  }

  const orderedSeats = copyPlayerSeats(snapshot.playerSeats);
  const movingSeat = findPlayerSeat(orderedSeats, intent.playerId);

  if (!movingSeat) {
    return reject("player_not_seated", "Player is not seated in this game.", snapshot);
  }

  if (!snapshot.currentTurnPlayerId) {
    return reject("invalid_game_state", "Active game is missing a current turn player.", snapshot);
  }

  if (!findPlayerSeat(orderedSeats, snapshot.currentTurnPlayerId)) {
    return reject("invalid_game_state", "Current turn player is not seated in this game.", snapshot);
  }

  if (intent.playerId !== snapshot.currentTurnPlayerId) {
    return reject("not_player_turn", "It is not this player's turn.", snapshot);
  }

  if (!isEdgeInBounds(intent.edge, snapshot.grid)) {
    return reject("edge_out_of_bounds", "Edge is outside the grid bounds.", snapshot);
  }

  const drawnEdgeKeys = edgeKeyMap(snapshot.drawnEdges);
  const edgeKey = canonicalEdgeKey(intent.edge);

  if (drawnEdgeKeys[edgeKey]) {
    return reject("edge_already_drawn", "Edge has already been drawn.", snapshot);
  }

  const now = options.now ?? new Date().toISOString();
  const nextEdge = copyEdge(intent.edge);
  const nextDrawnEdges = snapshot.drawnEdges.map(copyEdge).concat([nextEdge]);
  const nextDrawnEdgeKeys = edgeKeyMap(nextDrawnEdges);
  const existingClaimedBoxKeys = boxKeyMap(snapshot.claimedBoxes);
  const completedBoxes = adjacentBoxesForEdge(intent.edge, snapshot.grid)
    .filter((box) => !existingClaimedBoxKeys[canonicalBoxKey(box)])
    .filter((box) => boxEdges(box).every((boxEdge) => Boolean(nextDrawnEdgeKeys[canonicalEdgeKey(boxEdge)])))
    .map((box) => ({ row: box.row, column: box.column, claimedByPlayerId: intent.playerId }));

  const nextScores: ScoreByPlayerId = copyScores(snapshot.scores);
  for (const playerSeat of orderedSeats) {
    nextScores[playerSeat.playerId] ??= 0;
  }
  nextScores[intent.playerId] = (nextScores[intent.playerId] ?? 0) + completedBoxes.length;

  const moveCount = snapshot.moveCount + 1;
  const completed = nextDrawnEdges.length === totalLegalEdgeCount(snapshot.grid);
  const nextTurnPlayerId = completed
    ? snapshot.currentTurnPlayerId
    : completedBoxes.length > 0
      ? intent.playerId
      : nextPlayerId(orderedSeats, intent.playerId);
  const gameResult = completed ? buildGameResult(nextScores, moveCount, now) : undefined;

  const nextSnapshot: GameSnapshot = {
    gameId: snapshot.gameId,
    grid: { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns },
    status: completed ? "completed" : "active",
    playerSeats: copyPlayerSeats(snapshot.playerSeats),
    currentTurnPlayerId: nextTurnPlayerId,
    drawnEdges: nextDrawnEdges,
    claimedBoxes: snapshot.claimedBoxes.map(copyClaimedBox).concat(completedBoxes),
    scores: nextScores,
    moveCount,
    version: snapshot.version + 1,
    createdAt: snapshot.createdAt,
    updatedAt: now,
    startedAt: snapshot.startedAt,
    completedAt: completed ? now : snapshot.completedAt
  };

  const acceptedMove: AcceptedMove = {
    gameId: intent.gameId,
    sequence: moveCount,
    playerId: intent.playerId,
    edge: nextEdge,
    completedBoxes: completedBoxes.map(({ row, column }) => ({ row, column })),
    createdAt: now
  };

  return {
    status: "accepted",
    snapshot: nextSnapshot,
    move: acceptedMove,
    completedBoxes,
    gameResult
  };
}

export function canonicalEdgeKey(edge: EdgeId): string {
  return `${edge.orientation}:${edge.row}:${edge.column}`;
}

export function canonicalBoxKey(box: BoxId): string {
  return `${box.row}:${box.column}`;
}

export function isEdgeInBounds(edge: EdgeId, grid: GridDimensions): boolean {
  if (!isNonNegativeInteger(edge.row) || !isNonNegativeInteger(edge.column)) {
    return false;
  }

  if (edge.orientation === "horizontal") {
    return edge.row < grid.dotRows && edge.column < grid.dotColumns - 1;
  }

  return edge.row < grid.dotRows - 1 && edge.column < grid.dotColumns;
}

export function totalLegalEdgeCount(grid: GridDimensions): number {
  assertValidGrid(grid);
  return grid.dotRows * (grid.dotColumns - 1) + (grid.dotRows - 1) * grid.dotColumns;
}

function adjacentBoxesForEdge(edge: EdgeId, grid: GridDimensions): BoxId[] {
  if (edge.orientation === "horizontal") {
    return [
      edge.row > 0 ? { row: edge.row - 1, column: edge.column } : undefined,
      edge.row < grid.dotRows - 1 ? { row: edge.row, column: edge.column } : undefined
    ].filter(isBoxId);
  }

  return [
    edge.column > 0 ? { row: edge.row, column: edge.column - 1 } : undefined,
    edge.column < grid.dotColumns - 1 ? { row: edge.row, column: edge.column } : undefined
  ].filter(isBoxId);
}

function boxEdges(box: BoxId): EdgeId[] {
  return [
    { orientation: "horizontal", row: box.row, column: box.column },
    { orientation: "horizontal", row: box.row + 1, column: box.column },
    { orientation: "vertical", row: box.row, column: box.column },
    { orientation: "vertical", row: box.row, column: box.column + 1 }
  ];
}

function buildGameResult(scores: ScoreByPlayerId, moveCount: number, completedAt: string): GameResult {
  const playerIds = Object.keys(scores);
  let highestScore = -1;
  let winners: string[] = [];

  for (let index = 0; index < playerIds.length; index += 1) {
    const playerId = playerIds[index];
    const score = scores[playerId];

    if (score > highestScore) {
      highestScore = score;
      winners = [playerId];
    } else if (score === highestScore) {
      winners.push(playerId);
    }
  }

  const draw = winners.length !== 1;

  return {
    winnerPlayerId: draw ? undefined : winners[0],
    draw,
    finalScores: copyScores(scores),
    moveCount,
    completedAt,
    completionReason: "board_filled"
  };
}

function nextPlayerId(playerSeats: PlayerSeat[], currentPlayerId: PlayerId): PlayerId {
  const currentSeatIndex = findPlayerSeatIndex(playerSeats, currentPlayerId);
  const nextSeat = playerSeats[(currentSeatIndex + 1) % playerSeats.length];

  return nextSeat?.playerId ?? currentPlayerId;
}

function initializeScores(playerSeats: PlayerSeat[]): ScoreByPlayerId {
  const scores: ScoreByPlayerId = {};
  for (let index = 0; index < playerSeats.length; index += 1) {
    scores[playerSeats[index].playerId] = 0;
  }

  return scores;
}

function copyScores(scores: ScoreByPlayerId): ScoreByPlayerId {
  const copiedScores: ScoreByPlayerId = {};
  const playerIds = Object.keys(scores);
  for (let index = 0; index < playerIds.length; index += 1) {
    copiedScores[playerIds[index]] = scores[playerIds[index]];
  }

  return copiedScores;
}

function copyPlayerSeats(playerSeats: PlayerSeat[]): PlayerSeat[] {
  const copiedSeats: PlayerSeat[] = [];
  for (let index = 0; index < playerSeats.length; index += 1) {
    copiedSeats.push({
      playerId: playerSeats[index].playerId,
      seatIndex: playerSeats[index].seatIndex,
      displayName: playerSeats[index].displayName,
      connectionStatus: playerSeats[index].connectionStatus,
      joinedAt: playerSeats[index].joinedAt,
      lastSeenAt: playerSeats[index].lastSeenAt
    });
  }

  copiedSeats.sort(bySeatIndex);
  return copiedSeats;
}

function findPlayerSeat(playerSeats: PlayerSeat[], playerId: PlayerId): PlayerSeat | null {
  for (let index = 0; index < playerSeats.length; index += 1) {
    if (playerSeats[index].playerId === playerId) {
      return playerSeats[index];
    }
  }

  return null;
}

function findPlayerSeatIndex(playerSeats: PlayerSeat[], playerId: PlayerId): number {
  for (let index = 0; index < playerSeats.length; index += 1) {
    if (playerSeats[index].playerId === playerId) {
      return index;
    }
  }

  return -1;
}

function reject(
  code: MoveRejectedCode,
  reason: string,
  snapshot: GameSnapshot
): MoveRejectedResult {
  return {
    status: "rejected",
    code,
    reason,
    snapshotVersion: snapshot.version
  };
}

function assertValidGrid(grid: GridDimensions): void {
  if (!isSupportedGridDimensions(grid)) {
    throw new RangeError("Grid dimensions must be integer dot counts between 2 and 8.");
  }
}

function isNonNegativeInteger(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= 0;
}

function edgeKeyMap(edges: EdgeId[]): { [key: string]: boolean } {
  const edgeKeys: { [key: string]: boolean } = {};
  for (let index = 0; index < edges.length; index += 1) {
    edgeKeys[canonicalEdgeKey(edges[index])] = true;
  }

  return edgeKeys;
}

function boxKeyMap(boxes: BoxId[]): { [key: string]: boolean } {
  const boxKeys: { [key: string]: boolean } = {};
  for (let index = 0; index < boxes.length; index += 1) {
    boxKeys[canonicalBoxKey(boxes[index])] = true;
  }

  return boxKeys;
}

function bySeatIndex(left: PlayerSeat, right: PlayerSeat): number {
  return left.seatIndex - right.seatIndex;
}

function copyEdge(edge: EdgeId): EdgeId {
  return { orientation: edge.orientation, row: edge.row, column: edge.column };
}

function copyClaimedBox(box: ClaimedBox): ClaimedBox {
  return {
    row: box.row,
    column: box.column,
    claimedByPlayerId: box.claimedByPlayerId
  };
}

function isBoxId(box: BoxId | undefined): box is BoxId {
  return box !== undefined;
}
