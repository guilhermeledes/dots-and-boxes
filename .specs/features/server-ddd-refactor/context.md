# Server DDD Refactor Context

## Decisions

- Refactor scope: broader cleanup is allowed, but client behavior must stay
  stable unless a public contract change is clearly necessary.
- DDD depth: use moderate DDD with aggregates, application services,
  repositories, and infrastructure adapters; avoid heavy ceremony.
- Rules strategy: consolidate server gameplay rules with `shared/src/rules.ts`
  now so the Nakama runtime no longer mirrors Dots and Boxes logic.
- Parallel execution: use sub-agents only for disjoint write scopes. Workers
  must not revert each other's changes and must reconcile shared contracts
  before final verification.

## Constraints

- Preserve Nakama Storage Engine `dots_players` and `dots_games` shapes.
- Preserve current RPC ids, realtime opcodes, message payloads, and client
  behavior.
- Preserve persistence-before-broadcast for accepted moves and completions.
- Preserve restart/rejoin compatibility with existing durable game records.
