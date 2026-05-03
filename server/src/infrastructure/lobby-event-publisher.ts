import type { LobbyEventPublisher } from "../domain/contracts";
import type {
  RuntimeGameStatus,
  RuntimeLobbyEventReason,
  RuntimeJsonMap
} from "../runtime/types";
import {
  LOBBY_STREAM_LABEL,
  LOBBY_STREAM_MODE
} from "../runtime/types";
import { stringifyJson } from "../runtime/json";

const LOBBY_STREAM: nkruntime.Stream = {
  mode: LOBBY_STREAM_MODE,
  label: LOBBY_STREAM_LABEL
};

export class NakamaLobbyEventPublisher implements LobbyEventPublisher {
  constructor(private readonly nk: Nakama) {}

  publish(reason: RuntimeLobbyEventReason, gameId: string, status: RuntimeGameStatus): void {
    const event: RuntimeJsonMap = {
      type: "lobby_realtime_event",
      reason,
      gameId,
      status,
      occurredAt: new Date().toISOString()
    };

    this.nk.streamSend(LOBBY_STREAM, stringifyJson(event));
  }
}
