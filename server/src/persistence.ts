import {
  createRuntimeInitialSnapshot,
  copyClaimedBoxes,
  copyEdges,
  copyScores
} from "./runtime-rules";
import {
  DEFAULT_DOT_COLUMNS,
  DEFAULT_DOT_ROWS,
  GAME_COLLECTION,
  MAX_V1_PLAYERS,
  PLAYER_COLLECTION,
  SYSTEM_USER_ID
} from "./runtime-types";
import type {
  RuntimeGameResult,
  RuntimeGameSnapshot,
  RuntimeGameStatus,
  RuntimeGameStorageRecord,
  RuntimeGameStorageValue,
  RuntimeGridDimensions,
  RuntimeMoveAcceptedResult,
  RuntimePlayerRecord,
  RuntimePlayerSeat,
  RuntimePlayerStorageValue,
  RuntimeScoreByPlayerId
} from "./runtime-types";
import {
  makeNakamaError,
  toIsoString
} from "./runtime-json";

export function upsertRuntimePlayer(
  ctx: RuntimeContext,
  nk: Nakama,
  requestedDisplayName?: unknown
): RuntimePlayerRecord {
  if (!ctx.userId) {
    throw makeNakamaError("Authenticated Nakama user is required.", nkruntime.Codes.UNAUTHENTICATED);
  }

  const now = new Date().toISOString();
  const existing = readPlayer(nk, ctx.userId);
  const displayName = normalizeDisplayName(requestedDisplayName, ctx);
  const player: RuntimePlayerStorageValue = {
    playerId: ctx.userId,
    nakamaUserId: ctx.userId,
    displayName,
    createdAt: existing ? existing.createdAt : now,
    lastSeenAt: now
  };

  nk.storageWrite([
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

export function getRuntimePlayerByNakamaUserId(nk: Nakama, nakamaUserId: string): RuntimePlayerRecord | null {
  const player = readPlayer(nk, nakamaUserId);
  return player ? playerStorageToRecord(player) : null;
}

export function touchRuntimePlayer(nk: Nakama, playerId: string): void {
  const existing = readPlayer(nk, playerId);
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

  nk.storageWrite([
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

export function updateSeatConnection(nk: Nakama, gameId: string, playerId: string, connected: boolean): void {
  const record = requireGameRecord(nk, gameId);
  const now = new Date().toISOString();
  let updated = false;

  for (let index = 0; index < record.value.playerSeats.length; index += 1) {
    if (record.value.playerSeats[index].playerId !== playerId) {
      continue;
    }

    record.value.playerSeats[index] = {
      ...record.value.playerSeats[index],
      connectionStatus: connected ? "connected" : "disconnected",
      lastSeenAt: now
    };
    updated = true;
  }

  if (!updated) {
    return;
  }

  record.value.snapshot.playerSeats = copyPlayerSeats(record.value.playerSeats);
  record.value.updatedAt = now;
  writeGameRecord(nk, record);
  touchRuntimePlayer(nk, playerId);
}

export function createDurableGame(
  nk: Nakama,
  player: RuntimePlayerRecord,
  grid: RuntimeGridDimensions
): { gameId: string; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } {
  const now = new Date().toISOString();
  const gameId = createGameId();
  const playerSeat: RuntimePlayerSeat = {
    playerId: player.id,
    seatIndex: 0,
    displayName: player.displayName,
    connectionStatus: "connected",
    joinedAt: now,
    lastSeenAt: now
  };
  const snapshot = createRuntimeInitialSnapshot(gameId, grid, [playerSeat], "waiting", now);
  const game: RuntimeGameStorageValue = {
    gameId,
    status: "waiting",
    grid: { dotRows: grid.dotRows, dotColumns: grid.dotColumns },
    playerSeats: [playerSeat],
    scores: copyScores(snapshot.scores),
    snapshot,
    moves: [],
    createdAt: now,
    updatedAt: now
  };

  writeNewGame(nk, game);
  return { gameId, playerSeat, snapshot };
}

export function listLobbyGames(
  nk: Nakama,
  playerId: string | undefined,
  limit: number
): { openGames: RuntimeGameStorageRecord[]; myGames: RuntimeGameStorageRecord[] } {
  const records = listGameRecords(nk);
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

export function joinDurableGame(
  nk: Nakama,
  gameId: string,
  player: RuntimePlayerRecord
): { ok: true; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot; startedGame: boolean } | { ok: false; code: string; message: string } {
  const record = readGameRecord(nk, gameId);
  if (!record) {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }

  if (record.value.status === "completed" || record.value.status === "canceled") {
    return { ok: false, code: "game_already_finished", message: "Game is already finished." };
  }

  const existingSeat = findSeat(record.value.playerSeats, player.id);
  if (existingSeat) {
    updateSeatConnection(nk, gameId, player.id, true);
    return {
      ok: true,
      playerSeat: {
        ...existingSeat,
        connectionStatus: "connected",
        lastSeenAt: new Date().toISOString()
      },
      snapshot: requireLatestSnapshot(nk, gameId),
      startedGame: false
    };
  }

  if (record.value.status !== "waiting") {
    return { ok: false, code: "game_not_joinable", message: "Game is not waiting for new players." };
  }

  if (record.value.playerSeats.length >= MAX_V1_PLAYERS) {
    return { ok: false, code: "game_full", message: "Game is full." };
  }

  const now = new Date().toISOString();
  const playerSeat: RuntimePlayerSeat = {
    playerId: player.id,
    seatIndex: record.value.playerSeats.length,
    displayName: player.displayName,
    connectionStatus: "connected",
    joinedAt: now,
    lastSeenAt: now
  };

  record.value.playerSeats = copyPlayerSeats(record.value.playerSeats).concat([playerSeat]);
  let startedGame = false;
  if (record.value.playerSeats.length >= MAX_V1_PLAYERS) {
    record.value.status = "active";
    record.value.startedAt = record.value.startedAt || now;
    record.value.snapshot.status = "active";
    record.value.snapshot.startedAt = record.value.startedAt;
    record.value.snapshot.currentTurnPlayerId = record.value.snapshot.currentTurnPlayerId || record.value.playerSeats[0].playerId;
    startedGame = true;
  }

  record.value.snapshot.playerSeats = copyPlayerSeats(record.value.playerSeats);
  record.value.snapshot.status = record.value.status;
  record.value.snapshot.updatedAt = now;
  record.value.snapshot.version += 1;
  record.value.updatedAt = now;
  record.value.scores = ensureScores(record.value.scores, record.value.playerSeats);
  record.value.snapshot.scores = copyScores(record.value.scores);

  try {
    writeGameRecord(nk, record);
  } catch (error) {
    return { ok: false, code: "game_full", message: "Game was updated by another player. Try refreshing the lobby." };
  }

  return { ok: true, playerSeat, snapshot: record.value.snapshot, startedGame };
}

export function cancelDurableGame(
  nk: Nakama,
  gameId: string,
  playerId: string
): { ok: true } | { ok: false; code: string; message: string } {
  const record = readGameRecord(nk, gameId);
  if (!record) {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }

  if (record.value.status === "completed" || record.value.status === "canceled") {
    return { ok: false, code: "game_already_finished", message: "Game is already finished." };
  }

  if (!findSeat(record.value.playerSeats, playerId)) {
    return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
  }

  if (record.value.status !== "waiting") {
    return { ok: false, code: "game_not_cancelable", message: "Only waiting games can be canceled." };
  }

  const now = new Date().toISOString();
  record.value.status = "canceled";
  record.value.updatedAt = now;
  record.value.snapshot = {
    ...cloneSnapshot(record.value.snapshot),
    status: "canceled",
    updatedAt: now,
    version: record.value.snapshot.version + 1
  };

  writeGameRecord(nk, record);
  touchRuntimePlayer(nk, playerId);
  return { ok: true };
}

export function forfeitDurableGame(
  nk: Nakama,
  gameId: string,
  forfeitedPlayerId: string
): { ok: true; snapshot: RuntimeGameSnapshot; result: RuntimeGameResult } | { ok: false; code: string; message: string } {
  const record = readGameRecord(nk, gameId);
  if (!record) {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }

  if (record.value.status === "completed" || record.value.status === "canceled") {
    return { ok: false, code: "game_already_finished", message: "Game is already finished." };
  }

  if (record.value.status !== "active") {
    return { ok: false, code: "game_not_active", message: "Only active games can be forfeited." };
  }

  if (!findSeat(record.value.playerSeats, forfeitedPlayerId)) {
    return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
  }

  const winnerSeat = firstOtherSeat(record.value.playerSeats, forfeitedPlayerId);
  if (!winnerSeat) {
    return { ok: false, code: "invalid_game_state", message: "Forfeit requires an opponent." };
  }

  const now = new Date().toISOString();
  const snapshot = cloneSnapshot(record.value.snapshot);
  snapshot.status = "completed";
  snapshot.currentTurnPlayerId = undefined;
  snapshot.updatedAt = now;
  snapshot.completedAt = now;
  snapshot.version += 1;
  snapshot.playerSeats = copyPlayerSeats(record.value.playerSeats);
  snapshot.scores = copyScores(record.value.scores);

  const result: RuntimeGameResult = {
    winnerPlayerId: winnerSeat.playerId,
    draw: false,
    finalScores: copyScores(snapshot.scores),
    moveCount: snapshot.moveCount,
    completedAt: now,
    completionReason: "forfeit",
    forfeitedPlayerId
  };

  record.value.status = "completed";
  record.value.snapshot = snapshot;
  record.value.scores = copyScores(snapshot.scores);
  record.value.playerSeats = copyPlayerSeats(snapshot.playerSeats);
  record.value.outcome = copyGameResult(result);
  record.value.updatedAt = now;
  record.value.completedAt = now;
  writeGameRecord(nk, record);
  touchRuntimePlayer(nk, forfeitedPlayerId);

  return { ok: true, snapshot, result };
}

export function rejoinDurableGame(
  nk: Nakama,
  gameId: string,
  player: RuntimePlayerRecord
): { ok: true; playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } | { ok: false; code: string; message: string } {
  const record = readGameRecord(nk, gameId);
  if (!record) {
    return { ok: false, code: "game_not_found", message: "Game was not found." };
  }

  if (record.value.status === "completed" || record.value.status === "canceled") {
    return { ok: false, code: "game_already_finished", message: "Game is already finished." };
  }

  const seat = findSeat(record.value.playerSeats, player.id);
  if (!seat) {
    return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
  }

  updateSeatConnection(nk, gameId, player.id, true);
  return {
    ok: true,
    playerSeat: {
      ...seat,
      connectionStatus: "connected",
      lastSeenAt: new Date().toISOString()
    },
    snapshot: requireLatestSnapshot(nk, gameId)
  };
}

export function getSeatForPlayer(nk: Nakama, gameId: string, playerId: string): RuntimePlayerSeat | null {
  const record = readGameRecord(nk, gameId);
  return record ? findSeat(record.value.playerSeats, playerId) : null;
}

export function getSeatsForGame(nk: Nakama, gameId: string): RuntimePlayerSeat[] {
  const record = readGameRecord(nk, gameId);
  return record ? copyPlayerSeats(record.value.playerSeats) : [];
}

export function requireLatestSnapshot(nk: Nakama, gameId: string): RuntimeGameSnapshot {
  const snapshot = loadLatestSnapshot(nk, gameId);
  if (!snapshot) {
    throw makeNakamaError("Game snapshot was not found.", nkruntime.Codes.NOT_FOUND);
  }

  return snapshot;
}

export function loadLatestSnapshot(nk: Nakama, gameId: string): RuntimeGameSnapshot | null {
  const record = readGameRecord(nk, gameId);
  return record ? cloneSnapshot(record.value.snapshot) : null;
}

export function persistAcceptedMove(
  nk: Nakama,
  accepted: RuntimeMoveAcceptedResult
): void {
  const record = requireGameRecord(nk, accepted.move.gameId);
  const snapshot = cloneSnapshot(accepted.snapshot);
  const scores = copyScores(snapshot.scores);

  record.value.status = snapshot.status;
  record.value.grid = { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns };
  record.value.playerSeats = copyPlayerSeats(snapshot.playerSeats);
  record.value.scores = scores;
  record.value.snapshot = snapshot;
  record.value.moves = copyMoves(record.value.moves).concat([accepted.move]);
  record.value.updatedAt = snapshot.updatedAt;
  record.value.startedAt = snapshot.startedAt;
  record.value.completedAt = snapshot.completedAt;

  if (accepted.gameResult) {
    record.value.outcome = copyGameResult(accepted.gameResult);
  }

  writeGameRecord(nk, record);
}

export function getStoredMatchId(nk: Nakama, gameId: string): string | null {
  const record = readGameRecord(nk, gameId);
  return record && record.value.currentMatchId ? record.value.currentMatchId : null;
}

export function storeMatchId(nk: Nakama, gameId: string, matchId: string): void {
  const record = requireGameRecord(nk, gameId);
  record.value.currentMatchId = matchId;
  record.value.updatedAt = new Date().toISOString();
  writeGameRecord(nk, record);
}

function readPlayer(nk: Nakama, playerId: string): RuntimePlayerStorageValue | null {
  const objects = nk.storageRead([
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

function playerStorageToRecord(player: RuntimePlayerStorageValue): RuntimePlayerRecord {
  return {
    id: player.playerId,
    displayName: player.displayName,
    nakamaUserId: player.nakamaUserId,
    createdAt: player.createdAt,
    lastSeenAt: player.lastSeenAt
  };
}

function writeNewGame(nk: Nakama, game: RuntimeGameStorageValue): void {
  nk.storageWrite([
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

function writeGameRecord(nk: Nakama, record: RuntimeGameStorageRecord): void {
  nk.storageWrite([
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

function requireGameRecord(nk: Nakama, gameId: string): RuntimeGameStorageRecord {
  const record = readGameRecord(nk, gameId);
  if (!record) {
    throw makeNakamaError("Game was not found.", nkruntime.Codes.NOT_FOUND);
  }

  return record;
}

function readGameRecord(nk: Nakama, gameId: string): RuntimeGameStorageRecord | null {
  const objects = nk.storageRead([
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

function listGameRecords(nk: Nakama): RuntimeGameStorageRecord[] {
  const records: RuntimeGameStorageRecord[] = [];
  let cursor: string | undefined;
  let pageCount = 0;

  do {
    const page = nk.storageList(SYSTEM_USER_ID, GAME_COLLECTION, 100, cursor);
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

function sortByUpdatedAtDescending(left: RuntimeGameStorageRecord, right: RuntimeGameStorageRecord): number {
  return right.value.updatedAt.localeCompare(left.value.updatedAt);
}

function normalizeGameValue(value: RuntimeGameStorageValue): RuntimeGameStorageValue {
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

function ensureScores(scores: RuntimeScoreByPlayerId, seats: RuntimePlayerSeat[]): RuntimeScoreByPlayerId {
  const nextScores = copyScores(scores);
  for (let index = 0; index < seats.length; index += 1) {
    if (nextScores[seats[index].playerId] === undefined) {
      nextScores[seats[index].playerId] = 0;
    }
  }

  return nextScores;
}

function findSeat(seats: RuntimePlayerSeat[], playerId: string): RuntimePlayerSeat | null {
  for (let index = 0; index < seats.length; index += 1) {
    if (seats[index].playerId === playerId) {
      return { ...seats[index] };
    }
  }

  return null;
}

function cloneSnapshot(snapshot: RuntimeGameSnapshot): RuntimeGameSnapshot {
  return {
    gameId: snapshot.gameId,
    grid: { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns },
    status: snapshot.status,
    playerSeats: copyPlayerSeats(snapshot.playerSeats),
    currentTurnPlayerId: snapshot.currentTurnPlayerId,
    drawnEdges: copyEdges(snapshot.drawnEdges),
    claimedBoxes: copyClaimedBoxes(snapshot.claimedBoxes),
    scores: copyScores(snapshot.scores),
    moveCount: snapshot.moveCount,
    version: snapshot.version,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
    startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt
  };
}

function copyPlayerSeats(playerSeats: RuntimePlayerSeat[] | undefined): RuntimePlayerSeat[] {
  const seats: RuntimePlayerSeat[] = [];
  const seatList = playerSeats || [];
  for (let index = 0; index < seatList.length; index += 1) {
    seats.push({ ...seatList[index] });
  }

  return seats;
}

function copyMoves(moves: RuntimeGameStorageValue["moves"] | undefined): RuntimeGameStorageValue["moves"] {
  const copiedMoves: RuntimeGameStorageValue["moves"] = [];
  const moveList = moves || [];
  for (let index = 0; index < moveList.length; index += 1) {
    copiedMoves.push({
      gameId: moveList[index].gameId,
      sequence: moveList[index].sequence,
      playerId: moveList[index].playerId,
      edge: {
        orientation: moveList[index].edge.orientation,
        row: moveList[index].edge.row,
        column: moveList[index].edge.column
      },
      completedBoxes: moveList[index].completedBoxes.slice(0),
      createdAt: moveList[index].createdAt
    });
  }

  return copiedMoves;
}

function copyGameResult(result: RuntimeGameResult): RuntimeGameResult {
  return {
    winnerPlayerId: result.winnerPlayerId,
    draw: result.draw,
    finalScores: copyScores(result.finalScores),
    moveCount: result.moveCount,
    completedAt: result.completedAt,
    completionReason: result.completionReason || "board_filled",
    forfeitedPlayerId: result.forfeitedPlayerId
  };
}

function firstOtherSeat(seats: RuntimePlayerSeat[], playerId: string): RuntimePlayerSeat | null {
  for (let index = 0; index < seats.length; index += 1) {
    if (seats[index].playerId !== playerId) {
      return { ...seats[index] };
    }
  }

  return null;
}

function normalizeDisplayName(value: unknown, ctx: RuntimeContext): string {
  let candidate = typeof value === "string" ? value : ctx.username;
  if (!candidate || candidate.trim().length === 0) {
    candidate = "Player " + String(ctx.userId).slice(0, 8);
  }

  return candidate.trim();
}

function createGameId(): string {
  return "game-" + new Date().getTime().toString(36) + "-" + Math.floor(Math.random() * 1000000000).toString(36);
}
