# Roadmap

**Current milestone:** Final manual verification
**Status:** Milestones 1-4 implemented; automated gates, SDK realtime smoke,
database move/snapshot smoke, restart recovery smoke, and client bootstrap
passed; full two-browser UX and completed-outcome smoke remain manual

---

## Milestone 1: Project foundation

**Goal:** Establish the app skeleton, local environment, and persistence layer
needed for feature work.

**Target:** The client, server, database, and test runner can start locally
from documented commands.

**Feature plan:** `.specs/features/project-foundation/spec.md` and
`.specs/features/project-foundation/tasks.md`.

### Features

**TypeScript workspace** - COMPLETE

- Set up a `pnpm` workspace monorepo using root domain folders: `client/`,
  `server/`, `shared/`, `db/`, and `infra/`.
- Set up a React + Vite client in `client/`.
- Set up Nakama TypeScript runtime scaffolding in `server/`.
- Add shared TypeScript types in `shared/` for game state, moves, players, and
  Nakama match messages.

**Local infrastructure** - COMPLETE

- Add Docker Compose for Nakama, PostgreSQL, and the client.
- Configure environment variables for local development.
- Document setup and run commands.

**Database schema and migrations** - COMPLETE

- Model players, games, game players, moves, and persisted game snapshots.
- Use explicit SQL migrations for PostgreSQL-backed durable game data.
- Keep the schema compatible with match history and future spectator support.

**Test foundation** - COMPLETE

- Configure the server-side test runner.
- Add a first rules-engine test to validate the test path.

---

## Milestone 2: Core game engine

**Goal:** Implement Dots and Boxes rules as deterministic server-side logic.

**Target:** Automated tests cover legal moves, scoring, turn order, bonus
turns, and game completion.

**Feature plan:** `.specs/features/core-game-engine/spec.md`.

### Features

**Rules engine** - COMPLETE

- Validate horizontal and vertical edges between adjacent dots.
- Reject duplicate, out-of-bounds, and out-of-turn moves.
- Detect completed boxes and assign them to the active player.
- Award a bonus turn when a player completes at least one box.
- Resolve the winner or draw when all possible lines are drawn.

**Rules tests** - COMPLETE

- Cover valid and invalid edge placement.
- Cover normal turn rotation and bonus turns.
- Cover final scoring and draw/winner resolution.

---

## Milestone 3: Lobby and real-time gameplay

**Goal:** Let two browser players create or join a game and play together in
near real time.

**Target:** Two browser windows can join the same game, submit moves, and see
the same state after every accepted move.

**Feature plan:** `.specs/features/persistent-multiplayer-gameplay/spec.md`.

### Features

**Lobby API** - IMPLEMENTED

- Authenticate browser players with Nakama sessions.
- Create a new game with a default 5x5 dot grid.
- List or discover joinable games through Nakama-backed lobby behavior.
- Join a game as a player and fetch the latest game snapshot.

**Nakama realtime flow** - IMPLEMENTED

- Join a Nakama authoritative match for a game.
- Submit move intents as match data messages.
- Broadcast updated game state after accepted moves.
- Broadcast player connection changes and final game results.

**Browser game UI** - IMPLEMENTED

- Render the lobby, player name entry, and join/create actions.
- Render the dot grid, drawn lines, claimed boxes, scores, current turn, and
  final result.
- Disable or reject moves when it is not the local player's turn.

---

## Milestone 4: Persistence and recovery

**Goal:** Preserve active and completed game state across process restarts.

**Target:** An in-progress game can resume after a server restart, and completed
games remain available as match history.

**Feature plan:** `.specs/features/persistent-multiplayer-gameplay/spec.md`.

**Planning note:** This milestone is implemented as part of the persisted-first
multiplayer slice. Accepted moves must be stored before realtime broadcast, and
completed match history is stored and documented without a v1 history UI.

### Features

**Atomic move persistence** - IMPLEMENTED

- Persist each accepted move.
- Persist the updated game snapshot in the same transaction.
- Record completed match outcome, final score, move count, and duration.

**Reconnect flow** - IMPLEMENTED

- Store the Nakama session and game context in the browser.
- Restore the player's seat after refresh or reconnect.
- Mark disconnected players without deleting active games.

---

## Milestone 5: Documentation and delivery

**Goal:** Make the solution understandable, runnable, and reviewable.

**Target:** The README explains how to run the app and why the architecture
works for the challenge.

**Feature plan:** `.specs/features/delivery-documentation/spec.md`.

### Features

**Architecture write-up** - COMPLETE

- Explain how game state flows between the client, Nakama, and PostgreSQL.
- Document the database schema and persistence trade-offs.
- Document the Nakama match message contract.
- Explain disconnect and reconnect behavior.

**Production considerations** - COMPLETE

- Describe how the system would scale to 10,000 concurrent players.
- Explain where a CDN fits for static client assets.
- Describe how spectator mode could use move history plus live room updates.
- Add a "What I'd Do Differently With More Time" section.

**Final verification** - PARTIAL

- `pnpm build`, `pnpm test`, `pnpm lint`, and Docker Compose config
  validation pass.
- Isolated Docker bootstrap, SDK-level realtime move submission, accepted move
  persistence, latest snapshot persistence, and active game recovery after
  Nakama restart pass.
- Full two-browser UX and completed outcome inspection remain manual checks
  before final submission.

---

## Future considerations

- Spectator mode for live games.
- Replay UI backed by the persisted move log.
- Reconnect timeout and forfeit policy.
- Nakama cluster deployment notes for scaling beyond a single local instance.
- Read replicas or event streaming for analytics and match history queries.
