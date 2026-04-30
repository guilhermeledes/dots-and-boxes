export type PlayerId = string;

export type PlayerConnectionStatus = "connected" | "disconnected";

export interface Player {
  id: PlayerId;
  displayName: string;
}

export interface PlayerSeat {
  playerId: PlayerId;
  seatIndex: number;
  displayName: string;
  connectionStatus: PlayerConnectionStatus;
  joinedAt: string;
  lastSeenAt?: string;
}

export type ScoreByPlayerId = Record<PlayerId, number>;
