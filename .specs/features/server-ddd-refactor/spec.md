# Server DDD Refactor Specification

## Problem

Server behavior is correct but needs explicit boundaries between Nakama
runtime adapters, application services, domain lifecycle rules, infrastructure
persistence, and runtime support. Duplicated or misplaced rules logic makes the
game lifecycle harder to explain and risks drift from the tested shared rules
engine.

## Goals

- Make server game and lobby lifecycles explainable through
  domain/application/infrastructure layers.
- Consolidate Dots and Boxes rules into the tested shared rules engine.
- Preserve authoritative persistence-before-broadcast behavior.
- Preserve restart recovery, Storage Engine compatibility, RPC ids, realtime
  opcodes, and current client behavior.
- Add focused server tests around domain/application behavior.

## Out of Scope

- Production authentication.
- Advanced matchmaking.
- Spectator UI or replay UI.
- Timeout forfeits.
- Client visual changes.
- Storage migration for incompatible local data.

## Requirements

| ID | Requirement |
| --- | --- |
| SDD-01 | Server source exposes clear DDD layers: domain, application, infrastructure, adapters. |
| SDD-02 | Game lifecycle transitions are owned by a game aggregate/domain service. |
| SDD-03 | Lobby lifecycle is expressed through an application service. |
| SDD-04 | Match gameplay is expressed through an application service. |
| SDD-05 | Nakama Storage Engine access is isolated behind repositories. |
| SDD-06 | Shared rules engine is bundled into the Nakama runtime. |
| SDD-07 | Runtime rules duplication is removed. |
| SDD-08 | Accepted moves persist before broadcast. |
| SDD-09 | Restart/rejoin behavior remains compatible with existing `dots_games` records. |
| SDD-10 | Server tests cover domain/application lifecycle behavior. |
| SDD-11 | README and technical design explain the new lifecycle and layering. |
| SDD-12 | `server/src/index.ts` is the only root runtime source file; all adapter and runtime support code lives in named directories. |
| SDD-13 | Nakama RPC and match adapters are represented as classes with constructor-injected dependencies. |
| SDD-14 | Service, repository, and adapter creation is centralized in a runtime composition factory, with no inline application-service instantiation inside RPC or match methods. |
| SDD-15 | Adapter behavior remains contract-compatible: same RPC ids, opcodes, payloads, errors, logs, and `InitModule` registration behavior. |
| SDD-16 | Adapter/factory tests cover registration and serialization/parsing seams where practical. |

## Success Criteria

- `pnpm --filter shared test`, `pnpm --filter server test`,
  `pnpm --filter server lint`, `pnpm --filter server build`, `pnpm test`,
  `pnpm lint`, and `pnpm build` pass.
- README no longer says shared-rules bundling is future work.
- `server/src/index.ts` is the only root runtime source file.
- Runtime support code lives under `server/src/runtime/`.
- Nakama adapter code lives under `server/src/adapters/nakama/`.
- `server/src/runtime/rules.ts` remains only a compatibility adapter with no
  duplicated rules behavior.
