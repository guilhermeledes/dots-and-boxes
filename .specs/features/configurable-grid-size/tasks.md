# Configurable Grid Size Tasks

**Spec**: `.specs/features/configurable-grid-size/spec.md`
**Status**: Complete

---

## Task Breakdown

### T1: Define Supported Grid Bounds

**What**: Add shared grid defaults and v1 min/max bounds.
**Where**: `shared/src/game.ts`, `shared/src/index.ts`, `shared/src/rules.ts`
**Requirement**: CGS-01

**Done when**:

- [x] Default grid dimensions are exported as `5 x 5`.
- [x] Supported dot counts are bounded to `2..8`.
- [x] Shared rules validation rejects unsupported grid dimensions.

### T2: Validate Create-Game Grid In Runtime

**What**: Mirror the same grid bounds in the Nakama runtime parser.
**Where**: `server/src/runtime-types.ts`, `server/src/lobby-rpcs.ts`
**Requirement**: CGS-01

**Done when**:

- [x] Direct `create_game` payloads accept integer dot dimensions from `2..8`.
- [x] Missing or unsupported payloads fall back to `5 x 5`.

### T3: Send Grid From Client RPC

**What**: Let the browser client send the selected grid to `create_game`.
**Where**: `client/src/nakama.ts`
**Requirement**: CGS-01

**Done when**:

- [x] `createGame` accepts optional `GridDimensions`.
- [x] The RPC payload includes the selected grid.

### T4: Add Lobby Grid Controls

**What**: Add row and column selectors to the lobby create panel.
**Where**: `client/src/main.tsx`, `client/src/styles.css`
**Requirement**: CGS-01

**Done when**:

- [x] The controls default to `5 x 5`.
- [x] The controls only expose supported values from `2..8`.
- [x] Create is disabled if the selected grid is invalid.

### T5: Verify And Document

**What**: Update docs and run gates.
**Where**: `README.md`, `.specs/project/ROADMAP.md`
**Requirement**: CGS-01

**Done when**:

- [x] README describes custom grid creation.
- [x] Roadmap records the feature as implemented.
- [x] `pnpm build` passes.
- [x] `pnpm test` passes.
- [x] `pnpm lint` passes.
