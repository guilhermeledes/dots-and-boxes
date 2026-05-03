# Realtime Lobby Stream Specification

## Problem Statement

Players in the lobby should see game availability change without pressing
Refresh. The existing lobby RPCs are still the source of truth, but the browser
needs a server-sent invalidation signal when another player creates, starts,
cancels, or completes a game.

## Goals

- [x] Use Nakama custom streams over the existing WebSocket transport for lobby
      updates.
- [x] Keep lobby events as invalidation signals, not authoritative list
      replacements.
- [x] Coalesce lobby-event-triggered `list_games` refreshes so `openGames` and
      `myGames` remain player-specific without one RPC per stream event.
- [x] Connect the lobby stream after login or session restore.
- [x] Disconnect the lobby stream when entering a game view.
- [x] Reconnect the lobby stream when returning to the lobby.
- [x] Publish events only after durable Storage Engine state changes succeed.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Browser `EventSource` or true SSE | Nakama runtime streams are socket-based; SSE would require another HTTP streaming service. |
| Authoritative lobby state in stream payloads | Per-player lists are computed by `list_games`. |
| Lobby updates for seated players inside game view | v1 excludes game-view players from lobby updates. |
| Persistence schema changes | Existing `dots_games` and `dots_players` records remain authoritative. |

---

## Requirements

### RLS-01: Join Lobby Stream

WHEN an authenticated client reaches the lobby THEN it SHALL open a Nakama
socket and call `join_lobby` to join custom stream mode `8`, label
`dots-lobby-v1`.

### RLS-02: Leave Lobby Stream

WHEN the client enters a game view THEN it SHALL close the lobby stream socket
before joining the authoritative match socket.

### RLS-03: Reconnect Lobby Stream

WHEN the client returns to the lobby THEN it SHALL refresh `list_games` and
rejoin the lobby stream.

### RLS-04: Event Contract

WHEN a lobby event is sent THEN it SHALL include:

- `type: "lobby_realtime_event"`
- `reason: "game_created" | "game_started" | "game_canceled" | "game_completed"`
- `gameId`
- `status`
- `occurredAt`

### RLS-05: Event Sources

The server SHALL publish:

- `game_created` after `create_game` persists a waiting game.
- `game_started` after `join_game` transitions a waiting game to active.
- `game_canceled` after `cancel_game` persists canceled status.
- `game_completed` after board-filled or forfeit completion persists.

### RLS-06: Coalesced Client Refresh

WHEN the client receives a lobby event THEN it SHALL treat the event as a dirty
signal and schedule a silent, coalesced `list_games` refresh.

The client SHALL NOT start parallel stream-triggered `list_games` calls. During
sustained bursts, each client SHOULD start at most one stream-triggered refresh
per `500ms + jitter`, where jitter is `0-250ms` per scheduled run. If events
arrive while a stream-triggered refresh is in flight, the client SHALL queue
exactly one follow-up refresh after the current refresh finishes.

Manual Refresh, session restore, login, and return-to-lobby refreshes remain
immediate. Failed silent refreshes SHALL keep the currently rendered lobby
lists visible.

## Acceptance Criteria

1. Player B sees Player A's newly created waiting room without pressing
   Refresh.
2. A lobby-connected player sees joined rooms leave or move out of public open
   games after they start.
3. A lobby-connected player sees canceled waiting rooms disappear.
4. A lobby-connected player sees completed or forfeited games disappear from
   lobby lists.
5. Players inside game views do not maintain the lobby stream.
6. A burst of lobby stream events coalesces into roughly one or two
   `list_games` refreshes per client instead of one refresh per event.
7. Pending or in-flight stream-triggered lobby refreshes are canceled or
   ignored when the player leaves the lobby context.

## Contract Changes

- Shared `LobbyRealtimeEvent`.
- Shared `LobbyRealtimeEventReason`.
- Server RPCs `join_lobby` and `leave_lobby`.
- Local Nakama runtime typings for `nkruntime.Stream`, `streamUserJoin`,
  `streamUserLeave`, and `streamSend`.
