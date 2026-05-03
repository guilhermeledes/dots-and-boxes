import { useEffect, useState } from "react";
import type { PlayerId } from "shared";
import type { AppNotice, LobbyLists, ViewMode } from "../app/types";
import type { NakamaGameplayClient, PlayerSessionContext } from "../nakama";
import { loadStoredContext } from "../storage";
import { toErrorMessage } from "../utils/errors";

export function useSessionController({
  client,
  setView,
  setNotice,
  setBusyLabel,
  refreshGames,
  connectLobbyForPlayer,
  cancelScheduledLobbyRefresh
}: {
  client: NakamaGameplayClient;
  setView: (view: ViewMode) => void;
  setNotice: (notice: AppNotice | null) => void;
  setBusyLabel: (label: string | null) => void;
  refreshGames: (playerId?: PlayerId, options?: { silent?: boolean }) => Promise<LobbyLists>;
  connectLobbyForPlayer: (player: PlayerSessionContext) => Promise<void>;
  cancelScheduledLobbyRefresh: () => void;
}) {
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [player, setPlayer] = useState<PlayerSessionContext | null>(null);

  useEffect(() => {
    const stored = loadStoredContext();

    if (!stored) {
      return;
    }

    setDisplayNameInput(stored.displayName);

    void (async () => {
      try {
        setBusyLabel("Restoring session");
        const restored = await client.restoreSession(stored);

        if (!restored) {
          setView("session");
          setNotice({
            tone: "error",
            message: "Stored session expired. Enter your name to start again."
          });
          return;
        }

        setPlayer(restored);

        setView("lobby");
        const lists = await refreshGames(restored.playerId);
        await connectLobbyForPlayer(restored);
        if (lists.myGames.length > 0) {
          setNotice({
            tone: "info",
            message: `${lists.myGames.length} saved game${lists.myGames.length === 1 ? "" : "s"} can be rejoined.`
          });
        }
      } catch (error) {
        setView("lobby");
        setNotice({ tone: "error", message: toErrorMessage(error) });
      } finally {
        setBusyLabel(null);
      }
    })();

    return () => {
      cancelScheduledLobbyRefresh();
      client.disconnectRealtime();
      void client.disconnectLobby();
    };
  }, [client]);

  async function authenticate(displayName: string) {
    const trimmedName = displayName.trim();

    if (!trimmedName) {
      setNotice({ tone: "error", message: "Enter a display name." });
      return;
    }

    try {
      setBusyLabel("Starting session");
      const stored = loadStoredContext();
      const nextPlayer = await client.authenticate(trimmedName, stored?.deviceId);

      setPlayer(nextPlayer);
      setDisplayNameInput(nextPlayer.displayName);
      setView("lobby");
      setNotice(null);
      await refreshGames(nextPlayer.playerId);
      await connectLobbyForPlayer(nextPlayer);
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  return {
    displayNameInput,
    setDisplayNameInput,
    player,
    setPlayer,
    authenticate
  };
}
