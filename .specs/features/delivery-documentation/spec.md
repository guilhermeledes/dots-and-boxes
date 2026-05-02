# Delivery Documentation Specification

## Problem Statement

Reviewers need to understand how the solution works, how to run it, and what
trade-offs were made. The challenge explicitly evaluates architecture,
persistence, scaling, and communication quality, so documentation is part of
the deliverable rather than a final polish task.

This feature makes the repository reviewable after the playable persistent
multiplayer implementation lands.

## Goals

- [x] Keep README setup and verification commands aligned with real scripts.
- [x] Explain state flow between React, Nakama, the rules engine, and
      Nakama Storage Engine.
- [x] Document Storage Engine persistence guarantees and restart recovery behavior.
- [x] Document Nakama RPC and realtime message contracts.
- [x] Explain reconnect-first behavior and the no-timeout v1 trade-off.
- [x] Describe production scaling, CDN placement, spectator/replay extension,
      and future improvements.
- [x] Record final verification results honestly.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Implementing missing gameplay behavior | Covered by earlier milestones. |
| Production deployment automation | v1 documents production considerations only. |
| CI pipeline | Nice to have, but not required for challenge completion. |
| Generated architecture images | Mermaid or prose is enough unless implementation adds rendered assets. |
| Match history UI documentation as implemented behavior | v1 persists and documents match history without a UI. |

---

## User Stories

### P1: Runnable Local Instructions - MVP

**User Story**: As a reviewer, I want accurate local setup and run commands so
that I can start and verify the project without guessing.

**Why P1**: Runnable documentation is a required deliverable.

**Acceptance Criteria**:

1. WHEN README lists prerequisites THEN it SHALL include the required Node,
   `pnpm`, Docker, and Docker Compose expectations.
2. WHEN README lists install commands THEN they SHALL match the actual
   workspace package manager and scripts.
3. WHEN README lists local service ports THEN it SHALL describe Vite,
   Nakama HTTP/WebSocket, Nakama console, and PostgreSQL backing-service ports.
4. WHEN README describes Docker Compose startup THEN it SHALL include the
   required server build step and env-file usage.
5. WHEN implementation commands change THEN README SHALL be updated in the same
   change.

**Independent Test**: A reviewer can follow README commands from a clean clone
to install, build, validate Compose config, and start the local stack.

---

### P1: Architecture and State Flow - MVP

**User Story**: As a technical reviewer, I want a concise architecture
explanation so that I can trace a move from browser intent to durable state.

**Why P1**: Architecture and real-time state management are core evaluation
areas.

**Acceptance Criteria**:

1. WHEN README explains architecture THEN it SHALL identify React, Nakama,
   rules engine, Storage Engine, and shared contracts.
2. WHEN README explains move processing THEN it SHALL state that the client
   submits intents and the server owns validation, scoring, turns, and
   completion.
3. WHEN README explains persistence THEN it SHALL state that accepted moves and
   snapshots are persisted before broadcast.
4. WHEN README explains recovery THEN it SHALL identify latest snapshots as the
   active-game recovery source and move history as the audit/replay source.

**Independent Test**: A reviewer can read the architecture section and explain
which component owns each part of game state.

---

### P1: Persistence and Contract Documentation - MVP

**User Story**: As a reviewer, I want persistence and message contracts
documented so that I can evaluate persistence and realtime boundaries.

**Why P1**: Storage model design and communication contracts are explicit
challenge criteria.

**Acceptance Criteria**:

1. WHEN README documents persistence THEN it SHALL describe `dots_players` and
   `dots_games` Storage Engine collections.
2. WHEN README documents restart recovery THEN it SHALL explain how active game
   state maps to the persisted game document snapshot and seats.
3. WHEN README documents match history THEN it SHALL explain stored completed
   outcomes without claiming a v1 history UI exists.
4. WHEN README documents Nakama integration THEN it SHALL describe lobby RPCs,
   match join behavior, and realtime message types.

**Independent Test**: A reviewer can compare README persistence and message
contract sections to the Storage Engine model and shared types without finding
false claims.

---

### P1: Disconnect and Recovery Trade-Offs - MVP

**User Story**: As a reviewer, I want disconnect behavior documented so that I
can evaluate whether the v1 policy is reasonable.

**Why P1**: Disconnection handling is required, but the exact policy is a
design choice.

**Acceptance Criteria**:

1. WHEN a player disconnects THEN README SHALL explain that v1 marks the seat
   disconnected and keeps the active game available.
2. WHEN a player reconnects THEN README SHALL explain that session/game context
   restores the seat and latest snapshot.
3. WHEN README describes timeout behavior THEN it SHALL clearly state that v1
   does not implement timeout or forfeit policy.
4. WHEN README discusses future work THEN it SHALL describe how timeout or
   forfeit behavior could be added later.

**Independent Test**: A reviewer can understand what happens on refresh,
temporary disconnect, and long disconnect without inspecting code.

---

### P2: Production Considerations

**User Story**: As a reviewer, I want production-scale notes so that I can see
how the local architecture would evolve for 10,000 concurrent players.

**Why P2**: Scaling and CDN strategy are requested in the architecture write-up,
but v1 does not need to implement production deployment.

**Acceptance Criteria**:

1. WHEN README discusses scale THEN it SHALL describe Nakama clustering,
   match ownership, Storage Engine and read-path bottlenecks, and metrics to
   watch.
2. WHEN README discusses persistence at scale THEN it SHALL describe Storage
   Search, write throughput, and future read paths for history/replay.
3. WHEN README discusses CDN usage THEN it SHALL place static Vite assets
   behind a CDN while keeping realtime Nakama traffic origin-bound.
4. WHEN README discusses spectator mode THEN it SHALL describe a future path
   using persisted move history plus live match updates.

**Independent Test**: A reviewer can find concise answers to the challenge's
scaling, CDN, and spectator extension questions.

---

### P1: Final Verification Record - MVP

**User Story**: As a maintainer, I want final verification recorded so that the
delivered repository is honest about what passed and what remains manual.

**Why P1**: The final deliverable should be reviewable and not overclaim
untested behavior.

**Acceptance Criteria**:

1. WHEN final delivery is prepared THEN README SHALL list the automated gates
   that were run.
2. WHEN final delivery is prepared THEN README SHALL list manual two-window
   gameplay and restart recovery checks.
3. WHEN a planned check could not be run THEN README or the final handoff SHALL
   state the reason and the exact remaining manual check.
4. WHEN roadmap statuses are updated THEN they SHALL reflect verified behavior,
   not intended behavior.

**Independent Test**: A reviewer can see final verification commands and manual
check outcomes without relying on chat history.

---

## Edge Cases

- WHEN implementation differs from the draft technical design THEN README SHALL
  document actual behavior and the specs or roadmap SHALL be corrected.
- WHEN Docker Compose requires a local env file THEN README SHALL point to the
  example file and required overrides.
- WHEN a feature remains planned THEN README SHALL label it as planned or
  future work instead of implemented behavior.
- WHEN final verification is partial THEN the delivery notes SHALL separate
  automated checks from manual checks and unverified items.
- WHEN explaining Storage Engine persistence with Nakama THEN README SHALL
  explain the challenge-driven trade-off instead of implying it is the only
  Nakama persistence option.

---

## Requirement Traceability

| Requirement ID | Story | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| DOC-01 | Runnable Local Instructions | Document local setup, ports, scripts, and Docker Compose flow. | Tasks | Complete |
| DOC-02 | Architecture and State Flow | Explain state flow between React, Nakama, rules engine, and Storage Engine. | Tasks | Complete |
| DOC-03 | Persistence and Contract Documentation | Document Storage Engine persistence/recovery guarantees. | Tasks | Complete |
| DOC-04 | Persistence and Contract Documentation | Document Nakama RPC and realtime message contracts. | Tasks | Complete |
| DOC-05 | Disconnect and Recovery Trade-Offs | Explain disconnect/reconnect behavior and v1 no-timeout trade-off. | Tasks | Complete |
| DOC-06 | Production Considerations | Describe how the system would scale to 10,000 concurrent players. | Tasks | Complete |
| DOC-07 | Production Considerations | Describe CDN placement for static client assets. | Tasks | Complete |
| DOC-08 | Production Considerations | Describe future spectator/replay path using move history plus live updates. | Tasks | Complete |
| DOC-09 | Final Verification Record | Include final verification commands and "What I'd Do Differently With More Time." | Tasks | Complete |

**Coverage:** 9 total, 9 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [x] README claims match implemented behavior and do not overstate planned
      work.
- [x] README includes architecture, persistence model, message contract, reconnect,
      scaling, CDN, spectator/replay, verification, and future-improvements
      sections.
- [x] Final verification records `pnpm build`, `pnpm test`, `pnpm lint`,
      Docker Compose config validation, two-window gameplay, completed outcome
      persistence, and active-game restart recovery.
- [x] `.specs/project/ROADMAP.md` references the feature specs and marks
      statuses honestly after verification.
