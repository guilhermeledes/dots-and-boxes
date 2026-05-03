import type {
  PlayerConnectionStatus,
  GameSnapshot,
  MoveRejectedCode
} from "shared";
import { REALTIME_OPCODES } from "shared";
import { type JsonMap, sendServerMessage } from "../../runtime/json";

export class MatchMessagePublisher {
  publishSnapshot(
    dispatcher: nkruntime.MatchDispatcher,
    snapshot: GameSnapshot,
    reason: "joined" | "move_accepted" | "completed"
  ): void {
    sendServerMessage(
      dispatcher,
      REALTIME_OPCODES.GAME_SNAPSHOT,
      {
        type: "game_snapshot",
        snapshot,
        reason
      },
      null
    );
  }

  publishCompleted(
    dispatcher: nkruntime.MatchDispatcher,
    gameId: string,
    finalSnapshot: GameSnapshot,
    result: JsonMap
  ): void {
    sendServerMessage(
      dispatcher,
      REALTIME_OPCODES.GAME_COMPLETED,
      {
        type: "game_completed",
        gameId,
        finalSnapshot,
        result,
        finalScores: result.finalScores,
        moveCount: result.moveCount
      },
      null
    );
  }

  rejectMove(
    dispatcher: nkruntime.MatchDispatcher,
    gameId: string,
    playerId: string,
    code: MoveRejectedCode,
    reason: string,
    currentVersion: number,
    presences: nkruntime.Presence[]
  ): void {
    sendServerMessage(
      dispatcher,
      REALTIME_OPCODES.MOVE_REJECTED,
      {
        type: "move_rejected",
        gameId,
        playerId,
        code,
        reason,
        currentVersion
      },
      presences
    );
  }

  publishPresence(
    dispatcher: nkruntime.MatchDispatcher,
    gameId: string,
    playerId: string,
    connectionStatus: PlayerConnectionStatus
  ): void {
    sendServerMessage(
      dispatcher,
      REALTIME_OPCODES.PLAYER_PRESENCE,
      {
        type: "player_presence",
        gameId,
        playerId,
        connectionStatus
      },
      null
    );
  }
}
