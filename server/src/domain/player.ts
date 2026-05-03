import type { Player } from "shared";

export interface PlayerRecord extends Player {
  nakamaUserId: string;
  createdAt: string;
  lastSeenAt: string;
}
