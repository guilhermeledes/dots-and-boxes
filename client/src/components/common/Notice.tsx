import type { AppNotice } from "../../app/types";

export function Notice({ notice }: { notice: AppNotice }) {
  return <div className={`notice notice-${notice.tone}`}>{notice.message}</div>;
}
