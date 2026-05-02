# Server Runtime Storage Modernization Specification

## Problem Statement

The current Nakama runtime source is written as global-script TypeScript with
`module: "None"`, `outFile`, and pervasive `var` declarations so that Nakama
can load one ES5 JavaScript file. Runtime persistence also uses custom SQL
tables through `nk.sqlQuery` and `nk.sqlExec`, even though Nakama already
provides a Storage Engine for authoritative server-owned game data.

This feature modernizes the backend source while preserving Nakama runtime
compatibility and replaces app-level SQL persistence with Nakama Storage
Engine objects.

## Goals

- [x] Use module-based TypeScript with `import`, `export`, `const`, and `let`
      in the server runtime source.
- [x] Bundle the server runtime to one Nakama-compatible ES5 JavaScript file at
      `server/dist/index.js`.
- [x] Remove app-level `nk.sqlQuery` and `nk.sqlExec` usage from runtime code.
- [x] Store player metadata and durable game state in Nakama Storage Engine.
- [x] Preserve existing client-facing RPC ids, realtime opcodes, snapshot
      shapes, reconnect behavior, and completed outcome behavior.
- [x] Update docs to describe Storage Engine persistence instead of custom SQL
      app tables.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Migrating existing local SQL challenge data | User selected no migration; local games can be recreated. |
| Changing client-facing DTOs or realtime opcodes | This is a backend implementation refactor. |
| Match history UI | v1 remains persistence-only for completed outcomes. |
| Consolidating runtime rules with `shared/src/rules.ts` | Deferred until the bundling and storage refactor is stable. |
| Production auth, matchmaking, or spectator UI | Not part of the challenge v1 scope. |

---

## User Stories

### P1: Modern Nakama Runtime Source - MVP

**User Story**: As a maintainer, I want the server runtime source to use modern
module-based TypeScript so that the code is easier to understand, refactor, and
review.

**Why P1**: The current global-script shape is the reason server files look
like outdated JavaScript.

**Acceptance Criteria**:

1. WHEN server runtime files are inspected THEN they SHALL use module imports
   and exports instead of implicit global symbol sharing.
2. WHEN mutable local bindings are needed THEN the code SHALL use `let`; when
   immutable bindings are used THEN the code SHALL use `const`.
3. WHEN the server build runs THEN it SHALL still produce one runtime file that
   Nakama can load.
4. WHEN Nakama starts THEN it SHALL find global `InitModule` and register the
   same RPCs and match handler.

**Independent Test**: `pnpm --filter server build`, `pnpm --filter server lint`,
and a Docker Nakama boot all pass.

---

### P1: Storage Engine Persistence - MVP

**User Story**: As a reviewer, I want durable game state stored through Nakama
Storage Engine so that the implementation uses Nakama's built-in persistence
model instead of app-specific SQL plumbing.

**Why P1**: The user explicitly requested Storage Engine instead of SQL.

**Acceptance Criteria**:

1. WHEN a player authenticates through the lobby flow THEN the server SHALL
   store or update player metadata in the `dots_players` collection.
2. WHEN a game is created THEN the server SHALL create one server-owned
   `dots_games` object containing status, grid, seats, scores, latest snapshot,
   move history, timestamps, and current match id.
3. WHEN a game is joined THEN the server SHALL update the same game document
   with version-checked Storage Engine writes.
4. WHEN a move is accepted THEN the server SHALL write the updated game
   document before broadcasting the accepted snapshot.
5. WHEN a game completes THEN the server SHALL persist outcome details in the
   same game document before broadcasting completion.
6. WHEN the runtime restarts THEN seated players SHALL rejoin from the latest
   Storage Engine snapshot by durable `gameId`.

**Independent Test**: Two browsers can create, join, play to completion, and
the `dots_games` object contains the latest snapshot, all moves, and outcome.

---

### P1: SQL Removal and Documentation - MVP

**User Story**: As a maintainer, I want the docs and local stack to match the
Storage Engine implementation so that reviewers do not see stale SQL schema
claims.

**Why P1**: README quality and architecture honesty are part of the challenge
deliverable.

**Acceptance Criteria**:

1. WHEN runtime code is searched THEN it SHALL have no app-level `nk.sqlQuery`
   or `nk.sqlExec` usage.
2. WHEN Docker Compose starts THEN it SHALL not mount custom app migrations
   into PostgreSQL.
3. WHEN README describes persistence THEN it SHALL describe `dots_players` and
   `dots_games` Storage Engine collections.
4. WHEN database docs remain in the repository THEN they SHALL explain that
   PostgreSQL is used by Nakama and custom app tables are no longer required.

**Independent Test**: Search checks, Compose config validation, README review,
and local stack boot all pass.

---

## Edge Cases

- WHEN two players race for the same final seat THEN only one version-checked
  game document write SHALL win and the other SHALL receive a clear rejection.
- WHEN a move is submitted against a stale snapshot version THEN the server
  SHALL reject it without mutating Storage Engine state.
- WHEN a Storage Engine write fails THEN the server SHALL not broadcast the
  move as accepted.
- WHEN a game object is missing during rejoin THEN the server SHALL fail
  clearly instead of creating divergent state.
- WHEN local SQL data exists from older runs THEN it SHALL be ignored rather
  than migrated.

---

## Requirement Traceability

| Requirement ID | Story | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| SMS-01 | Modern Runtime Source | Use module-based server TypeScript with modern declarations. | Tasks | Implemented |
| SMS-02 | Modern Runtime Source | Bundle to one Nakama-compatible `server/dist/index.js`. | Tasks | Implemented |
| SMS-03 | Storage Engine Persistence | Store player metadata in `dots_players`. | Tasks | Implemented |
| SMS-04 | Storage Engine Persistence | Store each game as one versioned `dots_games` document. | Tasks | Implemented |
| SMS-05 | Storage Engine Persistence | Use Storage Engine version checks for joins and moves. | Tasks | Implemented |
| SMS-06 | Storage Engine Persistence | List waiting games from Storage Engine. | Tasks | Implemented |
| SMS-07 | Storage Engine Persistence | Persist accepted moves before broadcast. | Tasks | Implemented |
| SMS-08 | Storage Engine Persistence | Persist completed outcomes before completion broadcast. | Tasks | Implemented |
| SMS-09 | Storage Engine Persistence | Recover active games from Storage Engine after restart. | Tasks | Implemented |
| SMS-10 | SQL Removal and Documentation | Remove app SQL path and update docs. | Tasks | Implemented |

**Coverage:** 10 total, 10 mapped to completed tasks, 0 unmapped.

---

## Success Criteria

- [x] Server source uses modern module-based TypeScript without `var`.
- [x] `server/dist/index.js` remains a single Nakama-loadable runtime module.
- [x] Runtime app persistence uses Storage Engine instead of custom SQL.
- [x] Existing browser gameplay and restart recovery behavior still passes.
- [x] README and spec docs match the implemented Storage Engine architecture.
