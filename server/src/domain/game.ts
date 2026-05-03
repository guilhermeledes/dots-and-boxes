import { applyRuntimeMove, createRuntimeInitialSnapshot } from "../runtime/rules";
import {
  MAX_V1_PLAYERS
} from "../runtime/types";
import type {
  RuntimeGameResult,
  RuntimeGameSnapshot,
  RuntimeGameStorageValue,
  RuntimeGridDimensions,
  RuntimeMoveAcceptedResult,
  RuntimeMoveIntent,
  RuntimePlayerRecord,
  RuntimePlayerSeat,
  RuntimeScoreByPlayerId
} from "../runtime/types";
import type { GameCommandResult, SubmitMoveResult } from "./contracts";

export class Game {
  private constructor(private readonly value: RuntimeGameStorageValue) {}

  static createWaiting(
    gameId: string,
    player: RuntimePlayerRecord,
    grid: RuntimeGridDimensions,
    now: string
  ): { game: Game; playerSeat: RuntimePlayerSeat } {
    const playerSeat: RuntimePlayerSeat = {
      playerId: player.id,
      seatIndex: 0,
      displayName: player.displayName,
      connectionStatus: "connected",
      joinedAt: now,
      lastSeenAt: now
    };
    const snapshot = createRuntimeInitialSnapshot(gameId, grid, [playerSeat], "waiting", now);
    const value: RuntimeGameStorageValue = {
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

    return { game: new Game(value), playerSeat };
  }

  static fromStorage(value: RuntimeGameStorageValue): Game {
    return new Game(value);
  }

  toStorage(): RuntimeGameStorageValue {
    return this.value;
  }

  get snapshot(): RuntimeGameSnapshot {
    return this.value.snapshot;
  }

  seatPlayer(
    player: RuntimePlayerRecord,
    now: string
  ): GameCommandResult<{ playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot; startedGame: boolean }> {
    if (this.value.status === "completed" || this.value.status === "canceled") {
      return { ok: false, code: "game_already_finished", message: "Game is already finished." };
    }

    const existingSeat = findSeat(this.value.playerSeats, player.id);
    if (existingSeat) {
      const playerSeat = this.connectSeat(player.id, now);
      return {
        ok: true,
        playerSeat: playerSeat || { ...existingSeat, connectionStatus: "connected", lastSeenAt: now },
        snapshot: this.value.snapshot,
        startedGame: false
      };
    }

    if (this.value.status !== "waiting") {
      return { ok: false, code: "game_not_joinable", message: "Game is not waiting for new players." };
    }

    if (this.value.playerSeats.length >= MAX_V1_PLAYERS) {
      return { ok: false, code: "game_full", message: "Game is full." };
    }

    const playerSeat: RuntimePlayerSeat = {
      playerId: player.id,
      seatIndex: this.value.playerSeats.length,
      displayName: player.displayName,
      connectionStatus: "connected",
      joinedAt: now,
      lastSeenAt: now
    };

    this.value.playerSeats = copyPlayerSeats(this.value.playerSeats).concat([playerSeat]);
    let startedGame = false;
    if (this.value.playerSeats.length >= MAX_V1_PLAYERS) {
      this.start(now);
      startedGame = true;
    }

    this.value.snapshot.playerSeats = copyPlayerSeats(this.value.playerSeats);
    this.value.snapshot.status = this.value.status;
    this.value.snapshot.updatedAt = now;
    this.value.snapshot.version += 1;
    this.value.updatedAt = now;
    this.value.scores = ensureScores(this.value.scores, this.value.playerSeats);
    this.value.snapshot.scores = copyScores(this.value.scores);

    return { ok: true, playerSeat, snapshot: this.value.snapshot, startedGame };
  }

  rejoinSeat(
    player: RuntimePlayerRecord,
    now: string
  ): GameCommandResult<{ playerSeat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot }> {
    if (this.value.status === "completed" || this.value.status === "canceled") {
      return { ok: false, code: "game_already_finished", message: "Game is already finished." };
    }

    const seat = findSeat(this.value.playerSeats, player.id);
    if (!seat) {
      return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
    }

    const playerSeat = this.connectSeat(player.id, now);
    return {
      ok: true,
      playerSeat: playerSeat || { ...seat, connectionStatus: "connected", lastSeenAt: now },
      snapshot: this.value.snapshot
    };
  }

  cancel(playerId: string, now: string): GameCommandResult<{}> {
    if (this.value.status === "completed" || this.value.status === "canceled") {
      return { ok: false, code: "game_already_finished", message: "Game is already finished." };
    }

    if (!findSeat(this.value.playerSeats, playerId)) {
      return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
    }

    if (this.value.status !== "waiting") {
      return { ok: false, code: "game_not_cancelable", message: "Only waiting games can be canceled." };
    }

    this.value.status = "canceled";
    this.value.updatedAt = now;
    this.value.snapshot = {
      ...cloneSnapshot(this.value.snapshot),
      status: "canceled",
      updatedAt: now,
      version: this.value.snapshot.version + 1
    };

    return { ok: true };
  }

  connectSeat(playerId: string, now: string): RuntimePlayerSeat | null {
    return this.updateSeatConnection(playerId, true, now);
  }

  disconnectSeat(playerId: string, now: string): RuntimePlayerSeat | null {
    return this.updateSeatConnection(playerId, false, now);
  }

  applyMove(intent: RuntimeMoveIntent, now: string): SubmitMoveResult {
    const result = applyRuntimeMove(this.value.snapshot, intent, now);
    if (result.status === "rejected") {
      return { ok: false, ...result };
    }

    this.persistAcceptedMove(result);
    return { ok: true, ...result };
  }

  completeByForfeit(
    forfeitedPlayerId: string,
    now: string
  ): GameCommandResult<{ snapshot: RuntimeGameSnapshot; result: RuntimeGameResult }> {
    if (this.value.status === "completed" || this.value.status === "canceled") {
      return { ok: false, code: "game_already_finished", message: "Game is already finished." };
    }

    if (this.value.status !== "active") {
      return { ok: false, code: "game_not_active", message: "Only active games can be forfeited." };
    }

    if (!findSeat(this.value.playerSeats, forfeitedPlayerId)) {
      return { ok: false, code: "player_not_seated", message: "Player is not seated in this game." };
    }

    const winnerSeat = firstOtherSeat(this.value.playerSeats, forfeitedPlayerId);
    if (!winnerSeat) {
      return { ok: false, code: "invalid_game_state", message: "Forfeit requires an opponent." };
    }

    const snapshot = cloneSnapshot(this.value.snapshot);
    snapshot.status = "completed";
    snapshot.currentTurnPlayerId = undefined;
    snapshot.updatedAt = now;
    snapshot.completedAt = now;
    snapshot.version += 1;
    snapshot.playerSeats = copyPlayerSeats(this.value.playerSeats);
    snapshot.scores = copyScores(this.value.scores);

    const result: RuntimeGameResult = {
      winnerPlayerId: winnerSeat.playerId,
      draw: false,
      finalScores: copyScores(snapshot.scores),
      moveCount: snapshot.moveCount,
      completedAt: now,
      completionReason: "forfeit",
      forfeitedPlayerId
    };

    this.value.status = "completed";
    this.value.snapshot = snapshot;
    this.value.scores = copyScores(snapshot.scores);
    this.value.playerSeats = copyPlayerSeats(snapshot.playerSeats);
    this.value.outcome = copyGameResult(result);
    this.value.updatedAt = now;
    this.value.completedAt = now;

    return { ok: true, snapshot, result };
  }

  private start(now: string): void {
    this.value.status = "active";
    this.value.startedAt = this.value.startedAt || now;
    this.value.snapshot.status = "active";
    this.value.snapshot.startedAt = this.value.startedAt;
    this.value.snapshot.currentTurnPlayerId =
      this.value.snapshot.currentTurnPlayerId || this.value.playerSeats[0].playerId;
  }

  private updateSeatConnection(playerId: string, connected: boolean, now: string): RuntimePlayerSeat | null {
    let updatedSeat: RuntimePlayerSeat | null = null;
    for (let index = 0; index < this.value.playerSeats.length; index += 1) {
      if (this.value.playerSeats[index].playerId !== playerId) {
        continue;
      }

      updatedSeat = {
        ...this.value.playerSeats[index],
        connectionStatus: connected ? "connected" : "disconnected",
        lastSeenAt: now
      };
      this.value.playerSeats[index] = updatedSeat;
    }

    if (!updatedSeat) {
      return null;
    }

    this.value.snapshot.playerSeats = copyPlayerSeats(this.value.playerSeats);
    this.value.updatedAt = now;
    return updatedSeat;
  }

  private persistAcceptedMove(accepted: RuntimeMoveAcceptedResult): void {
    const snapshot = cloneSnapshot(accepted.snapshot);
    const scores = copyScores(snapshot.scores);

    this.value.status = snapshot.status;
    this.value.grid = { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns };
    this.value.playerSeats = copyPlayerSeats(snapshot.playerSeats);
    this.value.scores = scores;
    this.value.snapshot = snapshot;
    this.value.moves = copyMoves(this.value.moves).concat([accepted.move]);
    this.value.updatedAt = snapshot.updatedAt;
    this.value.startedAt = snapshot.startedAt;
    this.value.completedAt = snapshot.completedAt;

    if (accepted.gameResult) {
      this.value.outcome = copyGameResult(accepted.gameResult);
    }
  }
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

function firstOtherSeat(seats: RuntimePlayerSeat[], playerId: string): RuntimePlayerSeat | null {
  for (let index = 0; index < seats.length; index += 1) {
    if (seats[index].playerId !== playerId) {
      return { ...seats[index] };
    }
  }

  return null;
}

export function cloneSnapshot(snapshot: RuntimeGameSnapshot): RuntimeGameSnapshot {
  return {
    gameId: snapshot.gameId,
    grid: { dotRows: snapshot.grid.dotRows, dotColumns: snapshot.grid.dotColumns },
    status: snapshot.status,
    playerSeats: copyPlayerSeats(snapshot.playerSeats),
    currentTurnPlayerId: snapshot.currentTurnPlayerId,
    drawnEdges: snapshot.drawnEdges.map((edge) => ({ ...edge })),
    claimedBoxes: snapshot.claimedBoxes.map((box) => ({ ...box })),
    scores: copyScores(snapshot.scores),
    moveCount: snapshot.moveCount,
    version: snapshot.version,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
    startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt
  };
}

export function copyPlayerSeats(playerSeats: RuntimePlayerSeat[] | undefined): RuntimePlayerSeat[] {
  const seats: RuntimePlayerSeat[] = [];
  const seatList = playerSeats || [];
  for (let index = 0; index < seatList.length; index += 1) {
    seats.push({ ...seatList[index] });
  }

  return seats;
}

export function copyScores(scores: RuntimeScoreByPlayerId | undefined): RuntimeScoreByPlayerId {
  const copiedScores: RuntimeScoreByPlayerId = {};
  const playerIds = Object.keys(scores || {});
  for (let index = 0; index < playerIds.length; index += 1) {
    copiedScores[playerIds[index]] = (scores as RuntimeScoreByPlayerId)[playerIds[index]];
  }

  return copiedScores;
}

export function copyGameResult(result: RuntimeGameResult): RuntimeGameResult {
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
