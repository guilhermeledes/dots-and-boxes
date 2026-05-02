# Server Runtime Storage Modernization Tasks

**Spec**: `.specs/features/server-runtime-storage-modernization/spec.md`
**Status**: Complete

---

## Execution Plan

### Phase 0: Planning Base

```text
T0
```

### Phase 1: Parallel Foundations

```text
      ┌-> T1 [P]
T0 ---+-> T2 [P]
      └-> T3 [P]
```

### Phase 2: Storage Implementation

```text
T1 + T2 -> T4 -> T5
              └-> T6
T5 + T6 -> T7
```

### Phase 3: Source Modernization and Finalization

```text
T7 -> T8 -> T9
```

---

## Worktree and Subagent Plan

| Worktree | Branch | Owner | Write scope |
| --- | --- | --- | --- |
| `../arkadium-runtime-build` | `build/nakama-rollup-runtime` | runtime build worker | `server/package.json`, `server/tsconfig*.json`, `server/rollup.config.mjs` |
| `../arkadium-storage-contracts` | `feat/storage-runtime-contracts` | storage contracts worker | `server/src/nakama-runtime.d.ts`, storage type modules |
| `../arkadium-storage-docs` | `docs/storage-engine-runtime` | docs worker | `README.md`, `db/README.md`, `.specs/project/**` |
| primary workspace | current branch | integration worker | `server/src/**`, `infra/docker-compose.yml`, integration docs |

Workers are not alone in the codebase. They must not revert edits made by
other workers and must adjust to merged shared runtime contracts.

---

## Task Breakdown

### T0: Commit Spec and Task Base

**What**: Add this feature's specification and task plan as the shared base.
**Where**: `.specs/features/server-runtime-storage-modernization/spec.md`,
`.specs/features/server-runtime-storage-modernization/tasks.md`
**Depends on**: None
**Reuses**: Approved user plan and existing TLC feature format.
**Requirement**: SMS-01, SMS-02, SMS-03, SMS-04, SMS-05, SMS-06, SMS-07,
SMS-08, SMS-09, SMS-10

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: none

**Done when**:

- [x] Spec and tasks exist with traceable requirement IDs.
- [x] Parallel execution plan identifies disjoint write scopes.
- [x] Task validation tables are present.

**Tests**: none
**Gate**: `git diff --check`
**Commit**: `docs: add server runtime storage modernization plan`

---

### T1: Add Rollup Nakama Bundle Pipeline [P]

**What**: Replace the server runtime `tsc --outFile` build with a Rollup bundle
that emits one Nakama-compatible runtime file.
**Where**: `server/package.json`, `server/tsconfig.runtime.json`,
`server/rollup.config.mjs`
**Depends on**: T0
**Reuses**: Heroic Labs TypeScript runtime guidance and current Docker mount.
**Requirement**: SMS-01, SMS-02

**Tools**:

- MCP: local filesystem, official Heroic Labs docs
- Skill: `tlc-spec-driven`
- Subagent: runtime build worker

**Done when**:

- [x] `server` build script runs Rollup.
- [x] `server/dist/index.js` is still the bundle path.
- [x] Bundle exposes global `InitModule`.
- [x] Bundle contains no unresolved `import`, `export`, or `require`.

**Tests**: build
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`
**Commit**: `build(server): bundle nakama runtime with rollup`

---

### T2: Add Storage Engine Typings and Runtime Contracts [P]

**What**: Add Nakama Storage Engine typings and explicit runtime storage value
contracts.
**Where**: `server/src/nakama-runtime.d.ts`, `server/src/runtime-types.ts`
**Depends on**: T0
**Reuses**: Existing runtime DTOs, Storage Engine docs, and Nakama runtime
contracts.
**Requirement**: SMS-03, SMS-04, SMS-05, SMS-06

**Tools**:

- MCP: local filesystem, official Heroic Labs docs
- Skill: `tlc-spec-driven`
- Subagent: storage contracts worker

**Done when**:

- [x] Runtime typings include `storageRead`, `storageWrite`, `storageList`,
      storage objects, versions, permissions, and acks.
- [x] `dots_players` and `dots_games` value shapes are typed.
- [x] Game document shape includes seats, scores, latest snapshot, move
      history, current match id, outcome, and timestamps.

**Tests**: build
**Gate**: `pnpm --filter server lint`
**Commit**: `feat(server): define storage engine contracts`

---

### T3: Prepare Storage Engine Documentation [P]

**What**: Update architecture docs to describe the Storage Engine target and
remove SQL-as-app-schema claims.
**Where**: `README.md`, `db/README.md`, `.specs/project/TECHNICAL_DESIGN.md`,
`.specs/project/ROADMAP.md`
**Depends on**: T0
**Reuses**: Existing persistence documentation and approved Storage Engine
model.
**Requirement**: SMS-10

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`
- Subagent: docs worker

**Done when**:

- [x] Docs identify PostgreSQL as Nakama's backing database, not custom app
      table ownership.
- [x] Docs describe `dots_players` and `dots_games` collections.
- [x] Docs state existing SQL challenge data is not migrated.
- [x] Docs remain honest about v1 match history being stored without UI.

**Tests**: none
**Gate**: `git diff --check`
**Commit**: `docs: describe storage engine persistence`

---

### T4: Implement Storage Engine Repository

**What**: Replace direct SQL persistence helpers with Storage Engine helpers for
players and game documents.
**Where**: `server/src/persistence.ts`
**Depends on**: T1, T2
**Reuses**: Runtime rules, existing snapshot structures, and current lobby/match
call sites.
**Requirement**: SMS-03, SMS-04, SMS-05, SMS-06, SMS-07, SMS-08, SMS-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: integration worker only

**Done when**:

- [x] Player upsert/read uses `dots_players`.
- [x] Game create/read/list/write uses one `dots_games` object per game.
- [x] Join and move writes use Storage Engine object versions.
- [x] Accepted moves append to game document move history.
- [x] Completed outcomes are stored in the game document.
- [x] Missing game or snapshot failures return clear errors.

**Tests**: build and integration smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`
**Commit**: `feat(server): add storage engine persistence repository`

---

### T5: Wire Lobby RPCs to Storage Engine

**What**: Update create/list/join/rejoin RPCs to use the Storage Engine
repository instead of SQL-backed helper behavior.
**Where**: `server/src/lobby-rpcs.ts`
**Depends on**: T4
**Reuses**: Existing lobby DTOs and response semantics.
**Requirement**: SMS-03, SMS-04, SMS-05, SMS-06, SMS-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: integration worker only

**Done when**:

- [x] `create_game` creates player metadata and a `dots_games` document.
- [x] `list_games` returns waiting game summaries from Storage Engine.
- [x] `join_game` seats the second player and starts the game at two seats.
- [x] `rejoin_game` restores existing seats by durable `gameId`.
- [x] Current `gameId` and `matchId` response shapes are unchanged.

**Tests**: integration smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`
**Commit**: `feat(server): use storage engine for lobby flow`

---

### T6: Wire Match Runtime to Storage Engine

**What**: Update authoritative match join/leave/move handling to load and
persist game documents through Storage Engine.
**Where**: `server/src/match-handler.ts`, `server/src/persistence.ts`
**Depends on**: T4
**Reuses**: Existing runtime rules, realtime opcodes, and message payloads.
**Requirement**: SMS-05, SMS-07, SMS-08, SMS-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: integration worker only

**Done when**:

- [x] Match init loads latest snapshot from `dots_games`.
- [x] Player join/leave updates seat connection state in the game document.
- [x] Accepted moves write the updated game document before broadcast.
- [x] Rejected moves do not mutate Storage Engine state.
- [x] Completion writes outcome before `game_completed` broadcast.

**Tests**: integration smoke
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`
**Commit**: `feat(server): use storage engine for authoritative matches`

---

### T7: Remove Custom SQL Runtime Path

**What**: Remove app-level SQL initialization and Compose migration dependency.
**Where**: `server/src/index.ts`, `server/src/**`, `infra/docker-compose.yml`,
`db/README.md`
**Depends on**: T5, T6
**Reuses**: Nakama-managed PostgreSQL backing database.
**Requirement**: SMS-10

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`
- Subagent: integration worker only

**Done when**:

- [x] Runtime app code has no `nk.sqlQuery` or `nk.sqlExec` usage.
- [x] Runtime startup no longer backfills custom `games` columns.
- [x] Docker Compose no longer mounts `db/migrations` into PostgreSQL init.
- [x] PostgreSQL service remains for Nakama's own database.

**Tests**: build and compose config
**Gate**: `rg "sqlQuery|sqlExec" server/src` returns no app usage,
`docker compose -f infra/docker-compose.yml config`, `pnpm --filter server build`
**Commit**: `refactor(server): remove custom sql persistence path`

---

### T8: Modernize Remaining Server Source

**What**: Convert remaining server runtime source to module-based modern
TypeScript and remove `var`.
**Where**: `server/src/**`
**Depends on**: T7
**Reuses**: Existing runtime function boundaries and repository interfaces.
**Requirement**: SMS-01, SMS-02

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `refactor-safely`
- Subagent: integration worker only

**Done when**:

- [x] Server runtime files use imports/exports instead of implicit globals.
- [x] `rg "\bvar\b" server/src` returns no source declarations.
- [x] Bundle still exposes global `InitModule`.
- [x] Client-facing behavior is unchanged.

**Tests**: build
**Gate**: `pnpm --filter server build`, `pnpm --filter server lint`,
`pnpm build`
**Commit**: `refactor(server): modernize nakama runtime source`

---

### T9: Run Final Integration and Update Status

**What**: Verify the complete modernization and update status documents.
**Where**: `README.md`, `.specs/features/server-runtime-storage-modernization/**`,
`.specs/project/ROADMAP.md`, integration smoke artifacts only if needed
**Depends on**: T8
**Reuses**: Existing browser smoke, two-browser flow, and restart recovery
checks.
**Requirement**: SMS-01, SMS-02, SMS-03, SMS-04, SMS-05, SMS-06, SMS-07,
SMS-08, SMS-09, SMS-10

**Tools**:

- MCP: local filesystem, browser automation if useful
- Skill: `tlc-spec-driven`, `playwright-skill` if browser automation is used
- Subagent: none

**Done when**:

- [x] Full workspace build, test, and lint pass.
- [x] Docker Compose config validates.
- [x] Nakama boots and registers runtime RPCs/match handler.
- [x] Browser create/join/play/finish flow passes.
- [x] Restart recovery passes from Storage Engine snapshot.
- [x] Storage object inspection confirms moves, latest snapshot, seats, and
      outcome are in the `dots_games` object.
- [x] Spec/task statuses are updated honestly.

**Tests**: full integration
**Gate**: `pnpm build`, `pnpm test`, `pnpm lint`,
`docker compose -f infra/docker-compose.yml config`, browser smoke,
two-browser flow, restart recovery
**Commit**: `docs: finalize storage engine runtime modernization`

---

## Validation Tables

### Diagram-Definition Cross-Check

| Task | Depends on field | Execution diagram prerequisite | Result |
| --- | --- | --- | --- |
| T0 | None | Starts Phase 0 | OK |
| T1 | T0 | Runtime build foundation after base | OK |
| T2 | T0 | Storage contracts foundation after base | OK |
| T3 | T0 | Docs foundation after base | OK |
| T4 | T1, T2 | Repository after build and contracts | OK |
| T5 | T4 | Lobby wiring after repository | OK |
| T6 | T4 | Match wiring after repository | OK |
| T7 | T5, T6 | SQL removal after lobby and match storage use | OK |
| T8 | T7 | Source modernization after SQL removal | OK |
| T9 | T8 | Final verification after integrated runtime | OK |

### Test Co-Location Validation

| Task | Creates or modifies tested behavior? | Tests field | Gate | Result |
| --- | --- | --- | --- | --- |
| T0 | Documentation only | none | diff check | OK |
| T1 | Build pipeline | build | server build/lint | OK |
| T2 | Runtime typings/contracts | build | server lint | OK |
| T3 | Documentation only | none | diff check | OK |
| T4 | Persistence behavior | build/integration | server build/lint | OK |
| T5 | Lobby behavior | integration | server build/lint | OK |
| T6 | Match behavior | integration | server build/lint | OK |
| T7 | Runtime persistence path/config | build/config | search, compose config, server build | OK |
| T8 | Source structure | build | server build/lint, root build | OK |
| T9 | Integrated workflow | full integration | full gates and browser checks | OK |

### Requirement Coverage

| Requirement ID | Covered by | Status |
| --- | --- | --- |
| SMS-01 | T1, T8, T9 | Implemented |
| SMS-02 | T1, T8, T9 | Implemented |
| SMS-03 | T2, T4, T5, T9 | Implemented |
| SMS-04 | T2, T4, T5, T9 | Implemented |
| SMS-05 | T2, T4, T5, T6, T9 | Implemented |
| SMS-06 | T2, T4, T5, T9 | Implemented |
| SMS-07 | T4, T6, T9 | Implemented |
| SMS-08 | T4, T6, T9 | Implemented |
| SMS-09 | T4, T5, T6, T9 | Implemented |
| SMS-10 | T3, T7, T9 | Implemented |

**Coverage:** 10 total, 10 mapped to tasks, 0 unmapped.
