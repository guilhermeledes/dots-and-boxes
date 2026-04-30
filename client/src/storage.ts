const STORAGE_KEY = "arkadium:dots-and-boxes:client";

export interface StoredClientContext {
  deviceId: string;
  displayName: string;
  sessionToken?: string;
  refreshToken?: string;
  playerId?: string;
  gameId?: string;
  matchId?: string;
}

export function loadStoredContext(): StoredClientContext | null {
  const raw = window.localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredClientContext>;

    if (!parsed.deviceId || !parsed.displayName) {
      return null;
    }

    return {
      deviceId: parsed.deviceId,
      displayName: parsed.displayName,
      sessionToken: parsed.sessionToken,
      refreshToken: parsed.refreshToken,
      playerId: parsed.playerId,
      gameId: parsed.gameId,
      matchId: parsed.matchId
    };
  } catch {
    return null;
  }
}

export function saveStoredContext(
  context: Partial<StoredClientContext> & Pick<StoredClientContext, "deviceId" | "displayName">
): StoredClientContext {
  const previous = loadStoredContext();
  const next: StoredClientContext = {
    ...previous,
    ...context
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

  return next;
}

export function clearStoredGameContext(): StoredClientContext | null {
  const previous = loadStoredContext();

  if (!previous) {
    return null;
  }

  const next: StoredClientContext = {
    deviceId: previous.deviceId,
    displayName: previous.displayName,
    sessionToken: previous.sessionToken,
    refreshToken: previous.refreshToken,
    playerId: previous.playerId
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

  return next;
}

export function ensureDeviceId(existing?: string): string {
  if (existing) {
    return existing;
  }

  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
