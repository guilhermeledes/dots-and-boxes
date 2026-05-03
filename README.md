# Arkadium Coding Challenge

## Current Implementation

This repository implements the challenge with **Nakama** as the
authoritative game server instead of a custom Socket.IO server. Nakama handles
player sessions, lobby RPCs, authoritative match communication, and
durable game persistence through Nakama Storage Engine collections backed by
Nakama's PostgreSQL database. The browser client uses React + Vite and the
Nakama JavaScript client SDK. The implementation is a `pnpm` workspace monorepo
using root domain folders for `client/`, `server/`, `shared/`, and `infra/`.

The project technical design is tracked in
`.specs/project/TECHNICAL_DESIGN.md`.

## Implementation Status

Implemented:

- `client/`: React + Vite + TypeScript browser app on port `5173`, with
  display-name login, lobby controls, realtime lobby invalidation, configurable
  game grid creation, rejoinable game lists, explicit cancel/forfeit actions,
  local session recovery context, and a playable board UI backed by server
  snapshots.
- `server/`: modern TypeScript Nakama runtime bundled to one compatible
  JavaScript module, with lobby RPCs, custom lobby stream fanout,
  DDD-style domain/application/infrastructure layers, authoritative match
  lifecycle, presence updates, move validation through the shared rules engine,
  Storage Engine snapshots, move history, and completed match outcomes.
- `shared/`: shared game, player, move, snapshot, lobby, realtime message, and
  deterministic rules-engine contracts.
- `infra/`: Docker Compose stack for Nakama, its PostgreSQL backing database,
  and client dev.

Verified in this workspace:

- `pnpm build`
- `pnpm test`
- `pnpm lint`
- `docker compose -f infra/docker-compose.yml config`
- `pnpm --filter shared test` with 18 rules-engine tests
- Isolated Docker bootstrap on alternate ports: Nakama health and Vite client
  HTTP response.
- SDK smoke flow: authenticate two players, create/list/join/rejoin one game,
  join one realtime match, submit one accepted move, and verify persisted
  Storage Engine game state.
- Nakama restart recovery smoke: recreate the Nakama container and rejoin the
  same active game from the latest persisted snapshot.
- Rejoinable lifecycle behavior: disconnecting or clicking `Lobby` keeps the
  durable seat, waiting rooms can be canceled explicitly, and active games can
  be completed by explicit forfeit.
- Two-browser Playwright flow: two isolated browser contexts create, join, play
  all 40 edges, synchronize after every accepted move, and show completion UI.
- Completed outcome smoke: a fresh completed game stores final scores, move
  count, duration, and outcome in its Storage Engine game document.

## Local Development

Prerequisites:

- Node.js with Corepack available.
- `pnpm` `10.26.1`.
- Docker Desktop or Docker Engine with Docker Compose.

Install dependencies:

```sh
pnpm install
```

Run workspace checks:

```sh
pnpm build
pnpm test
pnpm lint
```

Package-specific checks:

```sh
pnpm --filter shared build
pnpm --filter server build
pnpm --filter server test
pnpm --filter client build
pnpm --filter shared test
```

Run the client dev server directly:

```sh
pnpm --filter client dev
```

Validate the local Docker Compose stack:

```sh
docker compose -f infra/docker-compose.yml config
```

Start the local stack after building the server runtime:

```sh
pnpm dev:full
```

If PostgreSQL logs `Skipping initialization`, Docker is reusing an existing
local Nakama database volume. The application no longer relies on custom
PostgreSQL init migrations; game state is stored through Nakama Storage Engine.

Local service ports:

| Service | Port | Purpose |
| --- | --- | --- |
| Vite client | `5173` | Browser app |
| PostgreSQL | `5432` | Nakama backing database |
| Nakama HTTP/WebSocket | `7350` | Client API and realtime transport |
| Nakama console | `7351` | Local Nakama admin console |

The default local database settings are in `infra/.env.example`. Nakama manages
its own PostgreSQL schema on startup; challenge game data is stored in Nakama
Storage Engine collections.

If one of the default host ports is already in use, override `CLIENT_PORT`,
`POSTGRES_PORT`, `NAKAMA_HTTP_PORT`, or `NAKAMA_CONSOLE_PORT` in a local env
file and pass it with `--env-file`.

## Monorepo Layout

```text
client/  React + Vite browser client
server/  Nakama TypeScript runtime module
shared/  TypeScript contracts shared by client and server
infra/   Docker Compose and local environment examples
```

## Architecture

The browser authenticates with Nakama using a challenge-friendly device
session, then calls lobby RPCs to create, list, join, or rejoin durable games.
RPC responses always distinguish the stable durable `gameId` from the current
Nakama `matchId`, because a match can be recreated after a runtime restart
while the durable game remains the same.

During play, the client renders the latest `GameSnapshot` and sends
`submit_move` intents with the edge and known snapshot version. The client does
not decide whether a move is legal. The Nakama match runtime validates the move,
updates authoritative state, persists accepted changes, and only then
broadcasts the updated snapshot.

```text
React client
  -> Nakama auth and lobby RPCs
  -> Nakama lobby stream invalidation over WebSocket
  -> Nakama authoritative match messages
  -> adapters/nakama RPC, stream, and match adapter classes
  -> lobby and match application services
  -> Game aggregate and shared rules engine
  -> Storage Engine repositories and Nakama infrastructure adapters
  -> Nakama Storage Engine dots_players/dots_games objects
  -> broadcast lobby events and match snapshot/rejection/presence/completion messages
```

The server is organized into moderate DDD layers. `server/src/index.ts` is only
the Nakama bootstrap for the global `InitModule`; registration is delegated to
`adapters/nakama/runtime-module.ts`. The Nakama adapter layer contains
constructor-injected classes for lobby RPCs, lobby stream RPCs, match handling,
message publishing, and runtime composition. Application services own lobby and
gameplay use cases. The `Game` aggregate owns lifecycle transitions such as
seating, starting, canceling, connection status, accepted moves, and forfeits.
Storage Engine access is isolated behind repositories, and Nakama-specific
match lookup and lobby publishing live in infrastructure adapters.

The client keeps Nakama protocol and socket handling in `client/src/nakama.ts`,
browser recovery persistence in `client/src/storage.ts`, app orchestration in
`client/src/App.tsx`, side effects in controller hooks under `client/src/hooks`,
and rendering in presentational components under `client/src/components`.

The shared package contains the tested pure rules engine used for
deterministic rules coverage. Rollup bundles those shared rules directly into
the ES5-compatible `server/dist/index.js` file that Nakama loads from Docker;
`server/src/runtime/rules.ts` is only a compatibility adapter.

## Runtime Contracts

Lobby RPC ids:

| RPC | Purpose |
| --- | --- |
| `create_game` | Upserts the authenticated player, creates a durable waiting game with an optional `2..8` dot grid, seats the creator, stores the initial snapshot, and returns `gameId`, `matchId`, seat, and snapshot. |
| `list_games` | Returns `openGames` for public waiting rooms and `myGames` for waiting or active games where the current player is already seated. The legacy `games` field aliases `openGames`. |
| `join_game` | Seats the player in an existing waiting game, starts it at two seats, and returns the latest snapshot. |
| `rejoin_game` | Restores an existing seat and returns the latest durable game context with a replaceable current `matchId`. |
| `cancel_game` | Lets a seated player cancel a waiting room explicitly; canceled rooms stay stored but are hidden from v1 lobby lists. |
| `join_lobby` | Socket RPC that joins the authenticated socket session to custom lobby stream mode `8`, label `dots-lobby-v1`. |
| `leave_lobby` | Socket RPC that removes the authenticated socket session from the lobby stream before game entry or cleanup. |

Lobby stream events are invalidation signals sent over Nakama custom streams,
not authoritative list replacements:

| Reason | Published after |
| --- | --- |
| `game_created` | `create_game` persists the waiting game. |
| `game_started` | `join_game` transitions a waiting game to active. |
| `game_canceled` | `cancel_game` persists canceled status. |
| `game_completed` | Board-filled or forfeit completion persists the final outcome. |

Each event includes `type`, `reason`, `gameId`, `status`, and `occurredAt`.
Because `openGames` and `myGames` are player-specific, lobby-connected clients
coalesce stream events into silent `list_games` refreshes instead of treating
each event as a separate read. The client waits `500ms` plus `0-250ms` jitter
before each stream-triggered refresh, prevents parallel stream-triggered
refreshes, and queues one follow-up refresh if more events arrive while a
refresh is in flight. Browser `EventSource`/SSE is not used in v1; Nakama
streams are the simpler fit because Nakama realtime features are socket-based
and server-controlled streams already provide fanout.

Realtime opcodes are exported from `shared/src/realtime.ts`:

| Opcode | Message |
| --- | --- |
| `1` | `join_game` |
| `2` | `submit_move` |
| `3` | `forfeit_game` |
| `101` | `game_snapshot` |
| `102` | `move_rejected` |
| `103` | `player_presence` |
| `104` | `game_completed` |

## Persistence Model

Nakama Storage Engine stores the durable game model:

| Collection | Purpose |
| --- | --- |
| `dots_players` | Server-owned player metadata keyed by Nakama user id, with display name and last-seen metadata. |
| `dots_games` | One server-owned game document per durable game, containing lifecycle status, grid, seats, scores, current match id, latest snapshot, accepted move history, outcome, and timestamps. |

Accepted moves are written to the `dots_games` document before realtime
broadcasts. A completed move updates the same document with the final snapshot,
move history, `completionReason: "board_filled"`, and outcome before
`game_completed` is broadcast. An explicit `forfeit_game` message completes an
active game with `completionReason: "forfeit"` and the forfeiting player id
before broadcasting `game_completed`.

## Reconnect And Recovery

The client stores the Nakama session token, refresh token, player id, display
name, device id, and the last entered game context in `localStorage`. On
refresh, it restores or refreshes the session, lands in the lobby, and calls
`list_games`. Waiting or active games where the player has a durable seat appear
under **My games** with a `Rejoin` action. If a match id is stale after restart,
the next lobby/rejoin call creates a fresh authoritative match for the durable
game document.

While the player is in the lobby, the client keeps a dedicated lobby WebSocket
connected to the Nakama custom stream and uses stream events as dirty signals
for coalesced lobby-list refreshes. Entering a game closes that lobby socket,
cancels pending lobby refresh work, and opens the separate authoritative match
socket. Returning to the lobby refreshes lists immediately and rejoins the
lobby stream.

Disconnection handling is reconnect-first in v1. The server marks seats as
disconnected on match leave and connected again on join, but it does not apply
automatic timeouts. Clicking `Lobby`, refreshing, or closing the tab is treated
as a soft disconnect and never cancels or completes the durable game. Destructive
lifecycle changes are explicit: `Cancel room` is only available for seated
players in waiting rooms, and `Give up` is only available for seated players in
active games. Completed and canceled games are hidden from v1 lobby lists.

## Production Notes

For 10,000 concurrent players, I would keep Nakama authoritative match
ownership but run it as a cluster, put static Vite assets behind a CDN, and
keep WebSocket traffic origin-bound to Nakama. Persistence pressure would come
from per-move Storage Engine writes and lobby listing; a production version
would add metrics, connection limits, and likely Storage Search or separate read
paths for history or analytics. The current client-side coalescing reduces
`list_games` RPC amplification during bursts, but raw lobby stream fanout is
still one event per connected lobby socket; if that becomes the bottleneck, a
separate lobby coordinator or aggregate publisher would be the next scaling
step.

Spectator mode can reuse the persisted move history inside each `dots_games`
document for replay and join the live Nakama match for current snapshots. A
future replay UI would read the game document's ordered move list and
reconstruct state from the initial snapshot plus move log.

## What I Would Do Differently With More Time

- Add automated integration tests against a disposable Nakama stack.
- Add a small match-history or replay screen backed by `dots_games` move
  history and outcomes.
- Add reconnect timeout and forfeit policy decisions after reviewing product
  expectations.
- Add structured runtime logging and metrics around RPCs, move commits, and
  reconnects.

## Original Challenge Prompt

The rest of this README preserves the original challenge prompt for reviewer
context. The implementation notes above describe the current Storage
Engine-backed architecture.

## Overview

Design and build a real-time multiplayer **Dots and Boxes** game that two or more players can join and play simultaneously in a web browser.

The primary focus of this challenge is how you architect the system, not visual polish or animation quality. We want to understand how you think about real-time communication, data persistence, scalability, and the full lifecycle of a multiplayer experience.

---

## The Game: Dots and Boxes

A grid of dots is displayed. Players take turns drawing a horizontal or vertical line between two adjacent dots. When a player completes the fourth side of a 1x1 box, they claim that box (it displays their color/initial) and **must take another turn**. The game ends when all possible lines have been drawn. The player who claimed the most boxes wins.

### Core Rules

- **Grid size**: Configurable, default 5x5 dots (forming a 4x4 grid of potential boxes).
- **Turn order**: Players alternate turns. Completing a box grants a bonus turn.
- **Scoring**: Each claimed box = 1 point. Player with the most boxes at game end wins. A tie is possible.
- **End condition**: All lines drawn. No early forfeit required, but handling it gracefully is a plus.

---

## What We're Evaluating

This is a system design and engineering challenge. We care far more about the decisions you make and the reasoning behind them than about visual polish or game depth.

| Area | Weight | What We Look For |
|------|--------|------------------|
| **System Design & Architecture** | 30% | Clear separation of concerns, scalability thinking, well-reasoned component boundaries |
| **Real-Time & Networking** | 20% | Correct use of WebSockets or equivalent, state sync strategy, latency awareness |
| **Data Persistence & State Management** | 20% | Schema design, query efficiency, consistency between in-memory and persisted state, migration strategy |
| **Code Quality** | 15% | Readable, maintainable code with sensible abstractions and minimal over-engineering |
| **Documentation & Communication** | 10% | Clear README, architecture rationale, honest reflection on trade-offs |
| **Extras & Polish** | 5% | Docker setup, tests, observability, CDN strategy, CI |

---

## Technical Requirements

### Must Have

- A web-based client (HTML/JS — any framework or vanilla).
- A server component that owns authoritative game state.
- Real-time communication between client and server (WebSockets or framework equivalent).
- **A database** for persisting game state, match history, and player sessions. The server must survive a restart without losing active games. Choice of database is yours (PostgreSQL, SQLite, MongoDB, Redis + a relational store, etc.) — just be prepared to justify it.
- A README explaining your architecture, decisions, and how to run the project.

### Required Functionality

- **Lobby / Matchmaking** — Players can create or join a game session.
- **Real-Time Gameplay** — At least two players interact in the same shared game state with updates reflected in near real-time.
- **Persistence** — Active game state is persisted to the database. If the server restarts, in-progress games can be resumed.
- **Match History** — Completed games are stored with their outcome (winner, final score, number of moves, duration).
- **Game Resolution** — The game has a win/lose/draw condition and handles end-of-game gracefully.
- **Disconnection Handling** — If a player drops, the system handles it reasonably (timeout, forfeit, reconnect window — your call).

### Recommended

- **Nakama** as your game server. It's open-source, battle-tested, and supports server-side logic in JavaScript/TypeScript, Go, or Lua. It provides matchmaking, real-time multiplayer, storage, and authentication out of the box — letting you focus on design decisions rather than plumbing.
- If you prefer a different stack (e.g., Socket.IO, Colyseus, custom Node.js, Firebase Realtime DB), that's completely fine. Just be prepared to justify your choice.

### Nice to Have (not required, but we notice)

- Containerized setup (Docker Compose to spin up the full stack including the database).
- A simple CDN or asset-serving strategy (even if just described in the README).
- Basic observability: logging of game events, match lifecycle, or player actions.
- Automated tests for server-side game logic.
- Database migrations (versioned schema changes, not raw SQL scripts).
- CI pipeline or Makefile for build/run.
- Spectator mode or game replay from persisted match data.

---

## Architecture Write-Up

This is where you shine. Include this as part of the README or as a separate `ARCHITECTURE.md`. Address questions like:

1. **How does game state flow between client, server, and database?** When is state written to the database vs. held in memory? What consistency guarantees do you provide?
2. **What is your database schema?** Why did you choose this structure? How does it handle the relationship between players, matches, and moves?
3. **What happens when a player disconnects mid-game?** How does the reconnection flow work with persisted state?
4. **How would you serve this to 10,000 concurrent players?** Where are the bottlenecks? What changes in the persistence layer?
5. **Where would a CDN fit into the asset delivery pipeline?**
6. **If you had to add spectator mode, how would you query historical game state from the database and stream live updates?**

---

## Deliverables

- Source code in a Git repository (GitHub, GitLab, or a zip with `.git` history intact).
- **README.md** that includes:
  - High-level architecture diagram or description.
  - Database schema documentation (ERD or table descriptions).
  - Explanation of your technology choices and trade-offs.
  - Instructions to run the project locally (including database setup).
  - A section on "What I'd Do Differently With More Time."

---

## Time Expectation

We expect this to take approximately **3-4 hours** of focused work. Please don't spend more than that. An incomplete but well-architected solution with a strong README is far more valuable to us than a polished game with no explanation of the engineering behind it.

You are welcome to use AI-assisted tools during development. If you do, be prepared to explain every architectural decision, trace any code path on request, and extend the solution live during the interview.

---

## Submission

Send your repository link (or archive) to your Arkadium hiring contact. If you have questions about the scope or requirements, don't hesitate to ask — how you clarify ambiguity is also something we value.

Good luck — we're excited to see how you think.
