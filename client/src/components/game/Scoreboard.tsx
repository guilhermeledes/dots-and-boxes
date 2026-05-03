import type { GameSnapshot, PlayerId } from "shared";
import { playerColor } from "../../utils/gameDisplay";

export function Scoreboard({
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
