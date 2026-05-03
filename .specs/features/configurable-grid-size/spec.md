# Configurable Grid Size Specification

## Problem Statement

Game creation currently always uses the default five-by-five dot grid from the
server path. The challenge calls out configurable board size, and players need
a simple way to choose the dot grid dimensions before creating a new game.

## Goals

- [x] Let a player choose dot rows and dot columns when creating a game.
- [x] Keep the default create flow at `5 x 5` dots.
- [x] Persist the chosen grid in the durable game snapshot and lobby summary.
- [x] Bound supported v1 grid sizes so the current browser board remains usable.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Custom grid size after creation | Game dimensions are part of initial game state. |
| Per-player board preferences | The grid is authoritative game state, not a local view setting. |
| Advanced presets or matchmaking by board size | v1 only needs direct create/list/join lobby behavior. |

---

## User Story

### P1: Choose Grid Size On Game Creation

**User Story**: As a player creating a game, I want to choose the dot grid size
so that I can play shorter or longer matches.

**Why P1**: Configurable board size is part of the challenge prompt and belongs
in the lobby create flow.

**Acceptance Criteria**:

1. WHEN a player enters the lobby THEN the create-game panel SHALL show row and
   column controls.
2. WHEN the lobby first renders THEN both controls SHALL default to `5`.
3. WHEN a player creates a game THEN the client SHALL send
   `grid: { dotRows, dotColumns }` in the `create_game` RPC payload.
4. WHEN the server receives a supported grid THEN it SHALL store that grid in
   the durable game snapshot and Storage Engine game document.
5. WHEN a player lists, joins, or rejoins a custom-grid game THEN the returned
   summary and snapshot SHALL use the stored grid.
6. WHEN the client or server receives a missing or unsupported grid THEN the
   created game SHALL use the default `5 x 5` dot grid.
7. WHEN a grid value is outside `2..8` dots or is not an integer THEN it SHALL
   be treated as unsupported.

**Independent Test**: A browser can create a non-default game, such as `3 x 4`,
and both the lobby summary and playable board reflect that grid.

---

## Edge Cases

- WHEN a direct RPC caller omits `grid` THEN the server SHALL create a `5 x 5`
  game.
- WHEN a direct RPC caller sends only one grid dimension THEN the server SHALL
  create a `5 x 5` game.
- WHEN a direct RPC caller sends a non-integer, too-small, or too-large grid
  value THEN the server SHALL create a `5 x 5` game.
- WHEN a custom-grid game is joined or rejoined after restart THEN the stored
  snapshot grid SHALL be preserved.
