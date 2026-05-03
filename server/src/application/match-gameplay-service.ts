import type {
  GameRepository,
  LobbyEventPublisher,
  PlayerRepository
} from "../domain/contracts";
import { Game } from "../domain/game";
import type {
  RuntimeConnectionStatus,
  RuntimeGameSnapshot,
  RuntimeMoveIntent,
  RuntimeMoveRejectedCode,
  RuntimePlayerRecord,
  RuntimePlayerSeat
} from "../runtime/types";

export class MatchGameplayService {
  constructor(
    private readonly games: GameRepository,
    private readonly players: PlayerRepository,
    private readonly lobbyEvents: LobbyEventPublisher
  ) {}

  initialize(gameId: string): RuntimeGameSnapshot {
    return this.games.require(gameId).value.snapshot;
  }

  authorizeJoin(
    gameId: string,
    nakamaUserId: string
  ): { ok: true; player: RuntimePlayerRecord; seat: RuntimePlayerSeat; snapshot: RuntimeGameSnapshot } | { ok: false; message: string } {
    const player = this.players.findByNakamaUserId(nakamaUserId);
    if (!player) {
      return { ok: false, message: "Player is not registered." };
    }

    const record = this.games.require(gameId);
    if (record.value.status === "completed" || record.value.status === "canceled") {
      return { ok: false, message: "Game is already finished." };
    }

    const seat = findSeat(record.value.playerSeats, player.id);
    if (!seat) {
      return { ok: false, message: "Player is not seated in this game." };
    }

    return { ok: true, player, seat, snapshot: record.value.snapshot };
  }

  connect(
    gameId: string,
    nakamaUserId: string
  ): { ok: true; player: RuntimePlayerRecord; snapshot: RuntimeGameSnapshot } | { ok: false } {
    return this.updateConnection(gameId, nakamaUserId, true);
  }

  disconnect(
    gameId: string,
    nakamaUserId: string
  ): { ok: true; player: RuntimePlayerRecord; snapshot: RuntimeGameSnapshot } | { ok: false } {
    return this.updateConnection(gameId, nakamaUserId, false);
  }

  submitMove(
    gameId: string,
    senderNakamaUserId: string,
    intent: RuntimeMoveIntent
  ): SubmitMoveServiceResult {
    if (intent.gameId !== gameId) {
      return rejected(intent.playerId, "invalid_message", "Move intent gameId does not match this match.", 0);
    }

    const senderPlayer = this.players.findByNakamaUserId(senderNakamaUserId);
    if (!senderPlayer || senderPlayer.id !== intent.playerId) {
      return rejected(intent.playerId, "player_not_seated", "Move sender does not match a seated player.", 0);
    }

    const record = this.games.require(gameId);
    const game = Game.fromStorage(record.value);
    const result = game.applyMove(intent, new Date().toISOString());
    if (!result.ok) {
      return { ok: false, playerId: intent.playerId, code: result.code, reason: result.reason, currentVersion: result.snapshotVersion, snapshot: record.value.snapshot };
    }

    record.value = game.toStorage();
    try {
      this.games.save(record);
    } catch (error) {
      return rejected(intent.playerId, "internal_error", "Move could not be persisted.", record.value.snapshot.version, record.value.snapshot);
    }

    if (result.gameResult) {
      this.lobbyEvents.publish("game_completed", gameId, "completed");
    }

    return {
      ok: true,
      snapshot: result.snapshot,
      move: result.move,
      completedBoxes: result.completedBoxes,
      gameResult: result.gameResult
    };
  }

  forfeit(
    gameId: string,
    senderNakamaUserId: string,
    playerId: string
  ): ForfeitServiceResult {
    const senderPlayer = this.players.findByNakamaUserId(senderNakamaUserId);
    if (!senderPlayer || senderPlayer.id !== playerId) {
      return rejected(playerId, "player_not_seated", "Forfeit sender does not match a seated player.", 0);
    }

    const record = this.games.load(gameId);
    if (!record) {
      return rejected(playerId, "game_not_found", "Game was not found.", 0);
    }

    const game = Game.fromStorage(record.value);
    const forfeited = game.completeByForfeit(playerId, new Date().toISOString());
    if (!forfeited.ok) {
      return rejected(
        playerId,
        forfeitErrorToRejectedCode(forfeited.code),
        forfeited.message,
        record.value.snapshot.version,
        record.value.snapshot
      );
    }

    record.value = game.toStorage();
    this.games.save(record);
    this.players.touch(playerId);
    this.lobbyEvents.publish("game_completed", gameId, "completed");

    return {
      ok: true,
      snapshot: forfeited.snapshot,
      result: forfeited.result
    };
  }

  private updateConnection(
    gameId: string,
    nakamaUserId: string,
    connected: boolean
  ): { ok: true; player: RuntimePlayerRecord; snapshot: RuntimeGameSnapshot } | { ok: false } {
    const player = this.players.findByNakamaUserId(nakamaUserId);
    if (!player) {
      return { ok: false };
    }

    const record = this.games.load(gameId);
    if (!record) {
      return { ok: false };
    }

    const game = Game.fromStorage(record.value);
    const seat = connected
      ? game.connectSeat(player.id, new Date().toISOString())
      : game.disconnectSeat(player.id, new Date().toISOString());
    if (!seat) {
      return { ok: false };
    }

    record.value = game.toStorage();
    this.games.save(record);
    this.players.touch(player.id);
    return { ok: true, player, snapshot: game.snapshot };
  }
}

export type SubmitMoveServiceResult =
  | {
      ok: true;
      snapshot: RuntimeGameSnapshot;
      move: { sequence: number };
      completedBoxes: unknown[];
      gameResult?: {
        finalScores: { [playerId: string]: number };
        moveCount: number;
      };
    }
  | RejectedServiceResult;

export type ForfeitServiceResult =
  | {
      ok: true;
      snapshot: RuntimeGameSnapshot;
      result: {
        finalScores: { [playerId: string]: number };
        moveCount: number;
      };
    }
  | RejectedServiceResult;

export interface RejectedServiceResult {
  ok: false;
  playerId: string;
  code: RuntimeMoveRejectedCode;
  reason: string;
  currentVersion: number;
  snapshot?: RuntimeGameSnapshot;
}

function rejected(
  playerId: string,
  code: RuntimeMoveRejectedCode,
  reason: string,
  currentVersion: number,
  snapshot?: RuntimeGameSnapshot
): RejectedServiceResult {
  return { ok: false, playerId, code, reason, currentVersion, snapshot };
}

function findSeat(seats: RuntimePlayerSeat[], playerId: string): RuntimePlayerSeat | null {
  for (let index = 0; index < seats.length; index += 1) {
    if (seats[index].playerId === playerId) {
      return { ...seats[index] };
    }
  }

  return null;
}

function forfeitErrorToRejectedCode(code: string): RuntimeMoveRejectedCode {
  if (
    code === "game_not_found" ||
    code === "game_not_active" ||
    code === "game_already_finished" ||
    code === "player_not_seated" ||
    code === "invalid_game_state"
  ) {
    return code;
  }

  return "internal_error";
}
