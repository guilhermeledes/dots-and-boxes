# Core Game Engine Tasks

**Spec**: `.specs/features/core-game-engine/spec.md`
**Design source**: `.specs/project/TECHNICAL_DESIGN.md`
**Status**: Complete

---

## Execution Plan

### Phase 1: Rules API Foundation

```text
T1 -> T2 -> T3
```

### Phase 2: Move Application

```text
T3 -> T4 -> T5 -> T6
```

### Phase 3: Coverage and Exports

```text
T2 + T3 + T4 + T5 + T6 -> T7 -> T8
```

---

## Worktree and Subagent Plan

**Worktree**: `../arkadium-rules`
**Branch**: `feat/core-game-engine`
**Owner**: rules-engine worker subagent
**Write scope**: `shared/src/rules.ts`, `shared/src/rules.test.ts`,
`shared/src/index.ts`, and `shared/src/move.ts` only if adding an
`invalid_game_state` rejection code.

The worker is not alone in the codebase. It must not revert edits made by other
branches and must keep the shared public API stable for server and client
workers.

---

## Task Breakdown

### T1: Define Rules API and Result Types

**What**: Add the public rules engine API, accepted/rejected result types, and
rule options.
**Where**: `shared/src/rules.ts`
**Depends on**: None
**Reuses**: `shared/src/game.ts`, `shared/src/move.ts`,
`shared/src/player.ts`, `shared/src/snapshot.ts`
**Requirement**: CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] `createInitialSnapshot`, `applyMove`, and canonical helper signatures are
      defined.
- [x] Accepted and rejected result shapes include enough data for Nakama
      runtime persistence and broadcasts.
- [x] Invalid grid dimensions are specified to throw `RangeError`.
- [x] `applyMove` is specified to validate `knownVersion` and return
      `stale_snapshot` on mismatch.

**Tests**: none
**Gate**: `pnpm --filter shared build` succeeds.
**Commit**: `feat(shared): add dots and boxes rules engine`

---

### T2: Implement Canonical Edge and Grid Helpers

**What**: Implement deterministic helpers for edge keys, bounds checks, total
legal edge count, and adjacent-box lookup.
**Where**: `shared/src/rules.ts`, `shared/src/rules.test.ts`
**Depends on**: T1
**Reuses**: `EdgeId`, `BoxId`, and `GridDimensions` shared contracts.
**Requirement**: CGE-02, CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Horizontal edge bounds use `row < dotRows` and
      `column < dotColumns - 1`.
- [x] Vertical edge bounds use `row < dotRows - 1` and
      `column < dotColumns`.
- [x] Duplicate detection uses canonical orientation/row/column keys.
- [x] Unit tests cover legal horizontal and vertical edges plus out-of-bounds
      rows and columns.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T3: Implement Initial Snapshot Factory

**What**: Implement `createInitialSnapshot` for default and custom dot grids.
**Where**: `shared/src/rules.ts`, `shared/src/rules.test.ts`
**Depends on**: T2
**Reuses**: `GameSnapshot`, `PlayerSeat`, `ScoreByPlayerId`.
**Requirement**: CGE-01, CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Default grid is `5x5` dots.
- [x] Custom grids with at least `2x2` dots are accepted.
- [x] Player seats initialize score entries without assuming exactly two
      players.
- [x] Snapshot starts with empty drawn edges, empty claimed boxes, move count
      `0`, version `0`, and deterministic injected timestamps in tests.
- [x] Invalid grids throw `RangeError`.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T4: Implement Move Rejection Validation

**What**: Implement `applyMove` rejection paths without mutating the input
snapshot.
**Where**: `shared/src/rules.ts`, `shared/src/rules.test.ts`,
`shared/src/move.ts` if needed
**Depends on**: T3
**Reuses**: Existing `MoveRejectedCode` values.
**Requirement**: CGE-02, CGE-03, CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Inactive games reject with `game_not_active`.
- [x] Unseated players reject with `player_not_seated`.
- [x] Out-of-turn players reject with `not_player_turn`.
- [x] Stale known versions reject with `stale_snapshot`.
- [x] Out-of-bounds edges reject with `edge_out_of_bounds`.
- [x] Duplicate edges reject with `edge_already_drawn`.
- [x] Malformed active snapshots reject clearly, adding
      `invalid_game_state` only if necessary.
- [x] Unit tests assert rejection codes and unchanged input snapshots.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T5: Implement Accepted Move Transition and Scoring

**What**: Add immutable accepted-move state transitions for drawn edges,
completed boxes, and score updates.
**Where**: `shared/src/rules.ts`, `shared/src/rules.test.ts`
**Depends on**: T4
**Reuses**: `AcceptedMove`, `ClaimedBox`, `ScoreByPlayerId`.
**Requirement**: CGE-04, CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Accepted moves append exactly one canonical drawn edge.
- [x] One-box and two-box completions assign boxes to the active player.
- [x] Scores increase only for newly claimed boxes.
- [x] Move count and version increment once per accepted move.
- [x] Input snapshots remain unchanged.
- [x] Unit tests cover one-box and multi-box scoring.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T6: Implement Turn Progression and Game Completion

**What**: Complete turn rotation, bonus turns, and final winner/draw
resolution.
**Where**: `shared/src/rules.ts`, `shared/src/rules.test.ts`
**Depends on**: T5
**Reuses**: Ordered `playerSeats` and `GameResult`.
**Requirement**: CGE-05, CGE-06, CGE-07, CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Non-scoring moves rotate to the next seat by `seatIndex`.
- [x] Scoring moves keep the same current turn player.
- [x] Completion is detected when all legal edges are drawn.
- [x] Winner and draw results are deterministic after final scoring.
- [x] Unit tests cover normal rotation, bonus turns, final winner, and draw.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T7: Consolidate Rules Test Coverage

**What**: Replace the placeholder rules test with complete coverage for the
feature acceptance criteria.
**Where**: `shared/src/rules.test.ts`
**Depends on**: T2, T3, T4, T5, T6
**Reuses**: Rules API from T1-T6.
**Requirement**: CGE-01, CGE-02, CGE-03, CGE-04, CGE-05, CGE-06, CGE-07,
CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Tests cover default and custom snapshots.
- [x] Tests cover invalid grids, invalid moves, duplicates, stale versions,
      and malformed active state.
- [x] Tests cover scoring, bonus turns, normal turns, winner, draw, and
      immutability.
- [x] No placeholder assertion remains.

**Tests**: unit
**Gate**: `pnpm --filter shared test` succeeds.

---

### T8: Export Rules API

**What**: Export the rules engine API from the shared package entrypoint.
**Where**: `shared/src/index.ts`
**Depends on**: T7
**Reuses**: `shared/src/rules.ts` public exports.
**Requirement**: CGE-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: rules-engine worker in `../arkadium-rules`

**Done when**:

- [x] Server and client packages can import the public rules types if needed.
- [x] Shared package exports remain type-only where possible.
- [x] Full shared and root builds pass.

**Tests**: none
**Gate**: `pnpm --filter shared build` and `pnpm build` succeed.

---

## Validation Tables

### Diagram-Definition Cross-Check

| Task | Depends on field | Execution diagram prerequisite | Result |
| --- | --- | --- | --- |
| T1 | None | Starts Phase 1 | OK |
| T2 | T1 | After T1 | OK |
| T3 | T2 | After T2 | OK |
| T4 | T3 | After T3 | OK |
| T5 | T4 | After T4 | OK |
| T6 | T5 | After T5 | OK |
| T7 | T2, T3, T4, T5, T6 | After rules behavior exists | OK |
| T8 | T7 | Final export phase | OK |

### Test Co-Location Validation

| Task | Creates or modifies tested behavior? | Tests field | Gate | Result |
| --- | --- | --- | --- | --- |
| T1 | API types only | none | shared build | OK |
| T2 | Edge helpers | unit | shared test | OK |
| T3 | Snapshot factory | unit | shared test | OK |
| T4 | Rejection behavior | unit | shared test | OK |
| T5 | Accepted transition and scoring | unit | shared test | OK |
| T6 | Turns and completion | unit | shared test | OK |
| T7 | Test coverage only | unit | shared test | OK |
| T8 | Exports only | none | shared build, root build | OK |

### Requirement Coverage

| Requirement ID | Covered by | Status |
| --- | --- | --- |
| CGE-01 | T3, T7 | Complete |
| CGE-02 | T2, T4, T7 | Complete |
| CGE-03 | T4, T7 | Complete |
| CGE-04 | T5, T7 | Complete |
| CGE-05 | T6, T7 | Complete |
| CGE-06 | T6, T7 | Complete |
| CGE-07 | T6, T7 | Complete |
| CGE-08 | T1, T2, T3, T4, T5, T6, T8 | Complete |

**Coverage:** 8 total, 8 mapped to tasks, 0 unmapped.
