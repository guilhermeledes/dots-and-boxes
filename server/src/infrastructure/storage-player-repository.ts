import type { PlayerRepository } from "../domain/contracts";
import {
  PLAYER_COLLECTION,
  SYSTEM_USER_ID
} from "../runtime/types";
import type {
  RuntimePlayerRecord,
  RuntimePlayerStorageValue
} from "../runtime/types";
import { makeNakamaError } from "../runtime/json";

export class StoragePlayerRepository implements PlayerRepository {
  constructor(private readonly nk: Nakama) {}

  upsert(ctx: RuntimeContext, requestedDisplayName?: unknown): RuntimePlayerRecord {
    if (!ctx.userId) {
      throw makeNakamaError("Authenticated Nakama user is required.", nkruntime.Codes.UNAUTHENTICATED);
    }

    const now = new Date().toISOString();
    const existing = this.read(ctx.userId);
    const displayName = normalizeDisplayName(requestedDisplayName, ctx);
    const player: RuntimePlayerStorageValue = {
      playerId: ctx.userId,
      nakamaUserId: ctx.userId,
      displayName,
      createdAt: existing ? existing.createdAt : now,
      lastSeenAt: now
    };

    this.nk.storageWrite([
      {
        collection: PLAYER_COLLECTION,
        key: ctx.userId,
        userId: SYSTEM_USER_ID,
        value: player as unknown as nkruntime.JsonMap,
        permissionRead: 0,
        permissionWrite: 0
      }
    ]);

    return playerStorageToRecord(player);
  }

  findByNakamaUserId(nakamaUserId: string): RuntimePlayerRecord | null {
    const player = this.read(nakamaUserId);
    return player ? playerStorageToRecord(player) : null;
  }

  touch(playerId: string): void {
    const existing = this.read(playerId);
    if (!existing) {
      return;
    }

    const touched: RuntimePlayerStorageValue = {
      playerId: existing.playerId,
      nakamaUserId: existing.nakamaUserId,
      displayName: existing.displayName,
      createdAt: existing.createdAt,
      lastSeenAt: new Date().toISOString()
    };

    this.nk.storageWrite([
      {
        collection: PLAYER_COLLECTION,
        key: playerId,
        userId: SYSTEM_USER_ID,
        value: touched as unknown as nkruntime.JsonMap,
        permissionRead: 0,
        permissionWrite: 0
      }
    ]);
  }

  private read(playerId: string): RuntimePlayerStorageValue | null {
    const objects = this.nk.storageRead([
      {
        collection: PLAYER_COLLECTION,
        key: playerId,
        userId: SYSTEM_USER_ID
      }
    ]);

    if (objects.length === 0) {
      return null;
    }

    return objects[0].value as unknown as RuntimePlayerStorageValue;
  }
}

function playerStorageToRecord(player: RuntimePlayerStorageValue): RuntimePlayerRecord {
  return {
    id: player.playerId,
    displayName: player.displayName,
    nakamaUserId: player.nakamaUserId,
    createdAt: player.createdAt,
    lastSeenAt: player.lastSeenAt
  };
}

function normalizeDisplayName(value: unknown, ctx: RuntimeContext): string {
  let candidate = typeof value === "string" ? value : ctx.username;
  if (!candidate || candidate.trim().length === 0) {
    candidate = "Player " + String(ctx.userId).slice(0, 8);
  }

  return candidate.trim();
}
