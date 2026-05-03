import type { ReactNode } from "react";

export function GameListSection({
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
