import type { ConnectionState } from "../../app/types";

export function StatusPill({
  state,
  busyLabel
}: {
  state: ConnectionState;
  busyLabel: string | null;
}) {
  return <div className={`status-pill status-${state}`}>{busyLabel ?? state}</div>;
}
