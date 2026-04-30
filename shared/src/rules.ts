import type { GameResult, GameStatus, GridDimensions } from "./game";
import type { AcceptedMove, BoxId, ClaimedBox, EdgeId, MoveIntent, MoveRejectedCode } from "./move";
import type { PlayerId, PlayerSeat, ScoreByPlayerId } from "./player";
import type { GameSnapshot } from "./snapshot";

const DEFAULT_GRID: GridDimensions = {
  dotRows: 5,
  dotColumns: 5
};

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
  const grid = options.grid ?? DEFAULT_GRID;
  assertValidGrid(grid);

  const now = options.now ?? new Date().toISOString();
  const playerSeats = [...(options.playerSeats ?? [])].sort(bySeatIndex);
  const status = options.status ?? "waiting";
  const scores = initializeScores(playerSeats);

  return {
    gameId: options.gameId,
    grid: { ...grid },
    status,
    playerSeats: playerSeats.map((playerSeat) => ({ ...playerSeat })),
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

  const orderedSeats = [...snapshot.playerSeats].sort(bySeatIndex);
  const movingSeat = orderedSeats.find((seat) => seat.playerId === intent.playerId);

  if (!movingSeat) {
    return reject("player_not_seated", "Player is not seated in this game.", snapshot);
  }

  if (!snapshot.currentTurnPlayerId) {
    return reject("invalid_game_state", "Active game is missing a current turn player.", snapshot);
  }

  if (!orderedSeats.some((seat) => seat.playerId === snapshot.currentTurnPlayerId)) {
    return reject("invalid_game_state", "Current turn player is not seated in this game.", snapshot);
  }

  if (intent.playerId !== snapshot.currentTurnPlayerId) {
    return reject("not_player_turn", "It is not this player's turn.", snapshot);
  }

  if (!isEdgeInBounds(intent.edge, snapshot.grid)) {
    return reject("edge_out_of_bounds", "Edge is outside the grid bounds.", snapshot);
  }

  const drawnEdgeKeys = new Set(snapshot.drawnEdges.map(canonicalEdgeKey));
  const edgeKey = canonicalEdgeKey(intent.edge);

  if (drawnEdgeKeys.has(edgeKey)) {
    return reject("edge_already_drawn", "Edge has already been drawn.", snapshot);
  }

  const now = options.now ?? new Date().toISOString();
  const nextEdge = copyEdge(intent.edge);
  const nextDrawnEdges = [...snapshot.drawnEdges.map(copyEdge), nextEdge];
  const nextDrawnEdgeKeys = new Set(nextDrawnEdges.map(canonicalEdgeKey));
  const existingClaimedBoxKeys = new Set(snapshot.claimedBoxes.map(canonicalBoxKey));
  const completedBoxes = adjacentBoxesForEdge(intent.edge, snapshot.grid)
    .filter((box) => !existingClaimedBoxKeys.has(canonicalBoxKey(box)))
    .filter((box) => boxEdges(box).every((boxEdge) => nextDrawnEdgeKeys.has(canonicalEdgeKey(boxEdge))))
    .map((box) => ({ ...box, claimedByPlayerId: intent.playerId }));

  const nextScores: ScoreByPlayerId = { ...snapshot.scores };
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
    ...snapshot,
    status: completed ? "completed" : "active",
    currentTurnPlayerId: nextTurnPlayerId,
    drawnEdges: nextDrawnEdges,
    claimedBoxes: [...snapshot.claimedBoxes.map(copyClaimedBox), ...completedBoxes],
    scores: nextScores,
    moveCount,
    version: snapshot.version + 1,
    updatedAt: now,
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
  const scoreEntries = Object.entries(scores);
  const highestScore = Math.max(...scoreEntries.map(([, score]) => score));
  const winners = scoreEntries
    .filter(([, score]) => score === highestScore)
    .map(([playerId]) => playerId);
  const draw = winners.length !== 1;

  return {
    winnerPlayerId: draw ? undefined : winners[0],
    draw,
    finalScores: { ...scores },
    moveCount,
    completedAt
  };
}

function nextPlayerId(playerSeats: PlayerSeat[], currentPlayerId: PlayerId): PlayerId {
  const currentSeatIndex = playerSeats.findIndex((seat) => seat.playerId === currentPlayerId);
  const nextSeat = playerSeats[(currentSeatIndex + 1) % playerSeats.length];

  return nextSeat?.playerId ?? currentPlayerId;
}

function initializeScores(playerSeats: PlayerSeat[]): ScoreByPlayerId {
  return Object.fromEntries(playerSeats.map((playerSeat) => [playerSeat.playerId, 0]));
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
  if (!isPositiveGridSize(grid.dotRows) || !isPositiveGridSize(grid.dotColumns)) {
    throw new RangeError("Grid dimensions must be integer dot counts of at least 2.");
  }
}

function isPositiveGridSize(value: number): boolean {
  return Number.isInteger(value) && value >= 2;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function bySeatIndex(left: PlayerSeat, right: PlayerSeat): number {
  return left.seatIndex - right.seatIndex;
}

function copyEdge(edge: EdgeId): EdgeId {
  return { ...edge };
}

function copyClaimedBox(box: ClaimedBox): ClaimedBox {
  return { ...box };
}

function isBoxId(box: BoxId | undefined): box is BoxId {
  return box !== undefined;
}
