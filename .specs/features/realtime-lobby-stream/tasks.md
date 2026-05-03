# Realtime Lobby Stream Tasks

**Spec**: `.specs/features/realtime-lobby-stream/spec.md`
**Status**: Implemented

---

## Task Breakdown

### T1: Feature Docs

- [x] Create feature spec and task files for Nakama stream-backed lobby
      updates.

### T2: Shared Contracts

- [x] Add `LobbyRealtimeEvent`.
- [x] Add `LobbyRealtimeEventReason`.
- [x] Export lobby event contracts from `shared`.

### T3: Server Stream Support

- [x] Add local `nkruntime` typings for custom stream APIs.
- [x] Register `join_lobby`.
- [x] Register `leave_lobby`.
- [x] Join authenticated socket sessions to custom stream mode `8` and label
      `dots-lobby-v1`.

### T4: Server Event Publishing

- [x] Publish `game_created` after game creation persistence.
- [x] Publish `game_started` only when joining transitions waiting to active.
- [x] Publish `game_canceled` after cancellation persistence.
- [x] Publish `game_completed` after board-filled and forfeit persistence.

### T5: Client Service Layer

- [x] Maintain a dedicated lobby socket separate from the match socket.
- [x] Decode `onstreamdata` into shared lobby events.
- [x] Join the lobby stream with socket RPC `join_lobby`.
- [x] Leave and close the lobby stream before entering match realtime.

### T6: React Lobby Lifecycle

- [x] Connect the lobby stream after session restore or login.
- [x] Silently refresh lobby lists after stream invalidation events.
      Superseded by T6B coalesced refresh behavior.
- [x] Reconnect the lobby stream after returning to lobby.
- [x] Keep game-view players disconnected from lobby updates.

### T6B: Lobby Refresh Coalescing

- [x] Treat stream events as dirty signals that schedule a coalesced silent
      `list_games` refresh.
- [x] Use a `500ms` coalescing window plus `0-250ms` jitter for scheduled
      stream-triggered refreshes.
- [x] Prevent parallel stream-triggered `list_games` calls.
- [x] Queue exactly one follow-up refresh when events arrive during an
      in-flight stream-triggered refresh.
- [x] Keep Manual Refresh, login/session restore refresh, and return-to-lobby
      refresh immediate.
- [x] Keep currently rendered lobby lists visible when a silent refresh fails.
- [x] Cancel pending scheduled refreshes and ignore stale in-flight refreshes
      when leaving the lobby context.

### T7: Docs and Verification

- [x] Update README, roadmap, technical design, and feature docs.
- [x] Run `pnpm build`.
- [x] Run `pnpm test`.
- [x] Run `pnpm lint`.
