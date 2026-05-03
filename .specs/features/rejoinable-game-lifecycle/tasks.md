# Rejoinable Game Lifecycle Tasks

**Spec**: `.specs/features/rejoinable-game-lifecycle/spec.md`
**Status**: Implemented

---

## Task Breakdown

### T1: Feature Docs

- [x] Create feature spec and task files for rejoinable games, explicit cancel,
      and forfeit behavior.

### T2: Shared Contracts

- [x] Add `canceled` game status.
- [x] Add board-filled and forfeit completion reasons.
- [x] Add `openGames` and `myGames` list response sections while keeping
      `games` as an `openGames` compatibility alias.
- [x] Add cancel RPC and forfeit realtime message types.
- [x] Add lifecycle lobby error codes.

### T3: Server Lobby Listing

- [x] Return `openGames` as waiting, not full, and not already seated by the
      current player.
- [x] Return `myGames` as waiting or active games where the player is seated.
- [x] Sort both lists by `updatedAt` descending.
- [x] Exclude completed and canceled games.

### T4: Cancel Waiting Room

- [x] Register `cancel_game`.
- [x] Validate authenticated player identity and durable seat.
- [x] Allow only waiting games.
- [x] Mark game and snapshot `canceled` with updated timestamp.

### T5: Active Forfeit

- [x] Handle `forfeit_game` realtime messages.
- [x] Validate sender identity and active seated game.
- [x] Complete the durable game by forfeit with opponent as winner.
- [x] Persist outcome before broadcasting completion.

### T6: Client Service Layer

- [x] Return split lobby lists from `listGames`.
- [x] Add `cancelGame`.
- [x] Add `forfeitGame`.
- [x] Register the new RPC and opcode usage.

### T7: Lobby UI

- [x] Split lobby into `My games` and `Open games`.
- [x] Show `Rejoin` for my games.
- [x] Show `Cancel room` only for waiting my games.
- [x] Keep public `Join` only for open waiting games.

### T8: Game UI

- [x] Keep `Lobby` as soft navigation.
- [x] Add `Cancel room` in waiting games.
- [x] Add `Give up` in active games.

### T9: Restore Behavior

- [x] Restore sessions to the lobby after refresh.
- [x] Refresh lobby lists and show a notice when rejoinable games exist.

### T10: Docs and Verification

- [x] Update README and roadmap with the new lifecycle model.
- [x] Run `pnpm build`.
- [x] Run `pnpm test`.
- [x] Run `pnpm lint`.
