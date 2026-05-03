# Roadmap

**Current milestone:** Server DDD/OOP refactor complete
**Status:** Milestones 1-9 implemented; milestones 1-8 previously verified
with automated gates, SDK realtime smoke, Storage Engine move/snapshot smoke,
restart recovery smoke, client bootstrap, two-browser completion flow, and
completed-outcome persistence

---

## Milestone 1: Project foundation

**Goal:** Establish the app skeleton, local environment, and persistence layer
needed for feature work.

**Target:** The client, server, persistence backing service, and test runner can start locally
from documented commands.

**Feature plan:** `.specs/features/project-foundation/spec.md` and
`.specs/features/project-foundation/tasks.md`.

### Features

**TypeScript workspace** - COMPLETE

- Set up a `pnpm` workspace monorepo using root domain folders: `client/`,
  `server/`, `shared/`, and `infra/`.
- Set up a React + Vite client in `client/`.
- Set up Nakama TypeScript runtime scaffolding in `server/`.
- Add shared TypeScript types in `shared/` for game state, moves, players, and
  Nakama match messages.

**Local infrastructure** - COMPLETE

- Add Docker Compose for Nakama, PostgreSQL, and the client.
- Configure environment variables for local development.
- Document setup and run commands.

**Persistence foundation** - COMPLETE

- Model players, games, seats, moves, persisted snapshots, and outcomes.
- Use Nakama Storage Engine collections for challenge game state.
- Keep the document model compatible with match history and future spectator
  support.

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
- Let game creators choose a `2..8` dot grid size, defaulting to `5 x 5`.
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

- Persist each accepted move inside the `dots_games` Storage Engine object.
- Persist the updated game snapshot before broadcasting accepted state.
- Record completed match outcome, final score, move count, and duration in the
  same game document.

**Reconnect flow** - IMPLEMENTED

- Store the Nakama session and game context in the browser.
- Restore the player's seat after refresh or reconnect.
- Mark disconnected players without deleting active games.

---

## Milestone 5: Server runtime and storage modernization

**Goal:** Modernize the Nakama backend source and move app persistence onto
Nakama Storage Engine.

**Target:** The server runtime is module-based TypeScript bundled to one
Nakama-compatible ES5 file, with no app-level SQL runtime path.

**Feature plan:**
`.specs/features/server-runtime-storage-modernization/spec.md`.

### Features

**Modern runtime build** - COMPLETE

- Build the runtime with Rollup from module-based TypeScript.
- Emit one `server/dist/index.js` file that exposes global `InitModule`.
- Keep source code on `const`/`let` and imports/exports while preserving Nakama
  JavaScript runtime compatibility.

**Storage Engine persistence** - COMPLETE

- Store player metadata in `dots_players`.
- Store active games, seats, snapshots, moves, current match ids, and outcomes
  in `dots_games`.
- Recreate replaceable Nakama match ids after restart while retaining durable
  `gameId` recovery.

---

## Milestone 6: Documentation and delivery

**Goal:** Make the solution understandable, runnable, and reviewable.

**Target:** The README explains how to run the app and why the architecture
works for the challenge.

**Feature plan:** `.specs/features/delivery-documentation/spec.md`.

### Features

**Architecture write-up** - COMPLETE

- Explain how game state flows between the client, Nakama, and Storage Engine.
- Document the Storage Engine persistence model and trade-offs.
- Document the Nakama match message contract.
- Explain disconnect and reconnect behavior.

**Production considerations** - COMPLETE

- Describe how the system would scale to 10,000 concurrent players.
- Explain where a CDN fits for static client assets.
- Describe how spectator mode could use move history plus live room updates.
- Add a "What I'd Do Differently With More Time" section.

**Final verification** - COMPLETE

- `pnpm build`, `pnpm test`, `pnpm lint`, and Docker Compose config
  validation pass.
- Docker bootstrap, SDK-level realtime move submission, accepted move
  persistence, latest snapshot persistence, direct `dots_games` object
  inspection, and active game recovery after Nakama restart pass.
- Two-browser Playwright completion flow and completed outcome inspection pass.

---

## Milestone 7: Rejoinable game lifecycle

**Goal:** Separate soft disconnect/navigation from explicit destructive game
lifecycle actions.

**Target:** Refreshing or clicking `Lobby` returns a player to lobby with
rejoinable games visible, while cancel and forfeit are explicit actions.

**Feature plan:**
`.specs/features/rejoinable-game-lifecycle/spec.md` and
`.specs/features/rejoinable-game-lifecycle/tasks.md`.

### Features

**Split lobby lists** - COMPLETE

- `openGames` shows waiting games with available seats where the player is not
  already seated.
- `myGames` shows waiting or active games where the player has a durable seat.
- Completed and canceled games are hidden from v1 lobby lists.

**Explicit lifecycle actions** - COMPLETE

- `Lobby` is soft navigation that disconnects realtime and refreshes lobby
  lists without mutating durable game state.
- `Cancel room` marks waiting rooms `canceled`.
- `Give up` completes active games by forfeit, persists the outcome, and
  broadcasts completion.

---

## Milestone 8: Realtime lobby stream

**Goal:** Let lobby-connected players see joinable game availability change
without manually pressing Refresh.

**Target:** A player sitting in the lobby receives server-sent invalidation
events over a Nakama custom stream and refreshes `list_games` automatically.

**Feature plan:**
`.specs/features/realtime-lobby-stream/spec.md` and
`.specs/features/realtime-lobby-stream/tasks.md`.

### Features

**Lobby stream transport** - IMPLEMENTED

- Add `join_lobby` and `leave_lobby` socket RPCs.
- Join authenticated socket sessions to custom stream mode `8`, label
  `dots-lobby-v1`.
- Use Nakama streams over the existing WebSocket transport instead of browser
  SSE/EventSource for v1.

**Lobby invalidation events** - IMPLEMENTED

- Publish `game_created`, `game_started`, `game_canceled`, and
  `game_completed` only after durable state changes persist.
- Treat events as invalidation signals and keep `list_games` as the
  authoritative player-specific lobby read path.
- Coalesce stream-triggered `list_games` refreshes client-side with a `500ms`
  window plus `0-250ms` jitter to avoid one refresh RPC per stream event during
  bursts.

**Client stream lifecycle** - IMPLEMENTED

- Maintain a dedicated lobby socket separate from the match socket.
- Connect the lobby stream after login or session restore.
- Disconnect lobby updates when entering game view.
- Refresh and reconnect when returning to the lobby.

---

## Milestone 9: Server DDD/OOP refactor

**Goal:** Make server lifecycles easier to explain and maintain without
changing client-visible behavior.

**Target:** Lobby RPCs and match handlers delegate lifecycle work to
application services, Storage Engine access is behind repositories, and the
Nakama runtime bundles the shared rules engine directly.

**Feature plan:**
`.specs/features/server-ddd-refactor/spec.md` and
`.specs/features/server-ddd-refactor/tasks.md`.

### Features

**Layered runtime source** - COMPLETE

- Add domain, application, and infrastructure layers around the existing
  Nakama adapters.
- Keep `server/src/index.ts` as the only root runtime source file, with runtime
  support under `server/src/runtime/` and Nakama RPC/match adapters under
  `server/src/adapters/nakama/`.
- Centralize service, repository, infrastructure adapter, and Nakama adapter
  construction in an explicit `NakamaAdapterFactory`.
- Move game lifecycle transitions into the `Game` aggregate.
- Keep RPC ids, realtime opcodes, Storage Engine document shapes, and client
  behavior stable.

**Shared rules consolidation** - COMPLETE

- Bundle the tested shared rules engine into `server/dist/index.js`.
- Reduce `server/src/runtime/rules.ts` to a compatibility adapter.

**Server lifecycle tests** - COMPLETE

- Add server Vitest coverage for aggregate, lobby service, and match gameplay
  service behavior.
- Add adapter coverage for Nakama runtime registration, lobby RPC
  serialization, and match message opcode/payload serialization.

---

## Future considerations

- Spectator mode for live games.
- Replay UI backed by the persisted move log.
- Automatic reconnect timeout policy.
- Nakama cluster deployment notes for scaling beyond a single local instance.
- Storage Search, read projections, or event streaming for analytics and match
  history queries.
