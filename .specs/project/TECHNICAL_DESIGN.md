# Technical Design: Arkadium Dots and Boxes

**Status:** Implemented
**Last updated:** 2026-05-03
**Owner:** Project maintainer
**Related docs:** `README.md`, `.specs/project/PROJECT.md`, `.specs/project/ROADMAP.md`

## Context

This project is an Arkadium coding challenge implementation of a browser-based,
real-time multiplayer Dots and Boxes game. The evaluation emphasizes system
design, real-time communication, persistence, restart recovery, and clear
documentation over visual polish.

The implemented stack is React + Vite for the browser client, Nakama for the
authoritative game server and real-time match runtime, TypeScript for shared
logic and contracts, Nakama Storage Engine for challenge game persistence
backed by Nakama's PostgreSQL database, and Docker Compose for local
development. The repository is a `pnpm` workspace monorepo with root domain
folders: `client/`, `server/`, `shared/`, and `infra/`.

## Problem Statement and Motivation

Players need to create or join a game, draw lines on the same shared board, and
see accepted moves reflected in near real time. Because Dots and Boxes has turn
rules, duplicate-move rejection, bonus turns, scoring, and deterministic end
conditions, the server must own all authoritative decisions. Clients may render
state and submit move intents, but they must not decide whether a move is legal
or whether a player has won.

The system must also preserve in-progress matches across server restart. This
requires durable snapshots, move history, player-seat records, and completed
match outcomes in Storage Engine objects.

## Goals

- Support two browser players in a shared real-time Dots and Boxes match.
- Keep game state, validation, scoring, turn progression, and game resolution
  authoritative in Nakama server-side match logic.
- Persist active game state after every accepted move so matches can resume
  after restart.
- Store completed match history with winner or draw, final scores, move count,
  duration, and completion reason.
- Notify lobby-connected clients about game availability changes in near real
  time without making stream payloads authoritative.
- Keep contracts and persistence models extensible enough for future spectator
  mode and more than two players.
- Document scaling, CDN placement, reconnect behavior, and trade-offs clearly
  for reviewers.

## Non-Goals

- Production authentication, account management, and user profiles.
- Skill-based matchmaking or advanced lobby queues.
- Full spectator mode or replay UI in v1.
- Native mobile clients.
- Highly polished art, animation, or custom visual effects.
- Full multi-node production deployment in v1; production scaling choices are
  documented but not implemented.

## Scope

### In Scope

- Browser lobby for player name entry, game creation, game discovery, realtime
  invalidation updates, rejoinable seated games, and game joining.
- Real-time gameplay for a default 5x5 dot grid, forming a 4x4 box grid.
- Authoritative Nakama match runtime for legal move validation, scoring, bonus
  turns, current turn, and end-of-game resolution.
- Nakama Storage Engine persistence for players, games, seats, moves,
  snapshots, current match ids, and completed outcomes.
- Reconnect-first disconnect handling using browser-held Nakama session context
  plus persisted game/player records.
- Automated tests for deterministic server-side rules.
- README architecture documentation and local run instructions once real
  commands exist.

### Out of Scope

- Timer-based forfeits in v1.
- Spectator-specific APIs and replay UI in v1.
- Analytics pipelines or data warehouse exports.
- Production-grade observability stack.
- CDN deployment implementation; v1 documents where CDN delivery fits.

## High-Level Architecture

```mermaid
flowchart LR
  Browser["React + Vite browser client"]
  SDK["Nakama JS client SDK"]
  Nakama["Nakama server"]
  Runtime["Authoritative match runtime"]
  Rules["Deterministic rules engine"]
  DB["Nakama Storage Engine\nPostgreSQL-backed"]

  Browser --> SDK
  SDK <-->|Realtime match messages| Nakama
  SDK <-->|Lobby stream invalidations| Nakama
  Nakama --> Runtime
  Runtime --> Rules
  Runtime <-->|Snapshots, moves, players, outcomes| DB
  SDK -->|Session/auth and lobby RPCs| Nakama
```

The browser client authenticates with Nakama, creates or joins matches, renders
the latest server snapshot, and sends move intents. Nakama routes real-time
messages to the authoritative match runtime. The runtime validates every move
with deterministic rules, persists accepted changes, and broadcasts the updated
snapshot to joined clients.

## Component Design

### Browser Client

Responsibilities:

- Manage anonymous or lightweight challenge-session login through Nakama.
- Render lobby, join/create controls, board state, scores, current turn, and
  game result.
- Store session context locally for refresh/reconnect and surface rejoinable
  games from lobby lists.
- Maintain a dedicated lobby stream socket while in the lobby and coalesce
  stream invalidations into bounded `list_games` refreshes.
- Submit move intents only; never mutate authoritative game state locally.
- Optimistically disable obvious invalid actions such as moves when it is not
  the local player's turn, while still relying on server rejection.
- Keep lobby navigation as a soft realtime disconnect; use explicit `Cancel
  room` and `Give up` actions for destructive lifecycle changes.

### Nakama Runtime

Responsibilities:

- Own authoritative match lifecycle.
- Seat players in games and expose lobby/create/join behavior.
- Join lobby-connected socket sessions to a custom stream and publish lobby
  invalidation events after durable lifecycle changes.
- Accept move-intent messages from connected players.
- Validate move legality, turn ownership, duplicate edges, bounds, box
  completion, bonus turns, and game completion.
- Persist accepted moves and snapshots through version-checked Storage Engine
  writes.
- Broadcast accepted snapshots, rejections, connection changes, and final
  outcomes.
- Rehydrate active game state from Storage Engine when needed after restart.
- Persist explicit waiting-room cancellation and active-game forfeit outcomes.

The runtime source is split into moderate DDD layers. `server/src/index.ts` is
the only root source file and only preserves the global Nakama `InitModule`
bootstrap. Runtime registration and Nakama-specific translation live under
`server/src/adapters/nakama/`.

- Nakama adapters: `LobbyRpcAdapter`, `LobbyStreamRpcAdapter`,
  `MatchHandlerAdapter`, and `MatchMessagePublisher` parse payloads, validate
  adapter-level identity assumptions, log, and serialize RPC or realtime
  responses. `NakamaRuntimeModule` registers the stable RPC ids and
  `dots_and_boxes` match module, while `NakamaAdapterFactory` centralizes
  repository, infrastructure adapter, application service, and adapter
  creation through explicit constructor injection.
- Application services: `LobbyLifecycleService` and `MatchGameplayService`
  express create/list/join/rejoin/cancel, connection, move, and forfeit use
  cases.
- Domain: the `Game` aggregate owns lifecycle transitions and delegates Dots
  and Boxes move application to the shared rules engine.
- Infrastructure: Storage Engine repositories isolate `dots_players` and
  `dots_games` access, while Nakama adapters isolate match registry lookup and
  lobby event publishing.
- Runtime support: `server/src/runtime/` contains JSON helpers, runtime
  contract types, the shared-rules compatibility adapter, and Nakama runtime
  declarations.

### Rules Engine

Responsibilities:

- Provide deterministic pure functions for Dots and Boxes state transitions.
- Keep board coordinates and edge identity canonical.
- Return explicit results for accepted moves, rejected moves, completed boxes,
  score changes, next turn, and final game status.
- Remain independently unit-testable outside the Nakama runtime wrapper.
- Be bundled directly into the Nakama runtime from the shared package so server
  behavior cannot drift from the tested rules implementation.

### Storage Engine Persistence

Responsibilities:

- Store player/session identities needed by the challenge flow in
  `dots_players`.
- Store active and completed games in `dots_games`.
- Store player seats, append-only move history, latest game snapshot, current
  replaceable match id, and completed outcome in each game document.
- Use object versions to reject conflicting writes.
- Rely on PostgreSQL as Nakama's backing database rather than app-owned SQL
  tables.

## State Model

### Game Snapshot

A persisted active-game snapshot contains:

- Game id.
- Grid dimensions.
- Game status: waiting, active, completed, or canceled.
- Ordered player seats.
- Current turn player id.
- Drawn edges.
- Claimed boxes.
- Scores by player.
- Move count.
- Version number for optimistic consistency.
- Created, updated, started, and completed timestamps where applicable.

Snapshots are the recovery source for active matches. Move history is the audit
log and future replay source.

### Edge Identity

Edges must be represented in a canonical form so duplicate detection is simple
and deterministic:

- Orientation: horizontal or vertical.
- Row and column index in grid coordinates.
- Player id and move sequence are stored separately from the edge identity.

### Box Identity

Boxes are represented by row and column index in the box grid. For a 5x5 dot
grid, valid box coordinates are 0-3 for rows and 0-3 for columns.

## Data Model

The implementation stores challenge game state in server-owned Nakama Storage
Engine collections. Nakama remains responsible for realtime sessions and
authoritative match runtime behavior, while PostgreSQL remains the backing
database managed by Nakama.

### `dots_players`

Server-owned player metadata keyed by Nakama user id.

- `playerId`
- `nakamaUserId`
- `displayName`
- `createdAt`
- `lastSeenAt`

### `dots_games`

One object per durable game, keyed by durable `gameId`.

- `gameId`
- `status`
- `grid`
- `playerSeats`
- `scores`
- `snapshot`
- `moves`
- `currentMatchId`
- `outcome`
- `createdAt`
- `updatedAt`
- `startedAt`
- `completedAt`

Canceled games keep their durable game document for audit/debugging but are
hidden from v1 lobby lists. Completed outcomes include
`completionReason: "board_filled" | "forfeit"` and may include
`forfeitedPlayerId`.

The `currentMatchId` is replaceable. After Nakama restarts, the lobby/rejoin
flow creates a fresh authoritative match for the same durable `gameId` and
updates the game document.

## Real-Time Message Contract

### Client to Server

`join_game`

- Game id.
- Player id or current Nakama session identity.

`submit_move`

- Game id.
- Player id.
- Edge orientation.
- Edge row.
- Edge column.
- Client-known snapshot version.

`forfeit_game`

- Game id.
- Player id.

### Server to Client

`game_snapshot`

- Full current game snapshot.
- Snapshot version.
- Reason: joined, move_accepted, reconnected, recovered, or completed.

`move_rejected`

- Rejection code.
- Human-readable reason.
- Current snapshot version.

`player_presence`

- Game id.
- Player id.
- Connected state.

`game_completed`

- Final snapshot.
- Winner player id or draw.
- Final scores.
- Move count.
- Completion reason and optional forfeited player id.

### Lobby Stream Events

The lobby uses Nakama custom stream mode `8` with label `dots-lobby-v1`.
Clients join through the socket RPC `join_lobby` and leave through
`leave_lobby` or socket disconnect. Browser `EventSource`/SSE is not used in
v1 because Nakama server-controlled streams already provide fanout over the
existing WebSocket transport.

`lobby_realtime_event`

- Reason: `game_created`, `game_started`, `game_canceled`, or
  `game_completed`.
- Game id.
- Latest lifecycle status.
- Occurrence timestamp.

Lobby stream events are invalidation signals only. The payload does not replace
`openGames` or `myGames`; receiving clients schedule a coalesced `list_games`
refresh so the server can compute player-specific visibility from durable
Storage Engine records. Stream-triggered refreshes use a `500ms` coalescing
window plus `0-250ms` jitter, do not run in parallel, and queue one follow-up
refresh if more events arrive while a refresh is in flight. This reduces
`list_games` RPC amplification during event bursts; raw custom-stream fanout is
unchanged in v1 and remains a future scaling consideration.

## Move Processing Flow

```mermaid
sequenceDiagram
  participant C as Client
  participant N as Nakama Runtime
  participant R as Rules Engine
  participant P as Storage Engine

  C->>N: submit_move(gameId, edge, playerId, version)
  N->>R: validate and apply move
  alt invalid move
    N-->>C: move_rejected(reason, currentVersion)
  else accepted move
    N->>P: version-checked write of game document
    P-->>N: write ack
    N-->>C: game_snapshot(move_accepted)
    N-->>C: game_completed, if final move ended game
  end
```

Accepted moves are persisted before broadcast so clients never receive a state
that cannot be recovered after restart. If persistence fails, the move is not
acknowledged as accepted.

## Persistence and Recovery

For each accepted move, the runtime persists the move history row and the new
latest snapshot as one logical write. When the game completes, the same
transition also records the completed outcome.

On runtime startup or match rejoin:

1. Look up the active game and latest snapshot.
2. Reconstruct in-memory match state from the snapshot.
3. Reconcile player seats with current Nakama presence.
4. Send the recovered snapshot to connected or reconnecting players.

The system treats the latest persisted snapshot as authoritative recovery state.
Move history remains available for audit, replay, and debugging.

## Disconnect and Reconnect Behavior

v1 uses a reconnect-first policy:

- A disconnected player is marked disconnected but not removed from the game.
- Waiting and active games remain available for seated players in the lobby's
  `myGames` list.
- On reconnect, the server validates the session/player seat and sends the
  latest persisted snapshot.
- Refreshing, closing the tab, or clicking `Lobby` is a soft disconnect and
  never cancels or completes a durable game.
- `Cancel room` is explicit and limited to waiting games.
- `Give up` is explicit and completes an active game by forfeit.
- No automatic timeout or forfeit is required in v1.

Future timeout behavior can be added as a lifecycle policy without changing the
core rules engine.

## Consistency Guarantees

- The server is the only writer of authoritative game state.
- A move is accepted only after rules validation succeeds.
- An accepted move and its resulting snapshot are persisted before broadcast.
- Snapshot versioning prevents stale client assumptions from silently
  overwriting newer state.
- Duplicate edge placement is rejected based on canonical edge identity.

## Security Considerations

- Clients are untrusted and can only submit intents.
- The runtime validates player seat, turn ownership, edge bounds, and duplicate
  moves for every request.
- Client-provided score, turn, completed-box, and winner fields are ignored.
- Nakama sessions identify players for the challenge flow, but v1 does not
  implement production-grade authentication or account recovery.
- Persistence writes should avoid trusting arbitrary client JSON beyond the
  defined message contract.

## Testing Strategy

### Unit Tests

Rules-engine and server lifecycle tests cover:

- Legal horizontal and vertical edge placement.
- Out-of-bounds move rejection.
- Duplicate edge rejection.
- Out-of-turn move rejection.
- Normal turn rotation.
- Bonus turn when at least one box is completed.
- Multiple-box completion from a single move.
- Winner and draw resolution after all edges are drawn.
- Game aggregate seating, start, move rejection, accepted move history, and
  forfeit completion.
- Lobby and match application service persistence and event-publishing order.

### Integration Tests

Runtime and persistence tests should cover:

- Accepted move persists both move history and latest snapshot.
- Completed move records match outcome.
- Recovered game snapshot matches pre-restart state.
- Reconnect restores the correct player seat and snapshot.
- Invalid move rejection does not mutate persisted state.

### Manual Verification

Before delivery:

- Two browser windows can join the same game and see the same state.
- Moves appear in near real time after server acceptance.
- Refresh or reconnect restores the active match.
- Restart recovery preserves an in-progress match.

## Monitoring and Observability

v1 should use structured logs for:

- Game creation.
- Player join and reconnect.
- Accepted move.
- Rejected move with rejection code.
- Snapshot persistence failure.
- Game completion.

Production deployment would add metrics for active matches, connected players,
move latency, rejected move counts, Storage Engine write latency, restart recovery
success, and runtime errors.

## Performance and Scaling

The v1 local implementation targets correctness over distributed scale.

For 10,000 concurrent players:

- Use Nakama clustering for real-time connection and match distribution.
- Keep authoritative match state in memory per active match, with Storage
  Engine as durable recovery and history storage.
- Partition workload by match id so a single authoritative owner processes a
  match at a time.
- Keep move payloads small and broadcast compact snapshots or deltas where
  appropriate.
- Add Storage Search/read projections or dedicated indexed read models for
  active game lookup, move history, and match history queries.
- Use connection, persistence latency, and match-runtime metrics to identify
  bottlenecks before scaling Storage Engine write throughput.

## CDN and Asset Delivery

The React/Vite client can be built as static assets and served through a CDN in
production. The CDN should cache immutable JavaScript, CSS, image, and font
assets. Real-time Nakama WebSocket traffic and API calls remain origin-bound and
are not cached by the CDN.

## Alternatives Considered

### Custom Node.js and Socket.IO

This would provide full control over WebSocket behavior, but it would require
building more session, lobby, match, and persistence infrastructure directly.
For this challenge, Nakama better demonstrates focus on authoritative game logic
and architecture instead of transport plumbing.

### Client-Authoritative Gameplay

This would simplify the server but fails the correctness goals. It allows
clients to disagree, cheat, or compute divergent scores. It is rejected.

### Snapshot-Only Persistence

Persisting only the latest snapshot is enough for restart recovery but weak for
history, debugging, and future replay. v1 persists both latest snapshot and
append-only moves.

### Browser SSE for Lobby Updates

Server-Sent Events would be a reasonable choice with a custom HTTP backend, but
it would add a second streaming service alongside Nakama. v1 uses Nakama custom
streams because they are server-controlled, fit the existing socket transport,
and require no additional persistence model.

## Implementation Plan

1. Establish the `pnpm` workspace monorepo with `client/`, `server/`,
   `shared/`, and `infra/`.
2. Add the React/Vite client, Nakama runtime module structure, shared
   game-state types, and local Docker Compose services.
3. Define Storage Engine collections for players, game documents, moves,
   snapshots, current match ids, and outcomes.
4. Implement the deterministic rules engine with unit tests.
5. Implement Nakama lobby/create/join behavior and authoritative match runtime.
6. Implement atomic accepted-move persistence and restart recovery.
7. Implement the browser lobby and board UI using server snapshots.
8. Implement reconnect behavior using stored session and game context.
9. Complete README architecture, persistence, scaling, CDN, disconnect, and future
   improvement sections.
10. Run automated tests and manual two-window gameplay/recovery verification.

## Rollback Plan

Because the project is pre-production and local-first, rollback is primarily
source-control based:

- Keep changes grouped by coherent milestones.
- Revert the latest feature change if it breaks rules correctness, persistence,
  or local startup.
- If the Storage Engine document model changes incompatibly, provide a clear
  local data reset path or compatibility note.
- Preserve the deterministic rules tests as the minimum safety gate before
  accepting gameplay changes.

## Risks

- Nakama runtime APIs and TypeScript module constraints may shape the exact
  implementation structure; this design records the required behavior rather
  than fixed file paths.
- Restart recovery depends on persisting after every accepted move. Any
  broadcast-before-persist shortcut would violate the recovery requirement.
- Reconnect-first behavior can leave games waiting indefinitely without a
  timeout policy. This is acceptable for v1 but should be documented.
- Supporting more than two players later requires careful turn-order and scoring
  generalization, so v1 data structures should not hard-code exactly two seats.
- The challenge timeline is short, so README honesty about trade-offs is as
  important as implementation completeness.

## Open Questions

- What exact local commands will be used once the workspace is scaffolded?
- Should v1 expose match history in the UI, or only persist it and document it?
- What reconnect timeout or forfeit policy should be introduced after v1?
