import { useState } from "react";
import type { GameId, GridDimensions, NakamaMatchId, PlayerId } from "shared";
import { MAX_GRID_DOTS, MIN_GRID_DOTS, isSupportedGridDimensions } from "shared";
import type { AppNotice, CurrentGame, LobbyLists, ViewMode } from "../app/types";
import type { EnterGameContext, NakamaGameplayClient, PlayerSessionContext } from "../nakama";
import { toErrorMessage } from "../utils/errors";
import { useLobbyRefreshScheduler } from "./useLobbyRefreshScheduler";

const EMPTY_LOBBY_LISTS: LobbyLists = { openGames: [], myGames: [] };

export function useLobbyController({
  client,
  player,
  currentGame,
  setView,
  setNotice,
  setBusyLabel,
  enterGame,
  clearCurrentGame
}: {
  client: NakamaGameplayClient;
  player: PlayerSessionContext | null;
  currentGame: CurrentGame | null;
  setView: (view: ViewMode) => void;
  setNotice: (notice: AppNotice | null) => void;
  setBusyLabel: (label: string | null) => void;
  enterGame: (game: EnterGameContext, activePlayer: PlayerSessionContext) => Promise<void>;
  clearCurrentGame: () => void;
}) {
  const [lobbyLists, setLobbyLists] = useState<LobbyLists>(EMPTY_LOBBY_LISTS);
  const scheduler = useLobbyRefreshScheduler({
    refresh: (playerId) => client.listGames(playerId),
    onRefresh: setLobbyLists
  });

  async function refreshGames(
    playerId = player?.playerId,
    options: { silent?: boolean } = {}
  ): Promise<LobbyLists> {
    if (!playerId) {
      return EMPTY_LOBBY_LISTS;
    }

    try {
      if (!options.silent) {
        setBusyLabel("Refreshing lobby");
      }
      const nextLists = await client.listGames(playerId);
      setLobbyLists(nextLists);
      return nextLists;
    } catch (error) {
      if (!options.silent) {
        setNotice({ tone: "error", message: toErrorMessage(error) });
      }
      return EMPTY_LOBBY_LISTS;
    } finally {
      if (!options.silent) {
        setBusyLabel(null);
      }
    }
  }

  async function connectLobbyForPlayer(activePlayer: PlayerSessionContext) {
    scheduler.cancelScheduledLobbyRefresh();
    await client.connectLobby({
      onEvent: () => {
        scheduler.scheduleLobbyRefresh(activePlayer.playerId);
      },
      onDisconnect: () => undefined,
      onError: (message) => setNotice({ tone: "error", message })
    });
  }

  async function createGame(grid: GridDimensions) {
    if (!player) {
      return;
    }

    if (!isSupportedGridDimensions(grid)) {
      setNotice({ tone: "error", message: `Grid must be between ${MIN_GRID_DOTS} and ${MAX_GRID_DOTS} dots.` });
      return;
    }

    try {
      setBusyLabel("Creating game");
      const game = await client.createGame(player.playerId, grid);
      await enterGame(game, player);
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  async function joinGame(gameId: GameId) {
    if (!player) {
      return;
    }

    try {
      setBusyLabel("Joining game");
      const game = await client.joinGame(gameId, player.playerId);
      await enterGame(game, player);
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  async function rejoinGame(gameId: GameId, matchId?: NakamaMatchId) {
    if (!player) {
      return;
    }

    try {
      setBusyLabel("Rejoining game");
      const game = await client.rejoinGame(gameId, player.playerId, matchId);
      await enterGame(game, player);
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  async function cancelGame(gameId: GameId) {
    if (!player) {
      return;
    }

    try {
      setBusyLabel("Canceling room");
      await client.cancelGame(gameId, player.playerId);
      setNotice({ tone: "success", message: "Room canceled." });
      let returnedToLobby = false;
      if (currentGame?.gameId === gameId) {
        clearCurrentGame();
        setView("lobby");
        returnedToLobby = true;
      }
      await refreshGames(player.playerId);
      if (returnedToLobby) {
        await connectLobbyForPlayer(player);
      }
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  return {
    lobbyLists,
    refreshGames,
    connectLobbyForPlayer,
    createGame,
    joinGame,
    rejoinGame,
    cancelGame,
    cancelScheduledLobbyRefresh: scheduler.cancelScheduledLobbyRefresh
  };
}
