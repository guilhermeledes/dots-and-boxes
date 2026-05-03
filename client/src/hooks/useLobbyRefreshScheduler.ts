import { useRef } from "react";
import type { PlayerId } from "shared";
import type { LobbyLists } from "../app/types";

const LOBBY_REFRESH_COALESCE_MS = 500;
const LOBBY_REFRESH_JITTER_MS = 250;

interface LobbyRefreshSchedulerState {
  timerId: number | null;
  inFlight: boolean;
  refreshRequestedDuringFlight: boolean;
  generation: number;
}

export function useLobbyRefreshScheduler({
  refresh,
  onRefresh
}: {
  refresh: (playerId: PlayerId) => Promise<LobbyLists>;
  onRefresh: (lists: LobbyLists) => void;
}) {
  const schedulerRef = useRef<LobbyRefreshSchedulerState>({
    timerId: null,
    inFlight: false,
    refreshRequestedDuringFlight: false,
    generation: 0
  });

  function cancelScheduledLobbyRefresh() {
    const scheduler = schedulerRef.current;

    if (scheduler.timerId !== null) {
      window.clearTimeout(scheduler.timerId);
    }

    scheduler.timerId = null;
    scheduler.inFlight = false;
    scheduler.refreshRequestedDuringFlight = false;
    scheduler.generation += 1;
  }

  function scheduleLobbyRefresh(playerId: PlayerId) {
    const scheduler = schedulerRef.current;

    if (scheduler.inFlight) {
      scheduler.refreshRequestedDuringFlight = true;
      return;
    }

    if (scheduler.timerId !== null) {
      return;
    }

    const generation = scheduler.generation;
    const delayMs = LOBBY_REFRESH_COALESCE_MS + Math.floor(Math.random() * (LOBBY_REFRESH_JITTER_MS + 1));

    scheduler.timerId = window.setTimeout(() => {
      scheduler.timerId = null;

      if (schedulerRef.current.generation !== generation) {
        return;
      }

      void runScheduledLobbyRefresh(playerId, generation);
    }, delayMs);
  }

  async function runScheduledLobbyRefresh(playerId: PlayerId, generation: number) {
    const scheduler = schedulerRef.current;

    if (scheduler.inFlight) {
      scheduler.refreshRequestedDuringFlight = true;
      return;
    }

    scheduler.inFlight = true;
    scheduler.refreshRequestedDuringFlight = false;

    try {
      const nextLists = await refresh(playerId);

      if (schedulerRef.current.generation === generation) {
        onRefresh(nextLists);
      }
    } catch {
      // Silent stream-triggered refreshes keep the currently rendered lobby lists.
    } finally {
      if (schedulerRef.current.generation !== generation) {
        return;
      }

      scheduler.inFlight = false;

      if (scheduler.refreshRequestedDuringFlight) {
        scheduler.refreshRequestedDuringFlight = false;
        scheduleLobbyRefresh(playerId);
      }
    }
  }

  return {
    cancelScheduledLobbyRefresh,
    scheduleLobbyRefresh
  };
}
