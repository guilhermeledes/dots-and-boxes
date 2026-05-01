# Persistent Multiplayer Gameplay Tasks

**Spec**: `.specs/features/persistent-multiplayer-gameplay/spec.md`
**Design source**: `.specs/project/TECHNICAL_DESIGN.md`
**Status**: Implemented; final manual verification pending

---

## Execution Plan

### Phase 0: Shared Base

```text
T0
```

### Phase 1: Parallel Foundations

```text
        ┌-> T1
T0 -----+-> T2
        └-> core-game-engine complete
```

### Phase 2: Server Runtime

```text
T1 + T2 + core-game-engine complete -> T3 -> T4 -> T5 -> T6
```

### Phase 3: Client Gameplay

```text
T2 -> T7 -> T8
T6 + T8 -> T9
```

### Phase 4: Integration

```text
T6 + T9 -> T10
```

---

## Worktree and Subagent Plan

| Worktree | Branch | Owner | Write scope |
| --- | --- | --- | --- |
| `../arkadium-runtime-foundation` | `feat/server-runtime-foundation` | runtime worker | `server/package.json`, `server/tsconfig*.json`, `server/src/nakama-runtime.d.ts`, `infra/docker-compose.yml` only if runtime loading changes |
| `../arkadium-contracts` | `feat/multiplayer-contracts` | contracts worker | `shared/src/realtime.ts`, optional `shared/src/lobby.ts`, `shared/src/index.ts` |
| `../arkadium-server` | `feat/server-persistence-runtime` | server worker | `server/src/**`, `db/README.md` only if schema behavior changes |
| `../arkadium-client` | `feat/client-gameplay` | client worker | `client/package.json`, `client/src/**` |

Each worker is not alone in the codebase. Workers must not revert edits made by
other branches and must adjust their implementation to the merged shared
contracts.

---

## Task Breakdown

### T0: Commit Specs Base and Create Worktrees

**What**: Commit the feature specs and task files, then create implementation
worktrees from that shared base.
**Where**: Git metadata and sibling worktree directories.
**Depends on**: None
**Reuses**: Current `main` branch and `.specs/features/**`.
**Requirement**: PMG-01, PMG-02, PMG-03, PMG-04, PMG-05, PMG-06, PMG-07,
PMG-08, PMG-09, PMG-10

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: none

**Done when**:

- [x] Specs and task files are committed with a Conventional Commit message.
- [x] Worktrees exist for runtime, contracts, server, and client workers.
- [x] Each worker receives only its assigned task definition, relevant spec
      context, write scope, and gate commands.

**Tests**: none
**Gate**: `git status --short` is clean before implementation worktrees start.
**Commit**: `docs: add remaining feature specs and tasks`

---

### T1: Prepare Nakama Runtime Packaging and Typings [P]

**What**: Make the server runtime ready for multi-file Nakama logic and typed
runtime APIs.
**Where**: `server/`, `infra/docker-compose.yml` only if needed
**Depends on**: T0
**Reuses**: Existing server placeholder and Docker Compose runtime mount.
**Requirement**: PMG-03, PMG-04, PMG-07

**Tools**:

- MCP: local filesystem, Context7 or official Nakama docs
- Skill: `tlc-spec-driven`
- Subagent: runtime worker in `../arkadium-runtime-foundation`

**Done when**:

- [x] Official Nakama `3.38.0` TypeScript runtime APIs are verified before use.
- [x] Build output is compatible with Nakama runtime loading in Docker Compose.
- [x] Runtime typings include RPC registration, match handlers, SQL helpers,
      logger, dispatcher, and presence shapes needed by later tasks.
- [x] Server build and lint pass.

**Tests**: none
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`,
`docker compose -f infra/docker-compose.yml config` succeed.
**Commit**: `build(server): prepare nakama runtime packaging`

---

### T2: Add Shared Lobby DTOs and Realtime Opcodes [P]

**What**: Add shared request/response contracts for lobby RPCs and stable
Nakama realtime opcodes.
**Where**: `shared/src/realtime.ts`, optional `shared/src/lobby.ts`,
`shared/src/index.ts`
**Depends on**: T0
**Reuses**: Existing game, move, player, snapshot, and realtime message types.
**Requirement**: PMG-02, PMG-03, PMG-04, PMG-07, PMG-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: contracts worker in `../arkadium-contracts`

**Done when**:

- [x] Create/list/join/rejoin request and response DTOs are exported.
- [x] Responses distinguish durable `gameId` from current, replaceable
      Nakama `matchId`.
- [x] Realtime opcode constants are exported and paired with existing typed
      JSON message envelopes.
- [x] Types do not introduce hard-coded two-player-only data structures.

**Tests**: none
**Gate**: `pnpm --filter shared build` and `pnpm build` succeed.
**Commit**: `feat(shared): add multiplayer lobby contracts`

---

### T3: Implement Player and Session Persistence Helpers

**What**: Add server helpers for player upsert, last-seen updates, and durable
player lookup by Nakama user id.
**Where**: `server/src/**`
**Depends on**: T1, T2, core game engine complete
**Reuses**: `players` table and shared player contracts.
**Requirement**: PMG-01, PMG-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: server worker in `../arkadium-server`

**Done when**:

- [x] Player upsert uses Nakama user id and display name.
- [x] Returning players reuse the durable player row.
- [x] Last-seen metadata updates on session/lobby activity.
- [x] Helpers return typed records used by RPC handlers.

**Tests**: integration or manual DB smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint` succeed.

---

### T4: Implement Create, List, Join, and Rejoin RPCs

**What**: Register and implement lobby RPCs for durable game creation,
discovery, seating, and rejoin context.
**Where**: `server/src/**`
**Depends on**: T3
**Reuses**: `games`, `game_players`, `game_snapshots`, shared lobby DTOs,
`createInitialSnapshot`.
**Requirement**: PMG-01, PMG-02, PMG-03, PMG-09

**Tools**:

- MCP: local filesystem, official Nakama docs
- Skill: `tlc-spec-driven`
- Subagent: server worker in `../arkadium-server`

**Done when**:

- [x] `create_game` creates a durable game, creator seat, initial snapshot,
      and current match context.
- [x] `list_games` returns joinable waiting games only.
- [x] `join_game` assigns the next open seat, starts the game at two seats,
      and rejects full games.
- [x] Rejoining a game restores the existing seat instead of creating a
      duplicate.
- [x] Completed games return final snapshot context and do not accept new
      seats.

**Tests**: integration or manual DB/RPC smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint` succeed.
**Commit**: `feat(server): add persistent lobby flow`

---

### T5: Implement Match Lifecycle and Presence

**What**: Add authoritative match initialization, snapshot recovery, join/leave
presence, and reconnect presence updates.
**Where**: `server/src/**`
**Depends on**: T4
**Reuses**: shared realtime messages, `game_snapshots`, `game_players`.
**Requirement**: PMG-03, PMG-07, PMG-09, PMG-10

**Tools**:

- MCP: local filesystem, official Nakama docs
- Skill: `tlc-spec-driven`
- Subagent: server worker in `../arkadium-server`

**Done when**:

- [x] Match init loads the latest durable snapshot by `gameId`.
- [x] Player join sends the current snapshot.
- [x] Player leave marks the seat disconnected without deleting game state.
- [x] Reconnect marks the seat connected and broadcasts presence.
- [x] Runtime treats stored `matchId` as replaceable after restart.

**Tests**: integration or manual RPC/match smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint` succeed.

---

### T6: Implement Submit-Move Handling and Transactional Persistence

**What**: Validate realtime move intents, persist accepted transitions before
broadcast, and store completed outcomes.
**Where**: `server/src/**`, `db/README.md` only if behavior differs
**Depends on**: T5
**Reuses**: `applyMove`, `moves`, `game_snapshots`, `match_outcomes`, shared
realtime messages.
**Requirement**: PMG-04, PMG-05, PMG-06, PMG-07

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: server worker in `../arkadium-server`

**Done when**:

- [x] Malformed payloads reject with `invalid_message`.
- [x] Rule rejections do not mutate persisted state.
- [x] Accepted moves insert one move row and upsert the updated snapshot in one
      logical transaction before broadcast.
- [x] Completed games update `games`, upsert final snapshot, and insert one
      `match_outcomes` row.
- [x] Broadcasts include `game_snapshot`, `move_rejected`, `player_presence`,
      and `game_completed` as appropriate.

**Tests**: integration or manual DB smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`,
`pnpm build` succeed.
**Commit**: `feat(server): add authoritative match runtime`

---

### T7: Implement Browser Nakama Service and Session Storage [P]

**What**: Add the client-side Nakama SDK wrapper and browser storage for
session/game recovery context.
**Where**: `client/package.json`, `client/src/**`
**Depends on**: T2
**Reuses**: shared lobby DTOs and realtime message contracts.
**Requirement**: PMG-01, PMG-04, PMG-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `frontend-design`
- Subagent: client worker in `../arkadium-client`

**Done when**:

- [x] Nakama JavaScript client dependency is added.
- [x] Client can authenticate with a display name session flow.
- [x] Browser storage preserves session token, durable `gameId`, current
      `matchId`, and player identity.
- [x] Service methods exist for create/list/join/rejoin and match data
      send/receive.

**Tests**: none
**Gate**: `pnpm --filter client build` succeeds.

---

### T8: Implement Lobby UI

**What**: Replace the placeholder app shell with a functional lobby for player
name, create, refresh-list, and join actions.
**Where**: `client/src/**`, `client/src/styles.css`
**Depends on**: T7
**Reuses**: client Nakama service from T7.
**Requirement**: PMG-01, PMG-02, PMG-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `frontend-design`
- Subagent: client worker in `../arkadium-client`

**Done when**:

- [x] Blank display names are rejected in the UI.
- [x] Joinable games render from the server response.
- [x] Create and join actions move the user into the game view with the latest
      snapshot.
- [x] UI remains compact and functional rather than marketing-oriented.

**Tests**: none
**Gate**: `pnpm --filter client build` succeeds.

---

### T9: Implement Board, Move Submission, and Game States

**What**: Render the playable board from server snapshots and wire edge clicks
to move intents.
**Where**: `client/src/**`, `client/src/styles.css`
**Depends on**: T6, T8
**Reuses**: `GameSnapshot`, `MoveIntent`, realtime message contracts.
**Requirement**: PMG-04, PMG-07, PMG-08, PMG-09, PMG-10

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `frontend-design`
- Subagent: client worker in `../arkadium-client`

**Done when**:

- [x] Board renders dots, candidate edges, drawn lines, claimed boxes, scores,
      current turn, connection state, and final result.
- [x] Client sends `submit_move` intents with known snapshot version.
- [x] Client disables obvious out-of-turn actions without deciding
      authoritative state.
- [x] Rejected moves show concise feedback without optimistic board mutation.
- [x] Refresh restores session/game context and re-renders the latest snapshot.

**Tests**: manual
**Gate**: `pnpm --filter client build`, then `pnpm build` succeed.
**Commit**: `feat(client): add playable dots and boxes UI`

---

### T10: Run Integration and Recovery Verification

**What**: Reconcile branch integration drift and verify the full playable
persistent multiplayer slice.
**Where**: Integration branch or primary workspace
**Depends on**: T6, T9
**Reuses**: all prior persistent multiplayer tasks.
**Requirement**: PMG-01, PMG-02, PMG-03, PMG-04, PMG-05, PMG-06, PMG-07,
PMG-08, PMG-09, PMG-10

**Tools**:

- MCP: local filesystem, browser automation if useful
- Skill: `tlc-spec-driven`, `playwright-skill` if browser automation is used
- Subagent: integration worker only if a separate integration worktree is used

**Done when**:

- [x] `pnpm build`, `pnpm test`, and `pnpm lint` pass.
- [x] Docker Compose config validates.
- [ ] Two browser windows can create/join/play/finish a game.
- [x] Accepted moves create `moves` and `game_snapshots` rows before clients
      rely on broadcast state.
- [ ] Completed games create one `match_outcomes` row.
- [x] Nakama restart recovery restores an in-progress game by durable
      `gameId`.

**Tests**: manual and integration smoke
**Gate**: `pnpm build`, `pnpm test`, `pnpm lint`,
`docker compose -f infra/docker-compose.yml config`, two-window manual flow,
DB persistence check, Nakama restart recovery.
**Commit**: `fix: reconcile multiplayer integration`

---

## Validation Tables

### Diagram-Definition Cross-Check

| Task | Depends on field | Execution diagram prerequisite | Result |
| --- | --- | --- | --- |
| T0 | None | Starts Phase 0 | OK |
| T1 | T0 | Runtime foundation after shared base | OK |
| T2 | T0 | Contract foundation after shared base | OK |
| T3 | T1, T2, core game engine complete | Server helpers after runtime, contracts, rules | OK |
| T4 | T3 | Lobby RPCs after persistence helpers | OK |
| T5 | T4 | Match lifecycle after lobby context | OK |
| T6 | T5 | Move handling after match lifecycle | OK |
| T7 | T2 | Client service after shared contracts | OK |
| T8 | T7 | Lobby UI after client service | OK |
| T9 | T6, T8 | Board integration after server runtime and lobby UI | OK |
| T10 | T6, T9 | Final integration after server and client slices | OK |

### Test Co-Location Validation

| Task | Creates or modifies tested behavior? | Tests field | Gate | Result |
| --- | --- | --- | --- | --- |
| T0 | Git/worktree setup only | none | clean status | OK |
| T1 | Runtime packaging/types | none | server build/lint, compose config | OK |
| T2 | Shared contracts | none | shared build, root build | OK |
| T3 | DB helper behavior | integration/manual | server build/lint | OK |
| T4 | RPC behavior | integration/manual | server build/lint | OK |
| T5 | Match presence behavior | integration/manual | server build/lint | OK |
| T6 | Move persistence and broadcasts | integration/manual | server build/lint, root build | OK |
| T7 | Client service/storage | none | client build | OK |
| T8 | Lobby UI | none | client build | OK |
| T9 | Board interaction | manual | client build, root build | OK |
| T10 | Integrated workflow | manual/integration | full gates | Partial: automated gates, SDK realtime smoke, DB move/snapshot smoke, restart recovery, and client bootstrap passed; browser UX and completed outcome remain |

### Requirement Coverage

| Requirement ID | Covered by | Status |
| --- | --- | --- |
| PMG-01 | T3, T4, T7, T8, T10 | Implemented |
| PMG-02 | T2, T4, T8, T10 | Implemented |
| PMG-03 | T1, T2, T4, T5, T10 | Implemented |
| PMG-04 | T2, T6, T7, T9, T10 | Implemented |
| PMG-05 | T6, T10 | Implemented |
| PMG-06 | T6, T10 | Implemented |
| PMG-07 | T2, T5, T6, T9, T10 | Implemented |
| PMG-08 | T8, T9, T10 | Implemented |
| PMG-09 | T3, T4, T5, T7, T9, T10 | Implemented |
| PMG-10 | T5, T9, T10 | Implemented |

**Coverage:** 10 total, 10 mapped to tasks, 0 unmapped.
