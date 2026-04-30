import type { GameId, GameStatus, GameTimestamps, GridDimensions } from "./game";
import type { ClaimedBox, EdgeId } from "./move";
import type { PlayerId, PlayerSeat, ScoreByPlayerId } from "./player";

export interface GameSnapshot extends GameTimestamps {
  gameId: GameId;
  grid: GridDimensions;
  status: GameStatus;
  playerSeats: PlayerSeat[];
  currentTurnPlayerId?: PlayerId;
  drawnEdges: EdgeId[];
  claimedBoxes: ClaimedBox[];
  scores: ScoreByPlayerId;
  moveCount: number;
  version: number;
}

export type SnapshotReason =
  | "joined"
  | "move_accepted"
  | "reconnected"
  | "recovered"
  | "completed";
