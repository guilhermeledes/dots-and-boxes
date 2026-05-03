import type { GameId, LobbyGameSummary, NakamaMatchId } from "shared";

export type ViewMode = "session" | "lobby" | "game";
export type ConnectionState = "offline" | "connecting" | "connected" | "disconnected";

export interface CurrentGame {
  gameId: GameId;
  matchId: NakamaMatchId;
}

export interface AppNotice {
  tone: "info" | "error" | "success";
  message: string;
}

export interface LobbyLists {
  openGames: LobbyGameSummary[];
  myGames: LobbyGameSummary[];
}
