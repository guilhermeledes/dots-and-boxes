import { useMemo, useState } from "react";
import { GamePanel } from "./components/game/GamePanel";
import { LobbyPanel } from "./components/lobby/LobbyPanel";
import { Notice } from "./components/common/Notice";
import { StatusPill } from "./components/common/StatusPill";
import { SessionPanel } from "./components/session/SessionPanel";
import { useGameController } from "./hooks/useGameController";
import { useLobbyController } from "./hooks/useLobbyController";
import { useSessionController } from "./hooks/useSessionController";
import { NakamaGameplayClient } from "./nakama";
import type { AppNotice, ViewMode } from "./app/types";

export function App() {
  const client = useMemo(() => new NakamaGameplayClient(), []);
  const [view, setView] = useState<ViewMode>("session");
  const [notice, setNotice] = useState<AppNotice | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const session = useSessionController({
    client,
    setView,
    setNotice,
    setBusyLabel,
    refreshGames: (...args) => lobby.refreshGames(...args),
    connectLobbyForPlayer: (...args) => lobby.connectLobbyForPlayer(...args),
    cancelScheduledLobbyRefresh: () => lobby.cancelScheduledLobbyRefresh()
  });

  const game = useGameController({
    client,
    player: session.player,
    setPlayer: session.setPlayer,
    setView,
    setNotice,
    setBusyLabel,
    cancelScheduledLobbyRefresh: () => lobby.cancelScheduledLobbyRefresh()
  });

  const lobby = useLobbyController({
    client,
    player: session.player,
    currentGame: game.currentGame,
    setView,
    setNotice,
    setBusyLabel,
    enterGame: game.enterGame,
    clearCurrentGame: game.clearCurrentGame
  });

  function returnToLobby() {
    lobby.cancelScheduledLobbyRefresh();
    game.clearCurrentGame();
    setView("lobby");
    const activePlayer = session.player;
    if (activePlayer) {
      void (async () => {
        await lobby.refreshGames(activePlayer.playerId);
        await lobby.connectLobbyForPlayer(activePlayer);
      })();
    }
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Arkadium challenge</p>
          <h1>Dots and Boxes</h1>
        </div>
        <StatusPill state={game.connectionState} busyLabel={busyLabel} />
      </header>

      {notice ? <Notice notice={notice} /> : null}

      {view === "session" ? (
        <SessionPanel
          displayName={session.displayNameInput}
          busy={Boolean(busyLabel)}
          onDisplayNameChange={session.setDisplayNameInput}
          onSubmit={session.authenticate}
        />
      ) : null}

      {view === "lobby" && session.player ? (
        <LobbyPanel
          player={session.player}
          openGames={lobby.lobbyLists.openGames}
          myGames={lobby.lobbyLists.myGames}
          busy={Boolean(busyLabel)}
          onCreate={(grid) => void lobby.createGame(grid)}
          onRefresh={() => void lobby.refreshGames()}
          onJoin={(gameId) => void lobby.joinGame(gameId)}
          onRejoin={(gameId, matchId) => void lobby.rejoinGame(gameId, matchId)}
          onCancel={(gameId) => void lobby.cancelGame(gameId)}
        />
      ) : null}

      {view === "game" && session.player && game.snapshot && game.currentGame ? (
        <GamePanel
          snapshot={game.snapshot}
          playerId={session.player.playerId}
          matchId={game.currentGame.matchId}
          rejection={game.rejection}
          connectionState={game.connectionState}
          onEdgeClick={(edge) => void game.submitEdge(edge)}
          onBackToLobby={returnToLobby}
          onCancelRoom={() => {
            if (game.snapshot) {
              void lobby.cancelGame(game.snapshot.gameId);
            }
          }}
          onForfeit={() => void game.forfeitGame()}
        />
      ) : null}
    </main>
  );
}
