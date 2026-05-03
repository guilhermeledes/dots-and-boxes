import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type {
  EdgeId,
  GameId,
  GameResult,
  GameSnapshot,
  GridDimensions,
  LobbyGameSummary,
  MoveRejectedMessage,
  NakamaMatchId,
  PlayerId,
  PlayerSeat,
  RealtimeMessage,
  ServerRealtimeOpcode
} from "shared";
import {
  DEFAULT_GRID_DIMENSIONS,
  MAX_GRID_DOTS,
  MIN_GRID_DOTS,
  REALTIME_OPCODES,
  canonicalEdgeKey,
  isSupportedGridDimensions
} from "shared";
import { NakamaGameplayClient } from "./nakama";
import type { EnterGameContext, PlayerSessionContext } from "./nakama";
import {
  clearStoredGameContext,
  loadStoredContext,
  saveStoredContext
} from "./storage";
import "./styles.css";

type ViewMode = "session" | "lobby" | "game";
type ConnectionState = "offline" | "connecting" | "connected" | "disconnected";

interface CurrentGame {
  gameId: GameId;
  matchId: NakamaMatchId;
}

interface AppNotice {
  tone: "info" | "error" | "success";
  message: string;
}

interface LobbyLists {
  openGames: LobbyGameSummary[];
  myGames: LobbyGameSummary[];
}

const playerColors = ["#216869", "#b9472b", "#7257a8", "#b58a1d"];
const LOBBY_REFRESH_COALESCE_MS = 500;
const LOBBY_REFRESH_JITTER_MS = 250;

interface LobbyRefreshSchedulerState {
  timerId: number | null;
  inFlight: boolean;
  refreshRequestedDuringFlight: boolean;
  generation: number;
}

function App() {
  const client = useMemo(() => new NakamaGameplayClient(), []);
  const [view, setView] = useState<ViewMode>("session");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [player, setPlayer] = useState<PlayerSessionContext | null>(null);
  const [lobbyLists, setLobbyLists] = useState<LobbyLists>({ openGames: [], myGames: [] });
  const [currentGame, setCurrentGame] = useState<CurrentGame | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("offline");
  const [notice, setNotice] = useState<AppNotice | null>(null);
  const [rejection, setRejection] = useState<MoveRejectedMessage | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const lobbyRefreshScheduler = useRef<LobbyRefreshSchedulerState>({
    timerId: null,
    inFlight: false,
    refreshRequestedDuringFlight: false,
    generation: 0
  });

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

  async function refreshGames(
    playerId = player?.playerId,
    options: { silent?: boolean } = {}
  ): Promise<LobbyLists> {
    if (!playerId) {
      return { openGames: [], myGames: [] };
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
      return { openGames: [], myGames: [] };
    } finally {
      if (!options.silent) {
        setBusyLabel(null);
      }
    }
  }

  async function connectLobbyForPlayer(activePlayer: PlayerSessionContext) {
    cancelScheduledLobbyRefresh();
    await client.connectLobby({
      onEvent: () => {
        scheduleLobbyRefresh(activePlayer.playerId);
      },
      onDisconnect: () => undefined,
      onError: (message) => setNotice({ tone: "error", message })
    });
  }

  function cancelScheduledLobbyRefresh() {
    const scheduler = lobbyRefreshScheduler.current;

    if (scheduler.timerId !== null) {
      window.clearTimeout(scheduler.timerId);
    }

    scheduler.timerId = null;
    scheduler.inFlight = false;
    scheduler.refreshRequestedDuringFlight = false;
    scheduler.generation += 1;
  }

  function scheduleLobbyRefresh(playerId: PlayerId) {
    const scheduler = lobbyRefreshScheduler.current;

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

      if (lobbyRefreshScheduler.current.generation !== generation) {
        return;
      }

      void runScheduledLobbyRefresh(playerId, generation);
    }, delayMs);
  }

  async function runScheduledLobbyRefresh(playerId: PlayerId, generation: number) {
    const scheduler = lobbyRefreshScheduler.current;

    if (scheduler.inFlight) {
      scheduler.refreshRequestedDuringFlight = true;
      return;
    }

    scheduler.inFlight = true;
    scheduler.refreshRequestedDuringFlight = false;

    try {
      const nextLists = await client.listGames(playerId);

      if (lobbyRefreshScheduler.current.generation === generation) {
        setLobbyLists(nextLists);
      }
    } catch {
      // Silent stream-triggered refreshes keep the currently rendered lobby lists.
    } finally {
      if (lobbyRefreshScheduler.current.generation !== generation) {
        return;
      }

      scheduler.inFlight = false;

      if (scheduler.refreshRequestedDuringFlight) {
        scheduler.refreshRequestedDuringFlight = false;
        scheduleLobbyRefresh(playerId);
      }
    }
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
        client.disconnectRealtime();
        clearStoredGameContext();
        setCurrentGame(null);
        setSnapshot(null);
        setConnectionState("offline");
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

  function returnToLobby() {
    cancelScheduledLobbyRefresh();
    clearStoredGameContext();
    client.disconnectRealtime();
    setCurrentGame(null);
    setSnapshot(null);
    setRejection(null);
    setConnectionState("offline");
    setView("lobby");
    if (player) {
      void (async () => {
        await refreshGames(player.playerId);
        await connectLobbyForPlayer(player);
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
        <StatusPill state={connectionState} busyLabel={busyLabel} />
      </header>

      {notice ? <Notice notice={notice} /> : null}

      {view === "session" ? (
        <SessionPanel
          displayName={displayNameInput}
          busy={Boolean(busyLabel)}
          onDisplayNameChange={setDisplayNameInput}
          onSubmit={authenticate}
        />
      ) : null}

      {view === "lobby" && player ? (
        <LobbyPanel
          player={player}
          openGames={lobbyLists.openGames}
          myGames={lobbyLists.myGames}
          busy={Boolean(busyLabel)}
          onCreate={createGame}
          onRefresh={() => void refreshGames()}
          onJoin={(gameId) => void joinGame(gameId)}
          onRejoin={(gameId, matchId) => void rejoinGame(gameId, matchId)}
          onCancel={(gameId) => void cancelGame(gameId)}
        />
      ) : null}

      {view === "game" && player && snapshot && currentGame ? (
        <GamePanel
          snapshot={snapshot}
          playerId={player.playerId}
          matchId={currentGame.matchId}
          rejection={rejection}
          connectionState={connectionState}
          onEdgeClick={(edge) => void submitEdge(edge)}
          onBackToLobby={returnToLobby}
          onCancelRoom={() => void cancelGame(snapshot.gameId)}
          onForfeit={() => void forfeitGame()}
        />
      ) : null}
    </main>
  );
}

function SessionPanel({
  displayName,
  busy,
  onDisplayNameChange,
  onSubmit
}: {
  displayName: string;
  busy: boolean;
  onDisplayNameChange: (value: string) => void;
  onSubmit: (displayName: string) => void;
}) {
  return (
    <section className="panel session-panel" aria-labelledby="session-title">
      <div>
        <p className="section-label">Player</p>
        <h2 id="session-title">Enter lobby</h2>
      </div>
      <form
        className="session-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(displayName);
        }}
      >
        <label htmlFor="display-name">Display name</label>
        <div className="input-row">
          <input
            id="display-name"
            value={displayName}
            maxLength={32}
            placeholder="Ada"
            onChange={(event) => onDisplayNameChange(event.target.value)}
          />
          <button type="submit" disabled={busy}>
            Enter
          </button>
        </div>
      </form>
    </section>
  );
}

function LobbyPanel({
  player,
  openGames,
  myGames,
  busy,
  onCreate,
  onRefresh,
  onJoin,
  onRejoin,
  onCancel
}: {
  player: PlayerSessionContext;
  openGames: LobbyGameSummary[];
  myGames: LobbyGameSummary[];
  busy: boolean;
  onCreate: (grid: GridDimensions) => void;
  onRefresh: () => void;
  onJoin: (gameId: GameId) => void;
  onRejoin: (gameId: GameId, matchId: NakamaMatchId) => void;
  onCancel: (gameId: GameId) => void;
}) {
  const [grid, setGrid] = useState<GridDimensions>(DEFAULT_GRID_DIMENSIONS);
  const gridOptions = gridSizeOptions();
  const gridIsValid = isSupportedGridDimensions(grid);

  return (
    <section className="lobby-layout" aria-labelledby="lobby-title">
      <div className="panel lobby-actions">
        <div>
          <p className="section-label">Lobby</p>
          <h2 id="lobby-title">Games</h2>
        </div>
        <p className="player-line">
          Playing as <strong>{player.displayName}</strong>
        </p>
        <div className="grid-size-controls">
          <label htmlFor="grid-rows">
            Rows
            <select
              id="grid-rows"
              value={grid.dotRows}
              disabled={busy}
              onChange={(event) => setGrid({ ...grid, dotRows: Number(event.target.value) })}
            >
              {gridOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="grid-columns">
            Columns
            <select
              id="grid-columns"
              value={grid.dotColumns}
              disabled={busy}
              onChange={(event) => setGrid({ ...grid, dotColumns: Number(event.target.value) })}
            >
              {gridOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="button-row">
          <button type="button" onClick={() => onCreate(grid)} disabled={busy || !gridIsValid}>
            Create
          </button>
          <button type="button" className="secondary-button" onClick={onRefresh} disabled={busy}>
            Refresh
          </button>
        </div>
      </div>

      <div className="lobby-sections" aria-live="polite">
        <GameListSection title="My games" emptyText="No saved waiting or active games.">
          {myGames.map((game) => (
            <article className="game-row" key={game.gameId}>
              <div>
                <strong>{game.grid.dotRows} x {game.grid.dotColumns}</strong>
                <span>{game.status} · {game.playerSeats.length} / 2 seated</span>
                <span>{localSeatConnection(game, player.playerId)}</span>
              </div>
              <div>
                <button type="button" onClick={() => onRejoin(game.gameId, game.matchId)} disabled={busy}>
                  Rejoin
                </button>
                {game.status === "waiting" ? (
                  <button type="button" className="danger-button" onClick={() => onCancel(game.gameId)} disabled={busy}>
                    Cancel room
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </GameListSection>

        <GameListSection title="Open games" emptyText="No open waiting games. Create one to seat the first player.">
          {openGames.map((game) => (
            <article className="game-row" key={game.gameId}>
              <div>
                <strong>{game.grid.dotRows} x {game.grid.dotColumns}</strong>
                <span>{game.playerSeats.length} / 2 seated</span>
              </div>
              <div>
                <span>{game.status}</span>
                <button type="button" onClick={() => onJoin(game.gameId)} disabled={busy}>
                  Join
                </button>
              </div>
            </article>
          ))}
        </GameListSection>
      </div>
    </section>
  );
}

function GameListSection({
  title,
  emptyText,
  children
}: {
  title: string;
  emptyText: string;
  children: ReactNode[];
}) {
  return (
    <section className="game-list-section">
      <h3>{title}</h3>
      <div className="game-list">
        {children.length === 0 ? <div className="empty-state">{emptyText}</div> : children}
      </div>
    </section>
  );
}

function GamePanel({
  snapshot,
  playerId,
  matchId,
  rejection,
  connectionState,
  onEdgeClick,
  onBackToLobby,
  onCancelRoom,
  onForfeit
}: {
  snapshot: GameSnapshot;
  playerId: PlayerId;
  matchId: NakamaMatchId;
  rejection: MoveRejectedMessage | null;
  connectionState: ConnectionState;
  onEdgeClick: (edge: EdgeId) => void;
  onBackToLobby: () => void;
  onCancelRoom: () => void;
  onForfeit: () => void;
}) {
  const localSeat = snapshot.playerSeats.find((seat) => seat.playerId === playerId);
  const turnSeat = snapshot.playerSeats.find((seat) => seat.playerId === snapshot.currentTurnPlayerId);
  const isLocalTurn = snapshot.currentTurnPlayerId === playerId;
  const result = snapshot.status === "completed" ? finalResultText(undefined, snapshot) : null;

  return (
    <section className="game-layout" aria-labelledby="game-title">
      <div className="game-main">
        <div className="game-toolbar">
          <div>
            <p className="section-label">Game {shortId(snapshot.gameId)}</p>
            <h2 id="game-title">{snapshot.status === "active" ? "Active board" : "Waiting board"}</h2>
          </div>
          <button type="button" className="secondary-button" onClick={onBackToLobby}>
            Lobby
          </button>
        </div>

        <Board snapshot={snapshot} localPlayerId={playerId} onEdgeClick={onEdgeClick} />
      </div>

      <aside className="panel game-sidebar" aria-label="Game status">
        <div className="sidebar-block">
          <p className="section-label">Turn</p>
          <strong>{snapshot.status === "active" ? turnSeat?.displayName ?? "Unknown" : snapshot.status}</strong>
          <span>{isLocalTurn ? "Your move" : "Server controls turn order"}</span>
        </div>

        <div className="sidebar-block">
          <p className="section-label">Connection</p>
          <strong>{connectionState}</strong>
          <span>Match {shortId(matchId)}</span>
        </div>

        <Scoreboard snapshot={snapshot} localPlayerId={playerId} />

        {localSeat ? (
          <div className="sidebar-block">
            <p className="section-label">Seat</p>
            <strong>#{localSeat.seatIndex + 1}</strong>
            <span>{localSeat.connectionStatus}</span>
          </div>
        ) : null}

        {localSeat && snapshot.status === "waiting" ? (
          <button type="button" className="danger-button" onClick={onCancelRoom}>
            Cancel room
          </button>
        ) : null}

        {localSeat && snapshot.status === "active" ? (
          <button type="button" className="danger-button" onClick={onForfeit}>
            Give up
          </button>
        ) : null}

        {rejection ? <div className="inline-error">{rejection.reason}</div> : null}
        {result ? <div className="final-result">{result}</div> : null}
      </aside>
    </section>
  );
}

function Board({
  snapshot,
  localPlayerId,
  onEdgeClick
}: {
  snapshot: GameSnapshot;
  localPlayerId: PlayerId;
  onEdgeClick: (edge: EdgeId) => void;
}) {
  const drawnEdges = new Set(snapshot.drawnEdges.map(canonicalEdgeKey));
  const claimedBoxes = new Map(
    snapshot.claimedBoxes.map((box) => [`${box.row}:${box.column}`, box.claimedByPlayerId])
  );
  const rows = snapshot.grid.dotRows * 2 - 1;
  const columns = snapshot.grid.dotColumns * 2 - 1;
  const isLocalTurn = snapshot.currentTurnPlayerId === localPlayerId;
  const cells = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const key = `${row}:${column}`;

      if (row % 2 === 0 && column % 2 === 0) {
        cells.push(<span className="dot" key={key} aria-hidden="true" />);
        continue;
      }

      if (row % 2 === 0) {
        const edge: EdgeId = {
          orientation: "horizontal",
          row: row / 2,
          column: (column - 1) / 2
        };
        const drawn = drawnEdges.has(canonicalEdgeKey(edge));

        cells.push(
          <button
            type="button"
            key={key}
            className={`edge edge-horizontal ${drawn ? "edge-drawn" : ""}`}
            disabled={drawn || snapshot.status !== "active" || !isLocalTurn}
            aria-label={`Horizontal edge row ${edge.row + 1}, column ${edge.column + 1}`}
            onClick={() => onEdgeClick(edge)}
          />
        );
        continue;
      }

      if (column % 2 === 0) {
        const edge: EdgeId = {
          orientation: "vertical",
          row: (row - 1) / 2,
          column: column / 2
        };
        const drawn = drawnEdges.has(canonicalEdgeKey(edge));

        cells.push(
          <button
            type="button"
            key={key}
            className={`edge edge-vertical ${drawn ? "edge-drawn" : ""}`}
            disabled={drawn || snapshot.status !== "active" || !isLocalTurn}
            aria-label={`Vertical edge row ${edge.row + 1}, column ${edge.column + 1}`}
            onClick={() => onEdgeClick(edge)}
          />
        );
        continue;
      }

      const boxRow = (row - 1) / 2;
      const boxColumn = (column - 1) / 2;
      const ownerId = claimedBoxes.get(`${boxRow}:${boxColumn}`);
      const ownerSeat = snapshot.playerSeats.find((seat) => seat.playerId === ownerId);

      cells.push(
        <span
          className={`box ${ownerId ? "box-claimed" : ""}`}
          key={key}
          style={
            {
              "--owner-color": ownerSeat ? playerColor(ownerSeat) : "transparent"
            } as CSSProperties
          }
        >
          {ownerSeat ? initials(ownerSeat.displayName) : ""}
        </span>
      );
    }
  }

  return (
    <div
      className="board"
      style={{
        gridTemplateColumns: `repeat(${columns}, var(--board-unit))`,
        gridTemplateRows: `repeat(${rows}, var(--board-unit))`
      }}
    >
      {cells}
    </div>
  );
}

function Scoreboard({
  snapshot,
  localPlayerId
}: {
  snapshot: GameSnapshot;
  localPlayerId: PlayerId;
}) {
  return (
    <div className="scoreboard">
      <p className="section-label">Score</p>
      {snapshot.playerSeats.map((seat) => (
        <div className="score-row" key={seat.playerId}>
          <span>
            <i style={{ backgroundColor: playerColor(seat) }} />
            {seat.displayName}
            {seat.playerId === localPlayerId ? " (you)" : ""}
          </span>
          <strong>{snapshot.scores[seat.playerId] ?? 0}</strong>
        </div>
      ))}
      <div className="score-row muted-row">
        <span>Moves</span>
        <strong>{snapshot.moveCount}</strong>
      </div>
    </div>
  );
}

function StatusPill({
  state,
  busyLabel
}: {
  state: ConnectionState;
  busyLabel: string | null;
}) {
  return <div className={`status-pill status-${state}`}>{busyLabel ?? state}</div>;
}

function Notice({ notice }: { notice: AppNotice }) {
  return <div className={`notice notice-${notice.tone}`}>{notice.message}</div>;
}

function localSeatConnection(game: LobbyGameSummary, playerId: PlayerId) {
  const seat = game.playerSeats.find((candidate) => candidate.playerId === playerId);
  return seat ? `You are ${seat.connectionStatus}` : "No local seat";
}

function finalResultText(result: GameResult | undefined, snapshot: GameSnapshot) {
  if (result?.completionReason === "forfeit") {
    const forfeited = snapshot.playerSeats.find((seat) => seat.playerId === result.forfeitedPlayerId);
    const winner = snapshot.playerSeats.find((seat) => seat.playerId === result.winnerPlayerId);
    return `${winner?.displayName ?? "Opponent"} wins by forfeit${forfeited ? ` after ${forfeited.displayName} gave up` : ""}.`;
  }

  const finalScores = result?.finalScores ?? snapshot.scores;
  const entries = Object.entries(finalScores);
  const maxScore = Math.max(...entries.map(([, score]) => score), 0);
  const winners = entries.filter(([, score]) => score === maxScore);

  if (result?.draw || winners.length !== 1) {
    return `Draw at ${maxScore}.`;
  }

  const winnerId = result?.winnerPlayerId ?? winners[0]?.[0];
  const winner = snapshot.playerSeats.find((seat) => seat.playerId === winnerId);

  return `${winner?.displayName ?? "Winner"} wins ${maxScore}.`;
}

function playerColor(seat: PlayerSeat) {
  return playerColors[seat.seatIndex % playerColors.length];
}

function initials(displayName: string) {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function shortId(id: string) {
  return id.slice(0, 8);
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unexpected client error.";
}

function gridSizeOptions(): number[] {
  const options: number[] = [];

  for (let size = MIN_GRID_DOTS; size <= MAX_GRID_DOTS; size += 1) {
    options.push(size);
  }

  return options;
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
