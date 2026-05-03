import type { GameRepository } from "../domain/contracts";
import {
  cloneSnapshot,
  copyGameResult,
  copyPlayerSeats,
  copyScores
} from "../domain/game";
import {
  DEFAULT_DOT_COLUMNS,
  DEFAULT_DOT_ROWS,
  GAME_COLLECTION,
  MAX_V1_PLAYERS,
  SYSTEM_USER_ID
} from "../runtime/types";
import type {
  RuntimeGameStorageRecord,
  RuntimeGameStorageValue
} from "../runtime/types";
import { makeNakamaError } from "../runtime/json";

export class StorageGameRepository implements GameRepository {
  constructor(private readonly nk: Nakama) {}

  create(game: RuntimeGameStorageValue): void {
    this.nk.storageWrite([
      {
        collection: GAME_COLLECTION,
        key: game.gameId,
        userId: SYSTEM_USER_ID,
        value: game as unknown as nkruntime.JsonMap,
        version: "*",
        permissionRead: 0,
        permissionWrite: 0
      }
    ]);
  }

  load(gameId: string): RuntimeGameStorageRecord | null {
    const objects = this.nk.storageRead([
      {
        collection: GAME_COLLECTION,
        key: gameId,
        userId: SYSTEM_USER_ID
      }
    ]);

    if (objects.length === 0) {
      return null;
    }

    return {
      value: normalizeGameValue(objects[0].value as unknown as RuntimeGameStorageValue),
      version: objects[0].version
    };
  }

  require(gameId: string): RuntimeGameStorageRecord {
    const record = this.load(gameId);
    if (!record) {
      throw makeNakamaError("Game was not found.", nkruntime.Codes.NOT_FOUND);
    }

    return record;
  }

  save(record: RuntimeGameStorageRecord): void {
    this.nk.storageWrite([
      {
        collection: GAME_COLLECTION,
        key: record.value.gameId,
        userId: SYSTEM_USER_ID,
        value: record.value as unknown as nkruntime.JsonMap,
        version: record.version,
        permissionRead: 0,
        permissionWrite: 0
      }
    ]);
  }

  listLobbyGames(
    playerId: string | undefined,
    limit: number
  ): { openGames: RuntimeGameStorageRecord[]; myGames: RuntimeGameStorageRecord[] } {
    const records = this.listRecords();
    const openGames: RuntimeGameStorageRecord[] = [];
    const myGames: RuntimeGameStorageRecord[] = [];

    for (let index = 0; index < records.length; index += 1) {
      const record = records[index];
      if (record.value.status === "completed" || record.value.status === "canceled") {
        continue;
      }

      const seated = playerId ? Boolean(findSeat(record.value.playerSeats, playerId)) : false;
      if (
        record.value.status === "waiting" &&
        record.value.playerSeats.length < MAX_V1_PLAYERS &&
        !seated
      ) {
        openGames.push(record);
      }

      if (seated && (record.value.status === "waiting" || record.value.status === "active")) {
        myGames.push(record);
      }
    }

    openGames.sort(sortByUpdatedAtDescending);
    myGames.sort(sortByUpdatedAtDescending);
    return {
      openGames: openGames.slice(0, limit),
      myGames: myGames.slice(0, limit)
    };
  }

  getStoredMatchId(gameId: string): string | null {
    const record = this.load(gameId);
    return record && record.value.currentMatchId ? record.value.currentMatchId : null;
  }

  storeMatchId(gameId: string, matchId: string): void {
    const record = this.require(gameId);
    record.value.currentMatchId = matchId;
    record.value.updatedAt = new Date().toISOString();
    this.save(record);
  }

  private listRecords(): RuntimeGameStorageRecord[] {
    const records: RuntimeGameStorageRecord[] = [];
    let cursor: string | undefined;
    let pageCount = 0;

    do {
      const page = this.nk.storageList(SYSTEM_USER_ID, GAME_COLLECTION, 100, cursor);
      const objects = page.objects || [];
      for (let index = 0; index < objects.length; index += 1) {
        records.push({
          value: normalizeGameValue(objects[index].value as unknown as RuntimeGameStorageValue),
          version: objects[index].version
        });
      }
      cursor = page.cursor;
      pageCount += 1;
    } while (cursor && pageCount < 10);

    return records;
  }
}

export function normalizeGameValue(value: RuntimeGameStorageValue): RuntimeGameStorageValue {
  return {
    gameId: value.gameId,
    status: value.status,
    grid: value.grid || { dotRows: DEFAULT_DOT_ROWS, dotColumns: DEFAULT_DOT_COLUMNS },
    playerSeats: copyPlayerSeats(value.playerSeats),
    scores: copyScores(value.scores),
    snapshot: cloneSnapshot(value.snapshot),
    moves: copyMoves(value.moves),
    currentMatchId: value.currentMatchId,
    outcome: value.outcome ? copyGameResult(value.outcome) : undefined,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    startedAt: value.startedAt,
    completedAt: value.completedAt
  };
}

function copyMoves(moves: RuntimeGameStorageValue["moves"] | undefined): RuntimeGameStorageValue["moves"] {
  const copiedMoves: RuntimeGameStorageValue["moves"] = [];
  const moveList = moves || [];
  for (let index = 0; index < moveList.length; index += 1) {
    copiedMoves.push({
      gameId: moveList[index].gameId,
      sequence: moveList[index].sequence,
      playerId: moveList[index].playerId,
      edge: { ...moveList[index].edge },
      completedBoxes: moveList[index].completedBoxes.slice(0),
      createdAt: moveList[index].createdAt
    });
  }

  return copiedMoves;
}

function sortByUpdatedAtDescending(left: RuntimeGameStorageRecord, right: RuntimeGameStorageRecord): number {
  return right.value.updatedAt.localeCompare(left.value.updatedAt);
}

function findSeat(seats: RuntimeGameStorageValue["playerSeats"], playerId: string): boolean {
  for (let index = 0; index < seats.length; index += 1) {
    if (seats[index].playerId === playerId) {
      return true;
    }
  }

  return false;
}
