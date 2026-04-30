# AGENTS.md

## 1. Repository purpose

This repository is for the Arkadium coding challenge: a browser-based,
real-time multiplayer Dots and Boxes game. The project must demonstrate
server-authoritative game state, real-time communication, durable persistence,
restart recovery, and clear architecture documentation.

Agent work in this repository should favor correctness, traceable decisions,
and concise delivery over visual polish.

## 2. Workflow model

Use a spec-first workflow:

1. Read `README.md` to understand the challenge requirements.
2. Read `.specs/project/PROJECT.md` for the project vision, stack, scope, and
   constraints.
3. Read `.specs/project/ROADMAP.md` to identify the current milestone and
   planned feature sequence.
4. Keep implementation work aligned with the roadmap unless the user explicitly
   changes priorities.
5. Update durable docs when implementation decisions change the architecture,
   run commands, schema, or accepted trade-offs.

The planned stack is React + Vite, Nakama, TypeScript, PostgreSQL, and Docker
Compose.

## 3. Durable operating rules

- The server owns authoritative game state. Clients render state and submit
  move intents; they do not decide whether a move is valid.
- Persist active games, player sessions, move history, and completed match
  outcomes in PostgreSQL.
- Preserve restart recovery for in-progress games as a core requirement.
- Keep Dots and Boxes rules in deterministic server-side code that is easy to
  unit test.
- Prefer simple, inspectable architecture over framework-heavy abstractions.
- Treat README quality as part of the deliverable, not an afterthought.
- Keep v1 focused on two-player gameplay while avoiding data models that block
  future support for more players.
- Document production-scale choices even when they are not implemented in v1.
- Do not add production authentication, advanced matchmaking, spectator UI, or
  visual polish unless the user explicitly expands scope.

## 4. Sources of truth

- `README.md`: original challenge prompt, hard requirements, evaluation
  criteria, and final deliverable expectations.
- `.specs/project/PROJECT.md`: project vision, goals, chosen stack, v1 scope,
  explicit exclusions, and constraints.
- `.specs/project/ROADMAP.md`: milestone order, planned capabilities, and
  feature-level delivery targets.
- `AGENTS.md`: durable operating guidance for future agents. It should not hold
  temporary task state or chronological progress history.
- Future architecture docs or implementation README sections: authoritative
  technical decisions once code exists.

## 5. Session start rules

- Start by checking `git status --short` so you know what changed before your
  session.
- Read this file, then read `README.md` and the relevant `.specs/` documents.
- Inspect the actual implementation files before changing code. Do not assume
  planned files or commands already exist.
- If package scripts, Docker services, migrations, or tests exist, use the real
  commands from the repository instead of inventing alternatives.
- If you find user changes, work with them and do not revert them unless the
  user explicitly asks.

## 6. Session end rules

- Verify changed behavior with the narrowest relevant test or command available.
- If no runnable verification exists yet, state the specific manual check that
  remains.
- Update README or spec docs when user-visible setup, architecture, schema, or
  trade-offs change.
- When creating commits, keep each commit focused on one coherent change and
  use a Conventional Commit message.
- Leave a concise final summary with changed files and verification results.
- Do not record temporary progress in `AGENTS.md`; use a task log or handoff
  file only if the repository adds one.

## 7. Parallel-work rules

Parallel work is not currently required, but future agents may split work by
bounded areas once implementation files exist:

- Client UI and styling work should stay within the client app.
- Nakama match runtime, persistence, and rules-engine changes should be
  coordinated around shared types and game-state contracts.
- Database schema and migration work must be coordinated with server persistence
  code and README schema documentation.
- Before merging parallel changes, reconcile shared types, match message
  payloads, persistence changes, and README claims against the actual code.

## 8. Change-discipline rules

- Keep product requirements in `.specs/project` or feature specs, not in
  `AGENTS.md`.
- Keep operational agent guidance in `AGENTS.md`, not in feature specs.
- When implementation establishes real commands, add or update them in README
  and keep this file aligned at a high level.
- When architecture decisions change, update the relevant docs in the same
  change as the code.
- Keep docs honest about what is implemented versus what is a future
  consideration.
- Prefer small, reviewable changes that directly support the challenge
  requirements.
- Make commits as granular as practical. Use Conventional Commit types such as
  `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, and `build:`.

## 9. Risks or ambiguities

- The implementation has not been scaffolded yet, so concrete commands,
  package scripts, ports, and directory paths are not available.
- The roadmap assumes Nakama, but no package metadata, Nakama module, or Docker
  Compose file exists yet.
- Disconnection handling is currently reconnect-first by plan; timeout or
  forfeit behavior remains a future decision unless the user expands scope.
- The challenge says "two or more players"; v1 targets two-player gameplay
  while keeping the data model extensible for more players.
