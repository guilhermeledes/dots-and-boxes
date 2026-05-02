# Persistent Multiplayer Gameplay Specification

## Problem Statement

Players need to create or join a durable game, play together in two browser
windows, and recover state after refresh or server restart. The foundation has
Nakama, Nakama Storage Engine, shared contracts, and a client shell, but it does not yet
connect lobby behavior, authoritative realtime gameplay, persistence, or
reconnect recovery.

This feature delivers the playable persistent multiplayer slice. Accepted moves
must be persisted before broadcast, and completed match history must be stored
for documentation and review without adding a v1 history UI.

## Goals

- [x] Let browser players authenticate through Nakama challenge sessions and
      map to durable player records.
- [x] Let players create, list, and join two-player games backed by Nakama Storage Engine.
- [x] Run authoritative Nakama matches that use runtime-compatible rules logic.
- [x] Persist accepted moves and snapshots before broadcasting state.
- [x] Store completed match outcomes with winner or draw details.
- [x] Render a functional lobby and board in the browser.
- [x] Restore a player's seat and latest snapshot after refresh, reconnect, or
      Nakama restart.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Production accounts and password authentication | Challenge sessions are enough for v1. |
| Skill-based matchmaking or queue ranking | v1 only needs create/list/join lobby behavior. |
| Match history UI | v1 stores and documents completed outcomes without browser history. |
| Spectator mode and replay UI | Future extension backed by move history. |
| Timeout or forfeit behavior | v1 uses reconnect-first behavior without automatic penalties. |
| Polished animation or custom artwork | Correct multiplayer behavior is higher priority. |

---

## User Stories

### P1: Challenge Player Session - MVP

**User Story**: As a browser player, I want to enter a display name and receive
a Nakama-backed session so that I can join durable games without production
account setup.

**Why P1**: The runtime needs stable player identity to validate seats, moves,
and reconnects.

**Acceptance Criteria**:

1. WHEN a player enters a valid display name THEN the client SHALL authenticate
   with Nakama using a challenge-appropriate session flow.
2. WHEN a Nakama user authenticates THEN the server SHALL map the Nakama user id
   to a durable `dots_players` object.
3. WHEN an existing Nakama user returns THEN the system SHALL reuse the durable
   player record and update last-seen metadata.
4. WHEN the display name is blank THEN the client SHALL prevent session start
   and show a simple validation message.

**Independent Test**: A browser can enter a display name, authenticate, reload,
and keep the same player identity from stored session context.

---

### P1: Durable Lobby Flow - MVP

**User Story**: As a player, I want to create, list, and join games so that two
players can meet in the same match.

**Why P1**: Lobby and matchmaking are required functionality for the challenge.

**Acceptance Criteria**:

1. WHEN a player creates a game THEN the server SHALL create a durable `dots_games`
   object, seat the creator, create the initial snapshot, and
   return durable `gameId` plus current Nakama `matchId`.
2. WHEN a player lists games THEN the server SHALL return joinable waiting
   games with enough summary data for the lobby.
3. WHEN a second player joins a waiting game THEN the server SHALL assign the
   next open seat, mark the game active when two seats are filled, and return
   the latest snapshot.
4. WHEN a third player attempts to join a full v1 game THEN the server SHALL
   reject the join without changing game state.
5. WHEN the same player rejoins an existing game THEN the server SHALL restore
   their existing seat instead of creating a duplicate seat.

**Independent Test**: Two browsers can create/list/join a game and both receive
the same durable `gameId` and active snapshot.

---

### P1: Authoritative Realtime Moves - MVP

**User Story**: As a player, I want submitted moves to update both browsers in
near real time so that gameplay feels shared and synchronized.

**Why P1**: Real-time shared gameplay is a core challenge requirement.

**Acceptance Criteria**:

1. WHEN a player joins a game THEN the client SHALL join the authoritative
   Nakama match for that durable game.
2. WHEN a player clicks a candidate edge THEN the client SHALL send a
   `submit_move` intent with game id, player id, edge, and known snapshot
   version.
3. WHEN the server receives a move intent THEN it SHALL validate the move using
   the shared rules engine.
4. WHEN the move is rejected THEN the server SHALL send `move_rejected` to the
   submitting player and SHALL NOT mutate persisted state.
5. WHEN the move is accepted THEN the server SHALL broadcast the updated
   `game_snapshot` to joined players.
6. WHEN a move completes the game THEN the server SHALL broadcast
   `game_completed` with final snapshot and result.

**Independent Test**: Two browsers can play legal moves and both see the same
snapshot after each accepted move.

---

### P1: Persisted Move Commit - MVP

**User Story**: As a reviewer, I want accepted moves to be durable before
clients receive them so that restart recovery is credible.

**Why P1**: Persistence and restart recovery are hard requirements.

**Acceptance Criteria**:

1. WHEN a move is accepted THEN the server SHALL persist the move row and the
   updated latest snapshot in one logical Storage Engine write before
   broadcasting.
2. WHEN a persistence write fails THEN the server SHALL NOT broadcast the move
   as accepted.
3. WHEN a move completes the game THEN the same transition SHALL update
   the `dots_games` document, latest snapshot, and outcome.
4. WHEN move history is queried by game and sequence THEN accepted moves SHALL
   appear in deterministic order.
5. WHEN completed outcomes are queried THEN final scores, winner or draw, move
   count, duration, and completion timestamp SHALL be available.

**Independent Test**: After an accepted move, Storage Engine contains the move and
snapshot before clients rely on the broadcast state.

---

### P1: Browser Board Experience - MVP

**User Story**: As a player, I want a usable browser board so that I can play a
complete Dots and Boxes match without inspecting raw messages.

**Why P1**: A web-based client and playable game are required deliverables.

**Acceptance Criteria**:

1. WHEN a player is in the lobby THEN the client SHALL render display-name,
   create-game, refresh-list, and join-game controls.
2. WHEN a player joins a game THEN the client SHALL render the dot grid, drawn
   lines, claimed boxes, scores, current turn, and connection state.
3. WHEN it is not the local player's turn THEN the client SHALL disable obvious
   move submission while still relying on server rejection for correctness.
4. WHEN a move is rejected THEN the client SHALL show concise rejection
   feedback without changing the board optimistically.
5. WHEN the game completes THEN the client SHALL show winner or draw state and
   final scores.

**Independent Test**: A reviewer can play a full match in the browser without
using the Nakama console or database directly.

---

### P1: Reconnect and Restart Recovery - MVP

**User Story**: As a player, I want to refresh or reconnect and keep my seat so
that an in-progress game can continue after interruption.

**Why P1**: Restart recovery and disconnection handling are explicit challenge
requirements.

**Acceptance Criteria**:

1. WHEN a player joins a game THEN the client SHALL store Nakama session
   context, durable `gameId`, current `matchId`, and player identity in browser
   storage.
2. WHEN the browser refreshes THEN the client SHALL restore the session,
   request the durable game context, rejoin the current match, and render the
   latest persisted snapshot.
3. WHEN a player disconnects THEN the server SHALL mark their seat disconnected
   without deleting the active game.
4. WHEN the player reconnects THEN the server SHALL mark their seat connected
   and broadcast player presence.
5. WHEN Nakama restarts during an active game THEN the runtime SHALL recover
   the game from Storage Engine snapshot state and let seated players rejoin.
6. WHEN a player is disconnected for a long period THEN v1 SHALL keep the game
   waiting rather than applying timeout or forfeit behavior.

**Independent Test**: A browser refresh and a Nakama restart both restore the
same active game with the latest persisted snapshot.

---

## Edge Cases

- WHEN two players try to join the same final open seat concurrently THEN only
  one SHALL receive the seat and the other SHALL receive a join rejection.
- WHEN a client sends a stale snapshot version THEN the server SHALL reject the
  move with `stale_snapshot` or return the latest snapshot without applying the
  stale move.
- WHEN a client sends malformed realtime payload JSON THEN the server SHALL
  reject with `invalid_message` and keep the match running.
- WHEN a player clicks an already drawn line THEN the server SHALL reject the
  move and the client SHALL keep the current board.
- WHEN the server cannot find a durable snapshot for a requested game THEN the
  join/reconnect flow SHALL fail clearly instead of creating divergent state.
- WHEN a game is completed THEN it SHALL no longer appear as joinable in the
  lobby list.
- WHEN a completed game is rejoined by a seated player THEN the server SHALL
  return the final snapshot instead of allowing new moves.

---

## Requirement Traceability

| Requirement ID | Story | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| PMG-01 | Challenge Player Session | Authenticate browser players through Nakama sessions and map them to `dots_players`. | Tasks | Implemented |
| PMG-02 | Durable Lobby Flow | Create, list, and join two-player games using durable Storage Engine `gameId`. | Tasks | Implemented |
| PMG-03 | Durable Lobby Flow | Start or rejoin an authoritative Nakama match for a durable game. | Tasks | Implemented |
| PMG-04 | Authoritative Realtime Moves | Submit move intents as realtime messages; clients never decide authoritative state. | Tasks | Implemented |
| PMG-05 | Persisted Move Commit | Persist each accepted move and updated snapshot in one version-checked Storage Engine write before broadcast. | Tasks | Implemented |
| PMG-06 | Persisted Move Commit | Store completed match outcomes with winner or draw, final scores, move count, and duration. | Tasks | Implemented |
| PMG-07 | Authoritative Realtime Moves | Broadcast snapshots, move rejections, player presence, and completion messages. | Tasks | Implemented |
| PMG-08 | Browser Board Experience | Render lobby, board, lines, boxes, scores, turn state, rejection feedback, and final result. | Tasks | Implemented |
| PMG-09 | Reconnect and Restart Recovery | Store browser session/game context and restore the player seat after refresh or reconnect. | Tasks | Implemented |
| PMG-10 | Reconnect and Restart Recovery | Mark disconnected players without timeout or forfeit behavior in v1. | Tasks | Implemented |

**Coverage:** 10 total, 10 mapped to tasks, 0 unmapped.

---

## Public Interfaces

- Rules API: `createInitialSnapshot`, `applyMove`, canonical edge helpers, and
  accepted/rejected result types from the core game engine feature.
- Lobby DTOs: create/list/join game requests and responses, including durable
  `gameId`, current Nakama `matchId`, player id, and latest snapshot where
  applicable.
- Realtime transport: stable Nakama opcode constants paired with existing typed
  JSON message envelopes.
- Snapshot/result types: refine only as needed to support implementation while
  avoiding hard-coded two-player assumptions in shared contracts.

---

## Success Criteria

- [x] Two browser windows can create or join the same game, play legal moves,
      see synchronized snapshots, and finish a match.
- [x] A refreshed browser restores the same seat and latest snapshot.
- [x] After Nakama restart, an in-progress game resumes from the persisted
      snapshot.
- [x] Completed match outcomes are stored in Storage Engine and documented, without
      adding a v1 match history UI.
- [x] `pnpm build`, `pnpm test`, `pnpm lint`, and
      `docker compose -f infra/docker-compose.yml config` pass.
