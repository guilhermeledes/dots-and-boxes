# Delivery Documentation Tasks

**Spec**: `.specs/features/delivery-documentation/spec.md`
**Design source**: `.specs/project/TECHNICAL_DESIGN.md`
**Status**: Complete

---

## Execution Plan

### Phase 1: Implementation-Accurate README

```text
persistent-multiplayer verified -> T1 -> T2
```

### Phase 2: Trade-Offs and Final Status

```text
T2 -> T3 -> T4
```

---

## Worktree and Subagent Plan

**Worktree**: `../arkadium-delivery`
**Branch**: `docs/delivery-readme`
**Owner**: delivery documentation worker subagent
**Write scope**: `README.md`, `.specs/project/ROADMAP.md`, feature spec/task
status updates, and persistence docs only if implementation changes Storage Engine behavior.

The documentation worker is not alone in the codebase. It must not update
status fields to complete until the implementation branch has verified the
behavior and must not claim planned behavior as implemented.

---

## Task Breakdown

### T1: Update Local Setup and Verification Commands

**What**: Update README with implemented setup, run, build, lint, test, Docker
Compose, and verification commands.
**Where**: `README.md`
**Depends on**: persistent multiplayer verification complete
**Reuses**: Actual package scripts, Docker Compose file, and final runtime
startup behavior.
**Requirement**: DOC-01, DOC-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`
- Subagent: documentation worker in `../arkadium-delivery`

**Done when**:

- [x] Prerequisites match the actual Node, `pnpm`, Docker, and Compose
      expectations.
- [x] Install, build, test, lint, and run commands match real scripts.
- [x] Service ports and env-file behavior match `infra/docker-compose.yml`.
- [x] Verification commands distinguish automated gates from manual checks.

**Tests**: none
**Gate**: `git diff --check` succeeds.

---

### T2: Document Architecture, Persistence, and Contracts

**What**: Explain the implemented state flow, persistence model, lobby RPCs, and realtime messages.
**Where**: `README.md`
**Depends on**: T1
**Reuses**: `.specs/project/TECHNICAL_DESIGN.md`, Storage Engine docs, shared contracts,
server runtime code.
**Requirement**: DOC-02, DOC-03, DOC-04

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`
- Subagent: documentation worker in `../arkadium-delivery`

**Done when**:

- [x] README identifies React, Nakama, rules engine, Storage Engine, and shared
      contracts.
- [x] README explains intent submission, server validation, persist-before-
      broadcast, snapshots, moves, and completed outcomes.
- [x] Storage Engine collection descriptions match the implementation.
- [x] Lobby RPC and realtime message descriptions match shared contracts and
      server behavior.

**Tests**: none
**Gate**: `git diff --check` succeeds.

---

### T3: Document Recovery, Scaling, CDN, and Future Work

**What**: Add challenge-required trade-off sections for reconnect behavior,
production scaling, CDN placement, spectator/replay, and future improvements.
**Where**: `README.md`
**Depends on**: T2
**Reuses**: Delivery documentation spec and implemented reconnect behavior.
**Requirement**: DOC-05, DOC-06, DOC-07, DOC-08, DOC-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`
- Subagent: documentation worker in `../arkadium-delivery`

**Done when**:

- [x] Reconnect-first behavior is documented, including no timeout or forfeit
      in v1.
- [x] Scaling notes describe Nakama clustering, match ownership, Storage
      Engine and read-path bottlenecks, read projections, and metrics.
- [x] CDN notes place static Vite assets behind a CDN and keep realtime
      traffic origin-bound.
- [x] Spectator/replay notes use persisted move history plus live updates.
- [x] "What I'd Do Differently With More Time" is present and honest.

**Tests**: none
**Gate**: `git diff --check` succeeds.

---

### T4: Record Final Verification and Update Statuses

**What**: Record final automated/manual verification results and update roadmap
or spec statuses only where behavior is verified.
**Where**: `README.md`, `.specs/project/ROADMAP.md`,
`.specs/features/**/spec.md`, `.specs/features/**/tasks.md`
**Depends on**: T3
**Reuses**: Final implementation gates and manual test notes.
**Requirement**: DOC-01, DOC-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`
- Subagent: documentation worker in `../arkadium-delivery`

**Done when**:

- [x] README lists `pnpm build`, `pnpm test`, `pnpm lint`, and Compose config
      validation results.
- [x] README records two-window gameplay, Storage Engine persistence, completed outcome,
      and Nakama restart recovery checks.
- [x] Any unverified item is listed as unverified with a concrete remaining
      manual check.
- [x] Roadmap and task statuses reflect verified behavior, not intent.

**Tests**: none
**Gate**: `git diff --check` succeeds.
**Commit**: `docs: finalize challenge delivery notes`

---

## Validation Tables

### Diagram-Definition Cross-Check

| Task | Depends on field | Execution diagram prerequisite | Result |
| --- | --- | --- | --- |
| T1 | persistent multiplayer verification complete | Starts after verified implementation | OK |
| T2 | T1 | Architecture docs after command docs | OK |
| T3 | T2 | Trade-off docs after architecture docs | OK |
| T4 | T3 | Final status after full README content | OK |

### Test Co-Location Validation

| Task | Creates or modifies tested behavior? | Tests field | Gate | Result |
| --- | --- | --- | --- | --- |
| T1 | Documentation only | none | diff check | OK |
| T2 | Documentation only | none | diff check | OK |
| T3 | Documentation only | none | diff check | OK |
| T4 | Documentation/status only | none | diff check | OK |

### Requirement Coverage

| Requirement ID | Covered by | Status |
| --- | --- | --- |
| DOC-01 | T1, T4 | Complete |
| DOC-02 | T2 | Complete |
| DOC-03 | T2 | Complete |
| DOC-04 | T2 | Complete |
| DOC-05 | T3 | Complete |
| DOC-06 | T3 | Complete |
| DOC-07 | T3 | Complete |
| DOC-08 | T3 | Complete |
| DOC-09 | T1, T3, T4 | Complete |

**Coverage:** 9 total, 9 mapped to tasks, 0 unmapped.
