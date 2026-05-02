# Persistence Notes

The application no longer owns custom PostgreSQL tables for game state.
PostgreSQL remains part of the local stack because Nakama uses it as its
backing database, but challenge data is written through Nakama Storage Engine.

## Storage Engine Model

`dots_players` stores server-owned player metadata keyed by Nakama user id:
display name, durable player id, Nakama user id, created time, and last-seen
time.

`dots_games` stores one server-owned document per durable game. The document
contains lifecycle status, grid dimensions, seats, scores, current match id,
latest authoritative snapshot, accepted move history, completed outcome, and
timestamps.

Accepted moves update the `dots_games` document before realtime broadcasts.
Completed games store their final scores, winner or draw state, move count,
duration source timestamps, and ordered moves in the same document.

## Historical SQL Migration

`db/migrations/0001_initial_game_persistence.sql` is retained only as a record
of the earlier SQL-backed approach. Docker Compose no longer mounts this
directory into PostgreSQL, and the runtime no longer calls `nk.sqlQuery` or
`nk.sqlExec` for app persistence.
