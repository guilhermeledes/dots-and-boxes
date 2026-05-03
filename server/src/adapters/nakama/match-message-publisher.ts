import {
  OPCODE_GAME_COMPLETED,
  OPCODE_GAME_SNAPSHOT,
  OPCODE_MOVE_REJECTED,
  OPCODE_PLAYER_PRESENCE
} from "../../runtime/types";
import type {
  RuntimeConnectionStatus,
  RuntimeGameSnapshot,
  RuntimeJsonMap,
  RuntimeMoveRejectedCode
} from "../../runtime/types";
import { sendServerMessage } from "../../runtime/json";

export class MatchMessagePublisher {
  publishSnapshot(
    dispatcher: nkruntime.MatchDispatcher,
    snapshot: RuntimeGameSnapshot,
    reason: "joined" | "move_accepted" | "completed"
  ): void {
    sendServerMessage(
      dispatcher,
      OPCODE_GAME_SNAPSHOT,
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
    finalSnapshot: RuntimeGameSnapshot,
    result: RuntimeJsonMap
  ): void {
    sendServerMessage(
      dispatcher,
      OPCODE_GAME_COMPLETED,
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
    code: RuntimeMoveRejectedCode,
    reason: string,
    currentVersion: number,
    presences: nkruntime.Presence[]
  ): void {
    sendServerMessage(
      dispatcher,
      OPCODE_MOVE_REJECTED,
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
    connectionStatus: RuntimeConnectionStatus
  ): void {
    sendServerMessage(
      dispatcher,
      OPCODE_PLAYER_PRESENCE,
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
