import type { EdgeId, GameSnapshot, MoveRejectedMessage, NakamaMatchId, PlayerId } from "shared";
import type { ConnectionState } from "../../app/types";
import { finalResultText, shortId } from "../../utils/gameDisplay";
import { Board } from "./Board";
import { Scoreboard } from "./Scoreboard";

export function GamePanel({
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
