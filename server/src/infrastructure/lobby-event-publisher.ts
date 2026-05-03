import type { LobbyEventPublisher } from "../domain/contracts";
import type { GameStatus, LobbyRealtimeEventReason } from "shared";
import type { JsonMap } from "../runtime/json";
import {
  LOBBY_STREAM_LABEL,
  LOBBY_STREAM_MODE
} from "../runtime/constants";
import { stringifyJson } from "../runtime/json";

const LOBBY_STREAM: nkruntime.Stream = {
  mode: LOBBY_STREAM_MODE,
  label: LOBBY_STREAM_LABEL
};

export class NakamaLobbyEventPublisher implements LobbyEventPublisher {
  constructor(private readonly nk: Nakama) {}

  publish(reason: LobbyRealtimeEventReason, gameId: string, status: GameStatus): void {
    const event: JsonMap = {
      type: "lobby_realtime_event",
      reason,
      gameId,
      status,
      occurredAt: new Date().toISOString()
    };

    this.nk.streamSend(LOBBY_STREAM, stringifyJson(event));
  }
}
