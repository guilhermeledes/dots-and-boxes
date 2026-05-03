# Arkadium Dots and Boxes

**Vision:** Build a reliable real-time multiplayer Dots and Boxes
experience that demonstrates strong system design, authoritative game
state, persistence, and clear engineering trade-offs.

**For:** Arkadium reviewers evaluating multiplayer architecture, backend
correctness, state persistence, and communication quality.

**Solves:** Shows how a multiplayer browser game can coordinate shared state
across clients while preserving correctness through a server-owned game model
and durable storage.

## Goals

- Support at least two players joining the same game and seeing moves update
  in near real time.
- Keep all gameplay authoritative on the server, including turns, line
  validation, scoring, bonus turns, and game resolution.
- Persist active games so an in-progress match can resume after server
  restart.
- Store completed match history with outcome, scores, move count, and
  duration.
- Include a strong README covering architecture, Storage Engine persistence,
  scaling, CDN strategy, reconnect behavior, and future improvements.

## Tech stack

**Core:**

- Client framework: React + Vite
- Game server: Nakama with authoritative server-side match logic
- Language: TypeScript
- Monorepo: pnpm workspaces with root domain folders
- Persistence: Nakama Storage Engine collections backed by Nakama's PostgreSQL
  database
- Local environment: Docker Compose

**Key dependencies:**

- Nakama server runtime modules for authoritative match rules, lobby flow,
  lobby stream fanout, and game lifecycle handling.
- Nakama JavaScript client SDK for browser authentication, lobby stream
  invalidation, match joins, and real-time match data.
- Nakama Storage Engine collections for player metadata, active game state,
  move history, snapshots, current match ids, and completed match outcomes.
- Vitest for automated server-side game logic tests.
- React state and effects for the lobby, game board, and reconnect flow.

## Scope

**v1 includes:**

- Lobby flow for creating, listing, joining, and receiving realtime
  invalidation updates for game sessions.
- Real-time two-player gameplay in a shared browser game room.
- Server-side rules for legal line placement, scoring, bonus turns, and game
  completion.
- Persistent active game state, move history, player sessions, and completed
  match outcomes.
- Reconnect support using Nakama sessions and stored match context.
- Docker-based local setup for the client, Nakama, and Nakama's PostgreSQL
  backing database.
- README documentation for architecture, persistence model, event flow, scaling, CDN
  placement, spectator-mode extension, and future improvements.

**Explicitly out of scope:**

- Production-grade authentication, accounts, and user profiles.
- Advanced matchmaking queues or skill-based matching.
- Highly polished animation, custom art, or advanced visual effects.
- Native mobile clients.
- Full spectator mode and replay UI in v1.
- Distributed horizontal scaling implementation; v1 documents the required
  production changes.

## Constraints

- Timeline: The challenge expects approximately 3-4 hours of focused work, so
  architecture clarity and correctness take priority over visual polish.
- Technical: The server must own authoritative game state and persist enough
  data to resume active games after restart.
- Product: The game must support at least two simultaneous browser players and
  handle end-of-game resolution gracefully.
- Delivery: The repository must include clear local run instructions and a
  written explanation of key design decisions and trade-offs.
