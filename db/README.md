# Database Migrations

This directory contains explicit PostgreSQL migrations for durable game data.
The first migration creates the persistence schema required by PF-06.

## Manual Apply Command

Until the Docker/PostgreSQL flow lands in T6, apply the migration manually
against any local PostgreSQL database:

```sh
psql "$DATABASE_URL" -f db/migrations/0001_initial_game_persistence.sql
```

The migration expects PostgreSQL with permission to create the `pgcrypto`
extension so UUID primary keys can use `gen_random_uuid()`.

## Schema Map

`players` stores the challenge player identity tied to the Nakama user id and
last-seen timestamps used by reconnect flows.

`games` stores the authoritative match lifecycle: status, grid size, current
turn, winner or draw state, move count, and lifecycle timestamps.

`game_players` stores seats within each game. The `(game_id, seat_index)` unique
constraint protects seat assignment, while `(game_id, player_id)` lets other
tables prove a move, turn, or winner belongs to a seated player.

`moves` is the append-only accepted move history. `(game_id, sequence)` keeps
move replay ordered, and `(game_id, orientation, edge_row, edge_column)` prevents
duplicate edge records for one game.

`game_snapshots` stores the latest JSONB authoritative state for restart
recovery. On startup or reconnect, the runtime can load this row and rehydrate
the in-memory match state.

`match_outcomes` stores completed match history: final scores, winner or draw,
duration, move count, and completion time. This supports history queries without
replaying every move.

## Recovery and History

For active games, the runtime should persist each accepted move and the updated
`game_snapshots` row in the same transaction. If the server restarts, `games`
identifies active matches, `game_players` restores seats and scores, and
`game_snapshots` provides the latest authoritative state to resume play.

When a game completes, the runtime should update `games`, keep the full move
log in `moves`, and insert one `match_outcomes` row. The outcome row is the
summary used for match history, while moves remain available for audit and
future replay or spectator features.
