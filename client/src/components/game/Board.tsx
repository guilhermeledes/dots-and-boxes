import type { CSSProperties } from "react";
import type { EdgeId, GameSnapshot, PlayerId } from "shared";
import { canonicalEdgeKey } from "shared";
import { initials, playerColor } from "../../utils/gameDisplay";

export function Board({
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
