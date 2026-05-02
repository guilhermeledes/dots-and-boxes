# Core Game Engine Specification

## Problem Statement

The project has shared contracts and a placeholder rules test path, but it does
not yet have authoritative Dots and Boxes state-transition logic. Without a
deterministic rules engine, the Nakama runtime and browser client would need to
duplicate validation, scoring, and turn behavior.

This feature defines the pure server-side game engine for line validation,
box claiming, scoring, turn progression, bonus turns, and final resolution.

## Goals

- [x] Create initial game snapshots for configurable dot grids, defaulting to
      `5x5` dots.
- [x] Apply move intents through pure deterministic functions.
- [x] Validate edge bounds, duplicate edges, player seating, game status, and
      turn ownership.
- [x] Claim completed boxes, update scores, award bonus turns, and rotate turns
      correctly.
- [x] Resolve completed games with winner or draw state.
- [x] Cover rules behavior with focused unit tests.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Nakama match runtime integration | Covered by persistent multiplayer gameplay. |
| Storage Engine persistence writes | Covered by persistent multiplayer gameplay. |
| Browser board rendering | Covered by persistent multiplayer gameplay. |
| Timers, forfeits, or reconnect policy | Covered by future lifecycle work, not rules correctness. |
| Full support for more than two v1 players | v1 is two-player, while contracts remain extensible. |

---

## User Stories

### P1: Initial Authoritative Snapshot - MVP

**User Story**: As the server runtime, I want to create a valid initial game
snapshot so that every game starts from one canonical state.

**Why P1**: Lobby, persistence, recovery, and client rendering all depend on
the same initial state shape.

**Acceptance Criteria**:

1. WHEN no grid dimensions are provided THEN the system SHALL create a `5x5`
   dot grid snapshot.
2. WHEN valid grid dimensions are provided THEN the system SHALL create a
   snapshot using those dimensions.
3. WHEN an initial snapshot is created THEN the system SHALL initialize waiting
   or active game status, empty drawn edges, empty claimed boxes, zero scores,
   move count `0`, and version `0`.
4. WHEN player seats are provided THEN the system SHALL initialize score
   entries for every seated player without hard-coding exactly two scores.

**Independent Test**: A unit test can create a default snapshot and assert grid,
status, move count, version, empty board state, and initialized scores.

---

### P1: Move Validation - MVP

**User Story**: As the server runtime, I want the rules engine to reject invalid
move intents so that clients cannot corrupt authoritative game state.

**Why P1**: The challenge requires server-authoritative validation and
duplicate/out-of-turn rejection.

**Acceptance Criteria**:

1. WHEN a horizontal or vertical edge is inside the canonical grid bounds THEN
   the system SHALL allow it to proceed to rule application.
2. WHEN an edge is outside valid bounds THEN the system SHALL reject it with
   `edge_out_of_bounds`.
3. WHEN an edge was already drawn THEN the system SHALL reject it with
   `edge_already_drawn`.
4. WHEN the snapshot is not active THEN the system SHALL reject the move with
   `game_not_active`.
5. WHEN the player is not seated in the game THEN the system SHALL reject the
   move with `player_not_seated`.
6. WHEN the player is seated but not the current turn player THEN the system
   SHALL reject the move with `not_player_turn`.

**Independent Test**: Unit tests can call `applyMove` with invalid snapshots or
move intents and assert rejection codes plus unchanged snapshot state.

---

### P1: Box Claiming and Scoring - MVP

**User Story**: As a player, I want completed boxes to be assigned to the
player who drew the fourth side so that scoring follows Dots and Boxes rules.

**Why P1**: Scoring and ownership are the core gameplay rules.

**Acceptance Criteria**:

1. WHEN a move completes one box THEN the system SHALL add one claimed box for
   the active player and increment that player's score by one.
2. WHEN a move completes multiple boxes THEN the system SHALL claim all
   completed boxes and increment the score by the completed box count.
3. WHEN a move completes no boxes THEN the system SHALL leave claimed boxes and
   scores unchanged except for the drawn edge.
4. WHEN a box is already claimed THEN the system SHALL NOT claim it again or
   increment any score for it again.

**Independent Test**: Unit tests can build near-complete box states, apply the
final edge, and assert claimed boxes and scores.

---

### P1: Turn Progression and Bonus Turns - MVP

**User Story**: As a player, I want turns to rotate normally and bonus turns to
be awarded after scoring so that gameplay matches Dots and Boxes.

**Why P1**: Incorrect turn handling makes the game unplayable even if edge
validation works.

**Acceptance Criteria**:

1. WHEN a valid move completes no boxes THEN the system SHALL rotate the turn
   to the next seated player.
2. WHEN a valid move completes at least one box THEN the system SHALL keep the
   current turn with the scoring player.
3. WHEN turn order rotates THEN the system SHALL use ordered player seats
   rather than object key order.

**Independent Test**: Unit tests can apply scoring and non-scoring moves and
assert the next `currentTurnPlayerId`.

---

### P1: Game Completion - MVP

**User Story**: As a reviewer, I want the rules engine to resolve completed
games so that final winner, draw, and scores are deterministic.

**Why P1**: Game resolution is explicitly required by the challenge and needed
for match history persistence.

**Acceptance Criteria**:

1. WHEN all legal edges for the grid have been drawn THEN the system SHALL mark
   the snapshot as completed.
2. WHEN one player has the highest score at completion THEN the system SHALL
   return a result with that winner.
3. WHEN the highest score is tied THEN the system SHALL return a draw result
   without a winner.
4. WHEN the final move completes the game THEN the system SHALL include final
   scores, move count, and completion timestamp in the result.

**Independent Test**: Unit tests can apply a final move on near-complete boards
and assert completed status, final scores, winner, and draw cases.

---

### P1: Pure Rules API - MVP

**User Story**: As an implementer, I want the rules engine to be pure and
independently testable so that Nakama runtime code remains a thin integration
layer.

**Why P1**: Pure rules reduce multiplayer bugs and make restart recovery easier
to verify.

**Acceptance Criteria**:

1. WHEN `applyMove` is called THEN the system SHALL return an accepted or
   rejected result without mutating the input snapshot.
2. WHEN an accepted result is returned THEN it SHALL include the updated
   snapshot, accepted move details, completed boxes, and optional game result.
3. WHEN a rejected result is returned THEN it SHALL include the rejection code,
   reason, and unchanged current snapshot version.
4. WHEN edge identity helpers are used THEN they SHALL produce canonical keys
   from orientation, row, and column.

**Independent Test**: Unit tests can freeze or clone an input snapshot, apply a
move, and assert the original value is unchanged.

---

## Edge Cases

- WHEN dot rows or dot columns are below `2` THEN the system SHALL reject
  initial snapshot creation or return a validation error.
- WHEN a client sends negative row or column values THEN the system SHALL reject
  the move with `edge_out_of_bounds`.
- WHEN a horizontal edge row equals `dotRows` THEN the system SHALL reject the
  move because horizontal edge rows must be less than `dotRows`.
- WHEN a vertical edge column equals `dotColumns` THEN the system SHALL reject
  the move because vertical edge columns must be less than `dotColumns`.
- WHEN a snapshot has seats but no current turn for an active game THEN the
  system SHALL reject moves as invalid game state rather than guessing.
- WHEN the last move both scores and completes the game THEN the system SHALL
  record the score before resolving winner or draw.

---

## Requirement Traceability

| Requirement ID | Story | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| CGE-01 | Initial Authoritative Snapshot | Create initial snapshots for configurable dot grids, defaulting to `5x5`. | Tasks | Complete |
| CGE-02 | Move Validation | Validate horizontal and vertical edge bounds using canonical identity. | Tasks | Complete |
| CGE-03 | Move Validation | Reject duplicate, out-of-turn, inactive-game, and unseated-player moves. | Tasks | Complete |
| CGE-04 | Box Claiming and Scoring | Claim completed boxes and increment only the active player's score. | Tasks | Complete |
| CGE-05 | Turn Progression and Bonus Turns | Grant a bonus turn when a move completes at least one box. | Tasks | Complete |
| CGE-06 | Turn Progression and Bonus Turns | Rotate turns normally when no box is completed. | Tasks | Complete |
| CGE-07 | Game Completion | Complete the game when all legal edges are drawn and resolve winner or draw. | Tasks | Complete |
| CGE-08 | Pure Rules API | Keep rule functions pure and independently unit-testable. | Tasks | Complete |

**Coverage:** 8 total, 8 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [x] `pnpm --filter shared test` covers legal moves, invalid moves, duplicate
      edges, turn rotation, bonus turns, multi-box completion, winner, draw,
      and immutable input snapshots.
- [x] `pnpm --filter shared build` succeeds.
- [x] Shared rules API is exported for server and client packages. The current
      Nakama runtime mirrors rules in runtime-compatible global TypeScript
      because the v1 runtime build emits a single ES5 module with
      `module: "None"`.
