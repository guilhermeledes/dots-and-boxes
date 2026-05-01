# Arkadium Coding Challenge

## Current Implementation

This repository implements the challenge with **Nakama** as the
authoritative game server instead of a custom Socket.IO server. Nakama handles
player sessions, lobby RPCs, authoritative match communication, and
PostgreSQL-backed durable persistence through explicit SQL migrations. The
browser client uses React + Vite and the Nakama JavaScript client SDK. The
implementation is a `pnpm` workspace monorepo using root domain folders for
`client/`, `server/`, `shared/`, `db/`, and `infra/`.

The project technical design is tracked in
`.specs/project/TECHNICAL_DESIGN.md`.

## Implementation Status

Implemented:

- `client/`: React + Vite + TypeScript browser app on port `5173`, with
  display-name login, lobby controls, local session/game recovery context, and
  a playable board UI backed by server snapshots.
- `server/`: TypeScript Nakama runtime with lobby RPCs, authoritative match
  lifecycle, presence updates, move validation, persisted snapshots, move
  history, and completed match outcomes.
- `shared/`: shared game, player, move, snapshot, lobby, realtime message, and
  deterministic rules-engine contracts.
- `db/`: PostgreSQL migration for players, games, seats, moves, snapshots, and
  match outcomes.
- `infra/`: Docker Compose stack for PostgreSQL, Nakama, and client dev.

Verified in this workspace:

- `pnpm build`
- `pnpm test`
- `pnpm lint`
- `docker compose -f infra/docker-compose.yml config`
- `pnpm --filter shared test` with 17 rules-engine tests
- Isolated Docker bootstrap on alternate ports: PostgreSQL migration,
  Nakama health, and Vite client HTTP response.
- SDK smoke flow: authenticate two players, create/list/join/rejoin one game,
  join one realtime match, submit one accepted move, and verify persisted
  `moves` and `game_snapshots` rows.
- Nakama restart recovery smoke: recreate the Nakama container and rejoin the
  same active game from the latest persisted snapshot.

Manual checks still recommended before submission:

- Exercise the full flow through two actual browser windows, not only the SDK
  smoke script.
- Play a game to completion and inspect `match_outcomes`.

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
pnpm --filter server build
docker compose --env-file infra/.env.example -f infra/docker-compose.yml up
```

Local service ports:

| Service | Port | Purpose |
| --- | --- | --- |
| Vite client | `5173` | Browser app |
| PostgreSQL | `5432` | Nakama and challenge persistence database |
| Nakama HTTP/WebSocket | `7350` | Client API and realtime transport |
| Nakama console | `7351` | Local Nakama admin console |

The default local database settings are in `infra/.env.example`. The initial
challenge schema is applied from `db/migrations/` when PostgreSQL initializes a
fresh data volume.

If one of the default host ports is already in use, override `CLIENT_PORT`,
`POSTGRES_PORT`, `NAKAMA_HTTP_PORT`, or `NAKAMA_CONSOLE_PORT` in a local env
file and pass it with `--env-file`.

## Monorepo Layout

```text
client/  React + Vite browser client
server/  Nakama TypeScript runtime module
shared/  TypeScript contracts shared by client and server
db/      PostgreSQL migrations and schema notes
infra/   Docker Compose and local environment examples
```

## Architecture

The browser authenticates with Nakama using a challenge-friendly device
session, then calls lobby RPCs to create, list, join, or rejoin durable games.
RPC responses always distinguish the stable PostgreSQL `gameId` from the
current Nakama `matchId`, because a match can be recreated after a runtime
restart while the durable game remains the same.

During play, the client renders the latest `GameSnapshot` and sends
`submit_move` intents with the edge and known snapshot version. The client does
not decide whether a move is legal. The Nakama match runtime validates the move,
updates authoritative state, persists accepted changes, and only then
broadcasts the updated snapshot.

```text
React client
  -> Nakama auth and lobby RPCs
  -> Nakama authoritative match messages
  -> runtime validation and persistence
  -> PostgreSQL players/games/seats/moves/snapshots/outcomes
  -> broadcast snapshot/rejection/presence/completion messages
```

The shared package contains the tested pure rules engine used for deterministic
rules coverage. The Nakama runtime currently mirrors that rules logic in
`server/src/runtime-rules.ts` because the local Nakama TypeScript build emits a
single global ES5 runtime file with `module: "None"`. That trade-off keeps the
Docker-loaded runtime compatible with Nakama while preserving the tested shared
rules API for review and future bundling work.

## Runtime Contracts

Lobby RPC ids:

| RPC | Purpose |
| --- | --- |
| `create_game` | Upserts the authenticated player, creates a durable waiting game, seats the creator, stores the initial snapshot, and returns `gameId`, `matchId`, seat, and snapshot. |
| `list_games` | Returns joinable waiting games with summaries and current match ids. |
| `join_game` | Seats the player in an existing waiting game, starts it at two seats, and returns the latest snapshot. |
| `rejoin_game` | Restores an existing seat and returns the latest durable game context with a replaceable current `matchId`. |

Realtime opcodes are exported from `shared/src/realtime.ts`:

| Opcode | Message |
| --- | --- |
| `1` | `join_game` |
| `2` | `submit_move` |
| `101` | `game_snapshot` |
| `102` | `move_rejected` |
| `103` | `player_presence` |
| `104` | `game_completed` |

## Persistence Model

PostgreSQL stores the durable game model:

| Table | Purpose |
| --- | --- |
| `players` | Durable player row keyed by Nakama user id, with display name and last-seen metadata. |
| `games` | Match lifecycle, grid dimensions, current turn, replaceable current match id, winner/draw state, move count, and timestamps. |
| `game_players` | Ordered seats, per-player score, connection flag, join time, and last-seen time. |
| `moves` | Append-only accepted move history with sequence, player, edge, and completed box count. |
| `game_snapshots` | Latest full JSON snapshot per game for restart recovery. |
| `match_outcomes` | Completed result with winner or draw, final scores, move count, duration, and completion time. |

Accepted moves are written before realtime broadcasts. A completed move updates
`games`, writes the latest snapshot, and inserts a `match_outcomes` row in the
same logical persistence path.

## Reconnect And Recovery

The client stores the Nakama session token, refresh token, durable `gameId`,
current `matchId`, player id, display name, and device id in `localStorage`.
On refresh, it restores or refreshes the session, calls `rejoin_game`, joins the
current match, and renders the latest persisted snapshot. On Nakama startup,
non-completed games clear stale match ids so the next rejoin creates a fresh
authoritative match from the durable snapshot.

Disconnection handling is reconnect-first in v1. The server marks seats as
disconnected on match leave and connected again on join, but it does not apply
timeouts or forfeits.

## Production Notes

For 10,000 concurrent players, I would keep Nakama authoritative match
ownership but run it as a cluster, put static Vite assets behind a CDN, and
keep WebSocket traffic origin-bound to Nakama. PostgreSQL pressure would come
from per-move writes and lobby queries; the current indexes cover status,
player/game lookup, move sequence, and outcome history, while a production
version would add metrics, connection limits, and likely separate read paths
for history or analytics.

Spectator mode can reuse persisted move history for replay and join the live
Nakama match for current snapshots. A future replay UI would query `moves` by
`game_id, sequence` and reconstruct state from the initial snapshot plus move
log.

## What I Would Do Differently With More Time

- Bundle the Nakama runtime so it can import the shared rules engine directly
  instead of mirroring runtime-compatible rules code.
- Add automated integration tests against a disposable PostgreSQL/Nakama stack.
- Add a small match-history or replay screen backed by `moves` and
  `match_outcomes`.
- Add reconnect timeout and forfeit policy decisions after reviewing product
  expectations.
- Add structured runtime logging and metrics around RPCs, move commits, and
  reconnects.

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
