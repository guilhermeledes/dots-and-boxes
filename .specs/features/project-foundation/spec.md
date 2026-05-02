# Project Foundation Specification

## Problem Statement

The project needs a concrete monorepo foundation before gameplay work can
begin. Without a workspace layout, local infrastructure, shared contracts,
Storage Engine persistence target, and test runner, later milestones would have
to invent commands and integration boundaries while implementing gameplay.

This feature establishes the runnable skeleton for the Arkadium Dots and Boxes
challenge while preserving the documented architecture: React + Vite client,
Nakama authoritative runtime, shared TypeScript contracts, Storage Engine
persistence, Nakama-managed PostgreSQL infrastructure, and Docker Compose.

## Goals

- [x] Create a `pnpm` workspace monorepo using root domain folders.
- [x] Define shared TypeScript contracts used by the client and Nakama runtime.
- [x] Establish local Nakama, Nakama-managed PostgreSQL, and client development services.
- [x] Define the Storage Engine persistence model for durable game state.
- [x] Add the first Vitest path for server-side rules work.
- [x] Document real setup, run, build, lint, and test commands once implemented.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Gameplay rules implementation | Covered by Milestone 2. |
| Lobby and matchmaking behavior | Covered by Milestone 3. |
| Atomic move persistence implementation | Covered by Milestone 4. |
| Reconnect flow implementation | Covered by Milestone 4. |
| Production deployment or CI | Not required for the Milestone 1 foundation. |

---

## User Stories

### P1: Monorepo Workspace Foundation - MVP

**User Story**: As a developer, I want a clear `pnpm` monorepo structure so
that client, server, shared contracts, and infrastructure work can evolve
without path or command ambiguity.

**Why P1**: Every later milestone depends on predictable folders, workspace
scripts, and cross-package imports.

**Acceptance Criteria**:

1. WHEN the repository is scaffolded THEN the system SHALL use `pnpm`
   workspaces with root domain folders: `client/`, `server/`, `shared/`, and
   `infra/`.
2. WHEN a developer inspects root scripts THEN the system SHALL expose
   `pnpm dev`, `pnpm build`, `pnpm test`, and `pnpm lint`.
3. WHEN a workspace package is added THEN the system SHALL keep package names,
   TypeScript settings, and script naming consistent across packages.

**Independent Test**: A developer can install dependencies and list workspace
packages from the repository root using `pnpm`.

---

### P1: Shared Contracts and Runtime Skeleton - MVP

**User Story**: As an implementer, I want shared game contracts and a Nakama
runtime skeleton so that client/server integration can be typed before real
gameplay behavior exists.

**Why P1**: Realtime and persistence milestones depend on stable shared types
and a server runtime build target.

**Acceptance Criteria**:

1. WHEN shared contracts are created THEN they SHALL include game, player,
   move, snapshot, and realtime message types aligned with the technical
   design.
2. WHEN the Nakama runtime package is built THEN it SHALL produce TypeScript
   output suitable for loading into the local Nakama service.
3. WHEN the browser client package is built THEN it SHALL be able to import the
   shared contracts without duplicating game-state types.

**Independent Test**: The shared package, server package, and client package
can each run their planned build command successfully.

---

### P1: Local Infrastructure and Persistence Foundation - MVP

**User Story**: As a developer, I want local Nakama, Nakama-managed
PostgreSQL, and a Storage Engine persistence model so that later features can
persist and recover authoritative game state.

**Why P1**: The challenge requires database-backed active games, match history,
and restart recovery.

**Acceptance Criteria**:

1. WHEN local infrastructure is defined THEN Docker Compose SHALL include
   PostgreSQL, Nakama, and the client development service.
2. WHEN Storage Engine persistence is defined THEN it SHALL model players, games,
   seats, moves, snapshots, current match ids, and outcomes.
3. WHEN local service configuration is documented THEN developers SHALL know
   the intended ports for Vite, Nakama HTTP, Nakama console, and PostgreSQL.

**Independent Test**: The Docker Compose configuration validates and the
Storage Engine model can be reviewed against the documented logical shape.

---

### P1: Test and Documentation Foundation - MVP

**User Story**: As a reviewer, I want a visible test path and honest README
commands so that I can evaluate how to run, verify, and extend the project.

**Why P1**: The challenge rewards correctness, testability, and clear
communication.

**Acceptance Criteria**:

1. WHEN the test foundation is added THEN Vitest SHALL run at least one initial
   rules-engine test path from the root workspace command.
2. WHEN implementation commands exist THEN README SHALL document the real
   monorepo setup, run, build, lint, and test commands.
3. WHEN README describes the foundation THEN it SHALL stay honest about what is
   implemented versus planned for later milestones.

**Independent Test**: A developer can run the documented root commands and see
the expected build/test behavior for the scaffold.

---

## Edge Cases

- WHEN a workspace package has no implementation yet THEN its scripts SHALL
  still fail clearly or perform a minimal scaffold check rather than silently
  hiding missing work.
- WHEN Docker Compose cannot start all services THEN the README SHALL make the
  required environment variables, ports, and dependency order inspectable.
- WHEN persistence docs are added before runtime code THEN collection definitions
  SHALL remain traceable to the technical design and future persistence tasks.
- WHEN shared contracts change in later milestones THEN client and server build
  gates SHALL catch incompatible imports.

---

## Requirement Traceability

| Requirement ID | Story | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| PF-01 | Monorepo Workspace Foundation | Define root `pnpm` workspace with `client/`, `server/`, `shared/`, and `infra/`. | Tasks | Complete |
| PF-02 | Monorepo Workspace Foundation | Define root scripts for `dev`, `build`, `test`, and `lint`. | Tasks | Complete |
| PF-03 | Shared Contracts and Runtime Skeleton | Define shared game, player, move, snapshot, and realtime message contracts. | Tasks | Complete |
| PF-04 | Shared Contracts and Runtime Skeleton | Scaffold Nakama TypeScript runtime package and build output. | Tasks | Complete |
| PF-05 | Shared Contracts and Runtime Skeleton | Scaffold React/Vite client package consuming shared contracts. | Tasks | Complete |
| PF-06 | Local Infrastructure and Persistence Foundation | Define Storage Engine persistence structure for durable game state. | Tasks | Complete |
| PF-07 | Local Infrastructure and Persistence Foundation | Define Docker Compose services for Nakama, PostgreSQL, and client dev. | Tasks | Complete |
| PF-08 | Test and Documentation Foundation | Configure Vitest and the first rules-engine test path. | Tasks | Complete |
| PF-09 | Test and Documentation Foundation | Document real setup, run, build, lint, and test commands in README. | Tasks | Complete |

**Coverage:** 9 total, 9 mapped to planned tasks, 0 unmapped.

---

## Success Criteria

- [x] A fresh clone can install dependencies with `pnpm`.
- [x] Root scripts exist for development, build, lint, and test workflows.
- [x] The monorepo has the agreed root domain folders and package boundaries.
- [x] Shared contracts compile and are importable from client and server code.
- [x] Local infrastructure and Storage Engine persistence structure are ready for
      Milestones 2-4.
- [x] The first Vitest path verifies that automated rules-engine tests can run.
