import type { PersistentMatchState } from "../../runtime/match-state";
import { NakamaAdapterFactory } from "./nakama-adapter-factory";

function createHandler(nk: Nakama) {
  return new NakamaAdapterFactory(nk).createMatchHandlerAdapter().handler;
}

export function dotsMatchInit(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  params: nkruntime.JsonMap
): { state: PersistentMatchState; tickRate: number; label: string } {
  return createHandler(nk).matchInit(ctx, logger, nk, params);
}

export function dotsMatchJoinAttempt(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  presence: nkruntime.Presence,
  metadata: nkruntime.JsonMap
): { state: PersistentMatchState; accept: boolean; rejectMessage?: string } | null {
  return createHandler(nk).matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata);
}

export function dotsMatchJoin(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  presences: nkruntime.Presence[]
): { state: PersistentMatchState } | null {
  return createHandler(nk).matchJoin(ctx, logger, nk, dispatcher, tick, state, presences);
}

export function dotsMatchLeave(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  presences: nkruntime.Presence[]
): { state: PersistentMatchState } | null {
  return createHandler(nk).matchLeave(ctx, logger, nk, dispatcher, tick, state, presences);
}

export function dotsMatchLoop(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  messages: nkruntime.MatchMessage[]
): { state: PersistentMatchState } | null {
  return createHandler(nk).matchLoop(ctx, logger, nk, dispatcher, tick, state, messages);
}

export function dotsMatchTerminate(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  graceSeconds: number
): { state: PersistentMatchState } | null {
  return createHandler(nk).matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds);
}

export function dotsMatchSignal(
  ctx: RuntimeContext,
  logger: Logger,
  nk: Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: PersistentMatchState,
  data: string
): { state: PersistentMatchState; data?: string } | null {
  return createHandler(nk).matchSignal(ctx, logger, nk, dispatcher, tick, state, data);
}

export const dotsMatchHandler: nkruntime.MatchHandler<PersistentMatchState> = {
  matchInit: dotsMatchInit,
  matchJoinAttempt: dotsMatchJoinAttempt,
  matchJoin: dotsMatchJoin,
  matchLeave: dotsMatchLeave,
  matchLoop: dotsMatchLoop,
  matchTerminate: dotsMatchTerminate,
  matchSignal: dotsMatchSignal
};
