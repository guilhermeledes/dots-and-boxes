# Server DDD Refactor Tasks

## Execution Plan

```text
Phase 0:
  T0

Phase 1 parallel foundations:
  T0 -> T1 [P]
      -> T2 [P]
      -> T3 [P]
      -> T4 [P]

Phase 2 parallel core:
  T1 + T2 + T3 + T4 -> T5
  T3 + T4           -> T6 [P]
  T3 + T4           -> T7 [P]

Phase 3 parallel services:
  T5 + T6 + T7 -> T8 [P]
  T5 + T6 + T7 -> T9 [P]

Phase 4 parallel adapters:
  T8 -> T10 [P]
  T9 -> T11 [P]

Phase 5 finish:
  T10 + T11 -> T12
  T8 + T9   -> T13 [P]
  T12 + T13 -> T14
```

## Task Breakdown

- T0: Create feature planning artifacts. COMPLETE
- T1: Make shared rules runtime-safe. COMPLETE
- T2: Add server Vitest harness. COMPLETE
- T3: Define domain/application contracts. COMPLETE
- T4: Update shared rules bundle pipeline. COMPLETE
- T5: Implement game aggregate. COMPLETE
- T6: Implement Storage Engine repositories. COMPLETE
- T7: Implement Nakama infrastructure adapters. COMPLETE
- T8: Implement `LobbyLifecycleService`. COMPLETE
- T9: Implement `MatchGameplayService`. COMPLETE
- T10: Thin lobby RPC adapter. COMPLETE
- T11: Thin match handler adapter. COMPLETE
- T12: Remove procedural runtime duplication. COMPLETE
- T13: Update architecture docs. COMPLETE
- T14: Run final integration verification. COMPLETE
- T15: Move runtime support files under `server/src/runtime/`. COMPLETE
- T16: Add `NakamaAdapterFactory` composition root for repositories,
  infrastructure adapters, application services, and Nakama adapters. COMPLETE
- T17: Refactor lobby RPCs and lobby stream RPCs into constructor-injected
  adapter classes under `server/src/adapters/nakama/`. COMPLETE
- T18: Refactor match handling into `MatchHandlerAdapter` and extract realtime
  broadcasts into `MatchMessagePublisher`. COMPLETE
- T19: Add `NakamaRuntimeModule` registrar so `server/src/index.ts` only
  preserves the Nakama global bootstrap. COMPLETE
- T20: Add adapter tests for registration, lobby serialization, and match
  message opcode/payload serialization. COMPLETE

## Validation Gates

- Package gates: `pnpm --filter shared test`, `pnpm --filter shared build`,
  `pnpm --filter server test`, `pnpm --filter server lint`,
  `pnpm --filter server build`.
- Workspace gates: `pnpm test`, `pnpm lint`, `pnpm build`.
- Infrastructure gate: `docker compose -f infra/docker-compose.yml config`.
