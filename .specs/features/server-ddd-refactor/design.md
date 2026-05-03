# Server DDD Refactor Design

## Target Architecture

```text
server/src/index.ts
    ↓
adapters/nakama/runtime-module.ts
    ↓
Nakama adapter classes
  LobbyRpcAdapter, LobbyStreamRpcAdapter, MatchHandlerAdapter, MatchMessagePublisher
    ↓
Application services
  LobbyLifecycleService, MatchGameplayService
    ↓
Domain
  Game aggregate, rule-engine adapter, snapshot copy helpers
    ↓
Infrastructure
  StorageGameRepository, StoragePlayerRepository, NakamaMatchRegistry, LobbyEventPublisher
    ↓
Nakama runtime APIs and Storage Engine
```

`index.ts` remains the only root source file because Nakama and Rollup need a
clear global runtime entrypoint. All other runtime code is grouped by layer:

```text
server/src/
  index.ts
  adapters/nakama/
    runtime-module.ts
    nakama-adapter-factory.ts
    lobby-rpc-adapter.ts
    lobby-stream-rpc-adapter.ts
    match-handler-adapter.ts
    match-message-publisher.ts
  runtime/
    json.ts
    types.ts
    rules.ts
    nakama-runtime.d.ts
  application/
  domain/
  infrastructure/
```

## Interfaces

- `GameRepository`: load, create, save, list lobby games, get/store current
  match id.
- `PlayerRepository`: upsert, find by Nakama user id, touch.
- `MatchRegistry`: find or create current Nakama match for a durable `gameId`.
- `LobbyEventPublisher`: publish invalidation events after durable writes.
- `LobbyLifecycleService`: create, list, join, rejoin, cancel.
- `MatchGameplayService`: connect, disconnect, submit move, forfeit.
- `Game` aggregate: start, seat player, rejoin seat, cancel,
  connect/disconnect seat, apply accepted move, complete by forfeit.
- `NakamaAdapterFactory`: creates repositories, infrastructure adapters,
  application services, RPC adapters, stream adapters, match handlers, and
  message publishers through explicit constructor injection.
- `NakamaRuntimeModule`: registers stable RPC ids and the `dots_and_boxes`
  match module against Nakama's initializer.
- `LobbyRpcAdapter`: parses lobby RPC payloads, enforces authenticated
  player-id checks, logs, and serializes stable success/error envelopes.
- `LobbyStreamRpcAdapter`: joins/leaves authenticated socket sessions on the
  custom lobby stream.
- `MatchHandlerAdapter`: preserves the `nkruntime.MatchHandler` lifecycle while
  delegating gameplay use cases to `MatchGameplayService`.
- `MatchMessagePublisher`: owns realtime opcode and payload serialization for
  snapshots, rejections, presence, and completion messages.

## Build Decision

Import shared rules source into the server bundle and update
Rollup/TypeScript config so `server/dist/index.js` remains one ES5-compatible
Nakama runtime file. Refactor shared rules away from runtime-unsafe built-ins
before server bundling depends on it.

## Testing Decision

- Use fake repositories for domain/application tests.
- Add adapter tests for runtime registration, lobby RPC serialization, and
  match message opcode/payload serialization.
