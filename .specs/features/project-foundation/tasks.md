# Project Foundation Tasks

**Spec**: `.specs/features/project-foundation/spec.md`  
**Design source**: `.specs/project/TECHNICAL_DESIGN.md`  
**Status**: Complete

---

## Execution Plan

### Phase 1: Workspace Foundation

```text
T1
```

### Phase 2: Independent Package Foundations

```text
      ┌→ T2 ─┬→ T3 ─┐
T1 ───┤      ├→ T4 ─┼→ T6
      └→ T5 ─┘     │
             T2 ─→ T7
```

### Phase 3: Documentation

```text
T1 + T2 + T3 + T4 + T5 + T6 + T7 → T8
```

---

## Task Breakdown

### T1: Define pnpm Workspace Foundation

**What**: Create the root `pnpm` workspace structure and package conventions.  
**Where**: Repository root, `client/`, `server/`, `shared/`, `db/`, `infra/`  
**Depends on**: None  
**Reuses**: Existing project roadmap and technical design.  
**Requirement**: PF-01, PF-02

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Root `pnpm-workspace.yaml` includes `client`, `server`, `shared`, `db`,
      and `infra` workspace entries as applicable.
- [x] Root `package.json` defines `dev`, `build`, `test`, and `lint` scripts.
- [x] Workspace package names and script names follow one convention.
- [x] Root TypeScript configuration is present or intentionally deferred with
      a documented reason.

**Tests**: none  
**Gate**: `pnpm install` succeeds from the repository root.  
**Commit**: `chore: initialize pnpm monorepo`

---

### T2: Define Shared TypeScript Contracts

**What**: Create shared contracts for game state, players, moves, snapshots,
and realtime messages.  
**Where**: `shared/`  
**Depends on**: T1  
**Reuses**: `.specs/project/TECHNICAL_DESIGN.md` state model and message
contract.  
**Requirement**: PF-03

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Shared package exports game, player, move, snapshot, and realtime message
      types.
- [x] Edge and box identifiers follow canonical row/column/orientation
      conventions.
- [x] Types avoid hard-coding exactly two players where future extensibility is
      straightforward.
- [x] Shared package has a build or typecheck script.

**Tests**: none  
**Gate**: `pnpm --filter shared build` succeeds.  
**Commit**: `feat(shared): add game state contracts`

---

### T3: Scaffold Nakama Runtime Package

**What**: Create the TypeScript package for Nakama runtime modules and build
output.  
**Where**: `server/`  
**Depends on**: T1, T2  
**Reuses**: Shared contracts from T2.  
**Requirement**: PF-04

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Server package has TypeScript configuration for Nakama runtime source.
- [x] Runtime entrypoint exists with minimal registration placeholder.
- [x] Server package imports shared contracts without duplicating them.
- [x] Build output path is compatible with the local Nakama service planned in
      `infra/`.

**Tests**: none  
**Gate**: `pnpm --filter server build` succeeds.  
**Commit**: `chore(server): scaffold nakama runtime package`

---

### T4: Scaffold React/Vite Client Package

**What**: Create the browser client package and verify it can consume shared
contracts.  
**Where**: `client/`  
**Depends on**: T1, T2  
**Reuses**: Shared contracts from T2.  
**Requirement**: PF-05

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `frontend-design` only when UI work begins in
  later milestones

**Done when**:

- [x] Client package uses React + Vite + TypeScript.
- [x] Minimal app shell exists without implementing gameplay UI.
- [x] Client imports at least one shared contract through workspace linking.
- [x] Client dev server is configured for the planned local Vite port `5173`.

**Tests**: none  
**Gate**: `pnpm --filter client build` succeeds.  
**Commit**: `chore(client): scaffold vite app`

---

### T5: Add SQL Migration Foundation

**What**: Define SQL migrations for the durable persistence schema.  
**Where**: `db/`  
**Depends on**: T1  
**Reuses**: Technical design data model.  
**Requirement**: PF-06

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Migration structure exists under `db/`.
- [x] Initial migration defines players, games, game players, moves, game
      snapshots, and match outcomes.
- [x] Foreign keys and indexes support game lookup, player seats, move history
      by game/sequence, and completed match history.
- [x] Schema documentation explains how tables map to restart recovery and
      match history.

**Tests**: none  
**Gate**: Migration SQL is applied by the Docker/PostgreSQL flow in T6 or has a
documented manual apply command.  
**Commit**: `feat(db): add initial game persistence schema`

---

### T6: Define Local Docker Compose Infrastructure

**What**: Add local services for PostgreSQL, Nakama, and client development.  
**Where**: `infra/`  
**Depends on**: T3, T4, T5  
**Reuses**: Server build output and database migrations.  
**Requirement**: PF-07

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Docker Compose defines PostgreSQL, Nakama, and client services.
- [x] Planned ports are documented: Vite `5173`, Nakama HTTP `7350`, Nakama
      console `7351`, PostgreSQL `5432`.
- [x] Environment variables needed for local services are declared through an
      example env file or README section.
- [x] Nakama can load the built server runtime module path.

**Tests**: none  
**Gate**: `docker compose -f infra/docker-compose.yml config` succeeds.  
**Commit**: `chore(infra): add local docker compose stack`

---

### T7: Configure Vitest Test Foundation

**What**: Add the first automated test path for deterministic rules work.  
**Where**: `shared/` or `server/`, depending on where the rules entrypoint is
created during implementation.  
**Depends on**: T1, T2  
**Reuses**: Shared contracts from T2.  
**Requirement**: PF-08

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`

**Done when**:

- [x] Vitest is configured for the package that will own deterministic rules.
- [x] A first placeholder or minimal rules-engine test runs through the root
      `pnpm test` command.
- [x] Test command fails on real assertion failures.
- [x] No gameplay rule behavior beyond the foundation test path is implemented.

**Tests**: unit  
**Gate**: `pnpm test` succeeds.  
**Commit**: `test: add rules engine test foundation`

---

### T8: Document Real Foundation Commands

**What**: Update README with implemented monorepo setup, run, build, lint, test,
and local infrastructure commands.  
**Where**: `README.md`  
**Depends on**: T1, T2, T3, T4, T5, T6, T7  
**Reuses**: Actual scripts and Docker Compose files created by prior tasks.  
**Requirement**: PF-09

**Tools**:

- MCP: local filesystem
- Skill: `tlc-spec-driven`, `docs-writer`

**Done when**:

- [x] README documents the domain-folder monorepo layout.
- [x] README setup/run/test commands match real package scripts.
- [x] README documents local service ports and required environment variables.
- [x] README stays explicit that gameplay, realtime, and recovery behavior are
      handled by later milestones unless already implemented.

**Tests**: none  
**Gate**: `pnpm build`, `pnpm test`, and Docker Compose config validation pass
using the documented commands.  
**Commit**: `docs: document monorepo foundation`

---

## Requirement Coverage

| Requirement ID | Covered by | Status |
| --- | --- | --- |
| PF-01 | T1 | Complete |
| PF-02 | T1 | Complete |
| PF-03 | T2 | Complete |
| PF-04 | T3 | Complete |
| PF-05 | T4 | Complete |
| PF-06 | T5 | Complete |
| PF-07 | T6 | Complete |
| PF-08 | T7 | Complete |
| PF-09 | T8 | Complete |

**Coverage:** 9 total, 9 mapped to tasks, 0 unmapped.

---

## Diagram-Definition Cross-Check

| Task | Depends on field | Execution diagram prerequisite | Result |
| --- | --- | --- | --- |
| T1 | None | Starts Phase 1 | OK |
| T2 | T1 | After T1 | OK |
| T3 | T1, T2 | After T2 | OK |
| T4 | T1, T2 | After T2 | OK |
| T5 | T1 | After T1, parallel with T2 | OK |
| T6 | T3, T4, T5 | After server, client, and db foundations | OK |
| T7 | T1, T2 | After shared contracts | OK |
| T8 | T1, T2, T3, T4, T5, T6, T7 | Final documentation phase | OK |

---

## Test Co-Location Validation

| Task | Creates or modifies tested behavior? | Tests field | Gate | Result |
| --- | --- | --- | --- | --- |
| T1 | Workspace scripts only | none | `pnpm install` | OK |
| T2 | Types only | none | `pnpm --filter shared build` | OK |
| T3 | Runtime skeleton only | none | `pnpm --filter server build` | OK |
| T4 | Client shell only | none | `pnpm --filter client build` | OK |
| T5 | Schema only | none | Migration apply/config gate | OK |
| T6 | Infrastructure config only | none | Docker Compose config | OK |
| T7 | Test foundation | unit | `pnpm test` | OK |
| T8 | Documentation only | none | Documented command smoke | OK |
