import { useState } from "react";
import type {
  EdgeId,
  GameSnapshot,
  MoveRejectedMessage,
  RealtimeMessage,
  ServerRealtimeOpcode
} from "shared";
import { REALTIME_OPCODES } from "shared";
import type { AppNotice, ConnectionState, CurrentGame, ViewMode } from "../app/types";
import type { EnterGameContext, NakamaGameplayClient, PlayerSessionContext } from "../nakama";
import { clearStoredGameContext, saveStoredContext } from "../storage";
import { toErrorMessage } from "../utils/errors";
import { finalResultText, shortId } from "../utils/gameDisplay";

export function useGameController({
  client,
  player,
  setPlayer,
  setView,
  setNotice,
  setBusyLabel,
  cancelScheduledLobbyRefresh
}: {
  client: NakamaGameplayClient;
  player: PlayerSessionContext | null;
  setPlayer: (player: PlayerSessionContext) => void;
  setView: (view: ViewMode) => void;
  setNotice: (notice: AppNotice | null) => void;
  setBusyLabel: (label: string | null) => void;
  cancelScheduledLobbyRefresh: () => void;
}) {
  const [currentGame, setCurrentGame] = useState<CurrentGame | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("offline");
  const [rejection, setRejection] = useState<MoveRejectedMessage | null>(null);

  async function enterGame(game: EnterGameContext, activePlayer: PlayerSessionContext) {
    cancelScheduledLobbyRefresh();
    const nextPlayer = {
      ...activePlayer,
      playerId: game.playerId,
      displayName: game.displayName
    };

    setPlayer(nextPlayer);
    setCurrentGame({ gameId: game.gameId, matchId: game.matchId });
    setSnapshot(game.snapshot);
    setRejection(null);
    setView("game");
    setConnectionState("connecting");
    saveStoredContext({
      deviceId: nextPlayer.deviceId,
      displayName: nextPlayer.displayName,
      sessionToken: nextPlayer.sessionToken,
      refreshToken: nextPlayer.refreshToken,
      playerId: nextPlayer.playerId,
      gameId: game.gameId,
      matchId: game.matchId
    });

    await client.joinRealtimeMatch(game.matchId, game.gameId, nextPlayer.playerId, {
      onMessage: handleRealtimeMessage,
      onDisconnect: () => setConnectionState("disconnected"),
      onError: (message) => setNotice({ tone: "error", message })
    });
    setConnectionState("connected");
  }

  function handleRealtimeMessage(message: RealtimeMessage, opcode: ServerRealtimeOpcode) {
    if (opcode === REALTIME_OPCODES.GAME_SNAPSHOT && message.type === "game_snapshot") {
      setSnapshot(message.snapshot);
      setRejection(null);
      return;
    }

    if (opcode === REALTIME_OPCODES.MOVE_REJECTED && message.type === "move_rejected") {
      setRejection(message);
      return;
    }

    if (opcode === REALTIME_OPCODES.GAME_COMPLETED && message.type === "game_completed") {
      setSnapshot(message.finalSnapshot);
      setRejection(null);
      setNotice({ tone: "success", message: finalResultText(message.result, message.finalSnapshot) });
      return;
    }

    if (opcode === REALTIME_OPCODES.PLAYER_PRESENCE && message.type === "player_presence") {
      setNotice({
        tone: "info",
        message: `Player ${shortId(message.playerId)} ${message.connectionStatus}.`
      });
    }
  }

  async function submitEdge(edge: EdgeId) {
    if (!player || !snapshot || !currentGame) {
      return;
    }

    if (snapshot.currentTurnPlayerId !== player.playerId) {
      setRejection({
        type: "move_rejected",
        gameId: snapshot.gameId,
        playerId: player.playerId,
        code: "not_player_turn",
        reason: "Wait for your turn.",
        currentVersion: snapshot.version
      });
      return;
    }

    try {
      setRejection(null);
      await client.submitMove(
        {
          gameId: currentGame.gameId,
          playerId: player.playerId,
          edge,
          knownVersion: snapshot.version
        },
        currentGame.matchId
      );
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    }
  }

  async function forfeitGame() {
    if (!player || !currentGame || !snapshot || snapshot.status !== "active") {
      return;
    }

    try {
      setBusyLabel("Giving up");
      await client.forfeitGame(currentGame.gameId, player.playerId, currentGame.matchId);
    } catch (error) {
      setNotice({ tone: "error", message: toErrorMessage(error) });
    } finally {
      setBusyLabel(null);
    }
  }

  function clearCurrentGame() {
    client.disconnectRealtime();
    clearStoredGameContext();
    setCurrentGame(null);
    setSnapshot(null);
    setRejection(null);
    setConnectionState("offline");
  }

  return {
    currentGame,
    snapshot,
    connectionState,
    rejection,
    enterGame,
    submitEdge,
    forfeitGame,
    clearCurrentGame
  };
}
