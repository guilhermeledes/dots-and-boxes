import { useState } from "react";
import type { GameId, GridDimensions, LobbyGameSummary, NakamaMatchId } from "shared";
import { DEFAULT_GRID_DIMENSIONS, isSupportedGridDimensions } from "shared";
import type { PlayerSessionContext } from "../../nakama";
import { GameListSection } from "./GameListSection";
import { MyGameRow, OpenGameRow } from "./GameRow";
import { GridSizeControls } from "./GridSizeControls";

export function LobbyPanel({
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
        <GridSizeControls grid={grid} busy={busy} onChange={setGrid} />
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
            <MyGameRow
              key={game.gameId}
              game={game}
              playerId={player.playerId}
              busy={busy}
              onRejoin={onRejoin}
              onCancel={onCancel}
            />
          ))}
        </GameListSection>

        <GameListSection title="Open games" emptyText="No open waiting games. Create one to seat the first player.">
          {openGames.map((game) => (
            <OpenGameRow key={game.gameId} game={game} busy={busy} onJoin={onJoin} />
          ))}
        </GameListSection>
      </div>
    </section>
  );
}
