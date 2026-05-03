import { LobbyLifecycleService } from "../../application/lobby-lifecycle-service";
import { MatchGameplayService } from "../../application/match-gameplay-service";
import { NakamaLobbyEventPublisher } from "../../infrastructure/lobby-event-publisher";
import { NakamaMatchRegistry } from "../../infrastructure/nakama-match-registry";
import { StorageGameRepository } from "../../infrastructure/storage-game-repository";
import { StoragePlayerRepository } from "../../infrastructure/storage-player-repository";
import { LobbyRpcAdapter } from "./lobby-rpc-adapter";
import { LobbyStreamRpcAdapter } from "./lobby-stream-rpc-adapter";
import { MatchHandlerAdapter } from "./match-handler-adapter";
import { MatchMessagePublisher } from "./match-message-publisher";

export class NakamaAdapterFactory {
  constructor(private readonly nk: Nakama) {}

  createLobbyRpcAdapter(): LobbyRpcAdapter {
    return new LobbyRpcAdapter(this.createLobbyLifecycleService());
  }

  createLobbyStreamRpcAdapter(): LobbyStreamRpcAdapter {
    return new LobbyStreamRpcAdapter();
  }

  createMatchHandlerAdapter(): MatchHandlerAdapter {
    return new MatchHandlerAdapter(this.createMatchGameplayService(), this.createMatchMessagePublisher());
  }

  createLobbyLifecycleService(): LobbyLifecycleService {
    const games = this.createGameRepository();
    return new LobbyLifecycleService(
      games,
      this.createPlayerRepository(),
      this.createMatchRegistry(games),
      this.createLobbyEventPublisher()
    );
  }

  createMatchGameplayService(): MatchGameplayService {
    return new MatchGameplayService(
      this.createGameRepository(),
      this.createPlayerRepository(),
      this.createLobbyEventPublisher()
    );
  }

  createMatchMessagePublisher(): MatchMessagePublisher {
    return new MatchMessagePublisher();
  }

  createGameRepository(): StorageGameRepository {
    return new StorageGameRepository(this.nk);
  }

  createPlayerRepository(): StoragePlayerRepository {
    return new StoragePlayerRepository(this.nk);
  }

  createMatchRegistry(games: StorageGameRepository = this.createGameRepository()): NakamaMatchRegistry {
    return new NakamaMatchRegistry(this.nk, games);
  }

  createLobbyEventPublisher(): NakamaLobbyEventPublisher {
    return new NakamaLobbyEventPublisher(this.nk);
  }
}
