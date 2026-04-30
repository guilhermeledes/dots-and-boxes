import type { GameSnapshot } from "shared";

export type RuntimeBootstrapSnapshot = Pick<
  GameSnapshot,
  "grid" | "status" | "moveCount" | "version"
>;
