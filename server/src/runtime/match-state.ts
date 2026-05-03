import type { GameSnapshot } from "shared";

export interface PersistentMatchState extends nkruntime.MatchState {
  gameId: string;
  snapshot: GameSnapshot;
}
