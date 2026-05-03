import type { GameId, LobbyGameSummary, NakamaMatchId, PlayerId } from "shared";
import { localSeatConnection } from "../../utils/gameDisplay";

export function MyGameRow({
  game,
  playerId,
  busy,
  onRejoin,
  onCancel
}: {
  game: LobbyGameSummary;
  playerId: PlayerId;
  busy: boolean;
  onRejoin: (gameId: GameId, matchId: NakamaMatchId) => void;
  onCancel: (gameId: GameId) => void;
}) {
  return (
    <article className="game-row">
      <div>
        <strong>
          {game.grid.dotRows} x {game.grid.dotColumns}
        </strong>
        <span>{game.status} · {game.playerSeats.length} / 2 seated</span>
        <span>{localSeatConnection(game, playerId)}</span>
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
  );
}

export function OpenGameRow({
  game,
  busy,
  onJoin
}: {
  game: LobbyGameSummary;
  busy: boolean;
  onJoin: (gameId: GameId) => void;
}) {
  return (
    <article className="game-row">
      <div>
        <strong>
          {game.grid.dotRows} x {game.grid.dotColumns}
        </strong>
        <span>{game.playerSeats.length} / 2 seated</span>
      </div>
      <div>
        <span>{game.status}</span>
        <button type="button" onClick={() => onJoin(game.gameId)} disabled={busy}>
          Join
        </button>
      </div>
    </article>
  );
}
