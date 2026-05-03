# Rejoinable Game Lifecycle Specification

## Problem Statement

Refreshing the page, closing the tab, or navigating back to the lobby must not
destroy a durable game seat. The previous lifecycle blurred disconnects with
explicit game-ending actions, making waiting rooms and active games too easy to
lose. This feature separates soft realtime disconnect/navigation from explicit
destructive actions.

## Goals

- [x] List public joinable waiting games separately from games where the current
      player already has a durable seat.
- [x] Let seated players rejoin waiting or active games from the lobby,
      including after refresh.
- [x] Keep the `Lobby` button as soft navigation that disconnects realtime only.
- [x] Add explicit `Cancel room` for waiting rooms.
- [x] Add explicit `Give up` for active games, completing the game by forfeit.
- [x] Persist canceled status and forfeit outcomes through Nakama Storage
      Engine.
- [x] Hide completed and canceled games from v1 lobby lists.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Automatic timeout forfeits | This feature only adds explicit player actions. |
| Completed match history UI | v1 still persists outcomes but does not list history. |
| Spectator access to active games | Rejoin remains restricted to seated players. |
| Production account recovery | Challenge device sessions remain the identity model. |

---

## Requirements

### RLG-01: Open Games

WHEN the lobby lists games THEN `openGames` SHALL include waiting games with
available seats where the current player is not already seated.

### RLG-02: My Games

WHEN the lobby lists games THEN `myGames` SHALL include waiting or active games
where the current player has a durable seat, including disconnected seats.

### RLG-03: Active Rejoin

WHEN a seated disconnected player has an active game THEN the lobby SHALL show
that game in `myGames` and allow rejoin even though the game is not publicly
joinable.

### RLG-04: Refresh Restore

WHEN the page reloads THEN the client SHALL restore the player session, land in
the lobby, refresh game lists, and surface rejoinable games instead of
auto-entering or canceling a match.

### RLG-05: Soft Lobby Navigation

WHEN a player clicks `Lobby` inside a game THEN the client SHALL disconnect
realtime, clear the in-memory board view, return to the lobby, and refresh
lists without canceling or completing the durable game.

### RLG-06: Cancel Room

WHEN a seated player in a waiting room chooses `Cancel room` THEN the server
SHALL mark the durable game and snapshot `canceled`, update `updatedAt`, and
exclude it from lobby lists.

### RLG-07: Give Up

WHEN a seated player in an active game chooses `Give up` THEN the server SHALL
complete the game by forfeit and set the opponent as winner.

### RLG-08: Forfeit Outcome

WHEN a game completes by forfeit THEN the server SHALL persist an outcome with
`completionReason: "forfeit"` and `forfeitedPlayerId`, then broadcast
`game_completed` to connected participants.

### RLG-09: Hidden Terminal Games

WHEN games are completed or canceled THEN v1 lobby lists SHALL exclude them from
both `openGames` and `myGames`.

### RLG-10: Creator Recovery

WHEN a player creates a waiting room and leaves via lobby navigation THEN the
room SHALL remain durable and appear under `myGames` for the creator.

## Acceptance Criteria

1. Player A creates a room, clicks `Lobby`, and sees it under `My games` with
   `Rejoin`.
2. Player B sees Player A's waiting room under `Open games` and can join.
3. After Player B joins, the game disappears from public open games and appears
   under `My games` for both seated players.
4. Refreshing either browser lands in the lobby and shows the active game as
   rejoinable.
5. Canceling a waiting room removes it from both open and my game lists.
6. Giving up from an active game completes it, broadcasts completion, stores a
   forfeit outcome, and removes it from lobby lists.
7. A third player cannot join active, canceled, or completed games.

## Contract Changes

- `GameStatus` includes `canceled`.
- `GameResult` includes `completionReason: "board_filled" | "forfeit"` and
  optional `forfeitedPlayerId`.
- `list_games` returns `openGames`, `myGames`, and compatibility alias `games`
  for `openGames`.
- `cancel_game` RPC accepts `{ gameId, playerId }`.
- `forfeit_game` realtime message completes active games by explicit forfeit.
