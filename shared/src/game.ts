import type { PlayerId, ScoreByPlayerId } from "./player";

export type GameId = string;

export type GameStatus = "waiting" | "active" | "completed" | "canceled";
export type GameCompletionReason = "board_filled" | "forfeit";

export interface GridDimensions {
  dotRows: number;
  dotColumns: number;
}

export const DEFAULT_GRID_DIMENSIONS: GridDimensions = {
  dotRows: 5,
  dotColumns: 5
};

export const MIN_GRID_DOTS = 2;
export const MAX_GRID_DOTS = 8;

export function isSupportedGridSize(value: number): boolean {
  return isFinite(value) && Math.floor(value) === value && value >= MIN_GRID_DOTS && value <= MAX_GRID_DOTS;
}

export function isSupportedGridDimensions(grid: GridDimensions): boolean {
  return isSupportedGridSize(grid.dotRows) && isSupportedGridSize(grid.dotColumns);
}

export interface GameTimestamps {
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface GameResult {
  winnerPlayerId?: PlayerId;
  draw: boolean;
  finalScores: ScoreByPlayerId;
  moveCount: number;
  completedAt: string;
  completionReason: GameCompletionReason;
  forfeitedPlayerId?: PlayerId;
}
