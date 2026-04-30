# Arkadium Coding Challenge

## Current Implementation Direction

This repository implements the challenge with **Nakama** as the
authoritative game server instead of a custom Socket.IO server. Nakama will
handle player sessions, real-time match communication, authoritative match
logic, and PostgreSQL-backed durable persistence through explicit SQL
migrations. The browser client will use React + Vite and the Nakama JavaScript
client SDK. The implementation is a `pnpm` workspace monorepo using
root domain folders for `client/`, `server/`, `shared/`, `db/`, and `infra/`.

The project technical design is tracked in
`.specs/project/TECHNICAL_DESIGN.md`.

## Implementation Status

Milestone 1 foundation is implemented:

- `client/`: React + Vite + TypeScript shell on port `5173`.
- `server/`: TypeScript Nakama runtime package with a placeholder module
  initializer.
- `shared/`: shared game, player, move, snapshot, and realtime message
  contracts.
- `db/`: PostgreSQL migration for players, games, seats, moves, snapshots, and
  match outcomes.
- `infra/`: Docker Compose stack for PostgreSQL, Nakama, and client dev.

Gameplay rules, lobby behavior, realtime match handling, persistence writes,
and reconnect recovery are intentionally still planned for later milestones.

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
