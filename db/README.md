# Database Migrations

This directory contains explicit PostgreSQL migrations for durable game data.
The first migration creates the persistence schema required by the playable
persistent multiplayer slice.

## Docker Compose Apply Path

The local Docker Compose stack mounts `db/migrations/` into PostgreSQL's
`/docker-entrypoint-initdb.d` directory. PostgreSQL applies the migration when
the `postgres-data` volume is initialized for the first time:

```sh
pnpm --filter server build
docker compose --env-file infra/.env.example -f infra/docker-compose.yml up
```

If the database volume already exists, PostgreSQL does not replay init scripts.
For a fresh local schema, remove the Compose volume before starting the stack.

## Manual Apply Command

To apply the schema against another local PostgreSQL database:

```sh
psql "$DATABASE_URL" -f db/migrations/0001_initial_game_persistence.sql
```

The migration expects PostgreSQL with permission to create the `pgcrypto`
extension so UUID primary keys can use `gen_random_uuid()`.

## Schema Map

`players` stores the challenge player identity tied to the Nakama user id and
last-seen timestamps used by reconnect flows.

`games` stores the authoritative match lifecycle: status, grid size, current
turn, replaceable current Nakama match id, winner or draw state, move count,
and lifecycle timestamps.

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

For active games, the runtime persists each accepted move and the updated
`game_snapshots` row before broadcasting the accepted snapshot. If the server
restarts, `games` identifies active matches, `game_players` restores seats and
scores, and `game_snapshots` provides the latest authoritative state to resume
play.

When a game completes, the runtime updates `games`, keeps the full move log in
`moves`, and inserts one `match_outcomes` row. The outcome row is the summary
used for match history, while moves remain available for audit and future
replay or spectator features.
