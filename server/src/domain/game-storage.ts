import type {
  AcceptedMove,
  GameResult,
  GameSnapshot,
  GameStatus,
  GridDimensions,
  PlayerSeat,
  ScoreByPlayerId
} from "shared";

export interface GameStorageValue {
  gameId: string;
  status: GameStatus;
  grid: GridDimensions;
  playerSeats: PlayerSeat[];
  scores: ScoreByPlayerId;
  snapshot: GameSnapshot;
  moves: AcceptedMove[];
  currentMatchId?: string;
  outcome?: GameResult;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface GameStorageRecord {
  value: GameStorageValue;
  version?: string;
}
