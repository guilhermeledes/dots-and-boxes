import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { GameSnapshot } from "shared";
import "./styles.css";

const initialSnapshot: Pick<GameSnapshot, "grid" | "status" | "moveCount" | "version"> = {
  grid: {
    dotRows: 5,
    dotColumns: 5
  },
  status: "waiting",
  moveCount: 0,
  version: 0
};

function App() {
  return (
    <main className="app-shell">
      <section className="panel" aria-labelledby="app-title">
        <p className="eyebrow">Arkadium Coding Challenge</p>
        <h1 id="app-title">Dots and Boxes</h1>
        <dl className="snapshot-list">
          <div>
            <dt>Status</dt>
            <dd>{initialSnapshot.status}</dd>
          </div>
          <div>
            <dt>Grid</dt>
            <dd>
              {initialSnapshot.grid.dotRows} x {initialSnapshot.grid.dotColumns} dots
            </dd>
          </div>
          <div>
            <dt>Moves</dt>
            <dd>{initialSnapshot.moveCount}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
