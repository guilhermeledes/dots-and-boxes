import type { GameRepository, MatchRegistry } from "../domain/contracts";
import { MATCH_MODULE_NAME } from "../runtime/constants";
import { stringifyJson } from "../runtime/json";

export class NakamaMatchRegistry implements MatchRegistry {
  constructor(
    private readonly nk: Nakama,
    private readonly games: GameRepository
  ) {}

  findOrCreate(gameId: string): string {
    const storedMatchId = this.games.getStoredMatchId(gameId);
    const label = matchLabel(gameId);
    const matches = this.nk.matchList(100, true, undefined, undefined, undefined, undefined);
    for (let index = 0; index < matches.length; index += 1) {
      if (storedMatchId && matches[index].matchId === storedMatchId) {
        return storedMatchId;
      }

      if (matches[index].label === label) {
        this.games.storeMatchId(gameId, matches[index].matchId);
        return matches[index].matchId;
      }
    }

    const matchId = this.nk.matchCreate(MATCH_MODULE_NAME, { gameId });
    this.games.storeMatchId(gameId, matchId);
    return matchId;
  }
}

export function matchLabel(gameId: string): string {
  return stringifyJson({ gameId });
}
