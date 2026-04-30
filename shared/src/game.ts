import type { PlayerId, ScoreByPlayerId } from "./player";

export type GameId = string;

export type GameStatus = "waiting" | "active" | "completed";

export interface GridDimensions {
  dotRows: number;
  dotColumns: number;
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
}
