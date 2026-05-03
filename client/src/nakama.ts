import { Client, Session } from "@heroiclabs/nakama-js";
import type { MatchData, Socket } from "@heroiclabs/nakama-js";
import type {
  CreateGameResponse,
  CreateGameSuccessResponse,
  CancelGameResponse,
  CancelGameSuccessResponse,
  GameId,
  GridDimensions,
  JoinGameResponse,
  JoinGameSuccessResponse,
  ListGamesResponse,
  LobbyGameSummary,
  MoveIntent,
  NakamaMatchId,
  PlayerId,
  RealtimeMessage,
  RejoinGameResponse,
  RejoinGameSuccessResponse,
  ServerRealtimeOpcode
} from "shared";
import { REALTIME_OPCODES } from "shared";
import type { StoredClientContext } from "./storage";
import { ensureDeviceId, saveStoredContext } from "./storage";

const RPC_IDS = {
  createGame: "create_game",
  listGames: "list_games",
  joinGame: "join_game",
  rejoinGame: "rejoin_game",
  cancelGame: "cancel_game"
} as const;

export interface PlayerSessionContext {
  deviceId: string;
  displayName: string;
  playerId: PlayerId;
  sessionToken: string;
  refreshToken: string;
}

export interface RealtimeHandlers {
  onMessage: (message: RealtimeMessage, opcode: ServerRealtimeOpcode) => void;
  onDisconnect: () => void;
  onError: (message: string) => void;
}

export interface EnterGameContext {
  gameId: GameId;
  matchId: NakamaMatchId;
  playerId: PlayerId;
  displayName: string;
  snapshot: CreateGameSuccessResponse["snapshot"];
}

export class NakamaGameplayClient {
  private readonly client: Client;
  private readonly useSSL: boolean;
  private session?: Session;
  private socket?: Socket;

  constructor() {
    const useSSL = import.meta.env.VITE_NAKAMA_SSL === "true";
    const host = import.meta.env.VITE_NAKAMA_HOST ?? window.location.hostname;
    const port = import.meta.env.VITE_NAKAMA_PORT ?? "7350";
    const serverKey = import.meta.env.VITE_NAKAMA_SERVER_KEY ?? "defaultkey";

    this.client = new Client(serverKey, host, port, useSSL);
    this.useSSL = useSSL;
  }

  async authenticate(displayName: string, storedDeviceId?: string): Promise<PlayerSessionContext> {
    const deviceId = ensureDeviceId(storedDeviceId);
    const username = displayNameToUsername(displayName, deviceId);
    const session = await this.client.authenticateDevice(deviceId, true, username, {
      displayName
    });

    this.session = session;

    return this.persistSession({ deviceId, displayName });
  }

  async restoreSession(stored: StoredClientContext): Promise<PlayerSessionContext | null> {
    if (!stored.sessionToken || !stored.refreshToken) {
      return null;
    }

    this.session = Session.restore(stored.sessionToken, stored.refreshToken);

    if (
      this.session.refresh_token &&
      this.session.isexpired(Date.now() / 1000) &&
      !this.session.isrefreshexpired(Date.now() / 1000)
    ) {
      this.session = await this.client.sessionRefresh(this.session);
    }

    if (this.session.isexpired(Date.now() / 1000)) {
      this.session = undefined;
      return null;
    }

    return this.persistSession({
      deviceId: stored.deviceId,
      displayName: stored.displayName
    });
  }

  async listGames(playerId: PlayerId): Promise<Pick<ListGamesResponse, "openGames" | "myGames">> {
    const response = await this.rpc<ListGamesResponse>(RPC_IDS.listGames, {
      playerId,
      limit: 20
    });

    return {
      openGames: response.openGames ?? response.games,
      myGames: response.myGames ?? []
    };
  }

  async createGame(playerId: PlayerId, grid?: GridDimensions): Promise<EnterGameContext> {
    const response = await this.rpc<CreateGameResponse>(RPC_IDS.createGame, {
      playerId,
      grid
    });

    const game = unwrapLobbyResponse<CreateGameSuccessResponse>(response);
    return this.toEnterGameContext(game);
  }

  async joinGame(gameId: GameId, playerId: PlayerId): Promise<EnterGameContext> {
    const response = await this.rpc<JoinGameResponse>(RPC_IDS.joinGame, {
      gameId,
      playerId
    });

    const game = unwrapLobbyResponse<JoinGameSuccessResponse>(response);
    return this.toEnterGameContext(game);
  }

  async rejoinGame(
    gameId: GameId,
    playerId: PlayerId,
    lastKnownMatchId?: NakamaMatchId
  ): Promise<EnterGameContext> {
    const response = await this.rpc<RejoinGameResponse>(RPC_IDS.rejoinGame, {
      gameId,
      playerId,
      lastKnownMatchId
    });

    const game = unwrapLobbyResponse<RejoinGameSuccessResponse>(response);
    return this.toEnterGameContext(game);
  }

  async cancelGame(gameId: GameId, playerId: PlayerId): Promise<CancelGameSuccessResponse> {
    const response = await this.rpc<CancelGameResponse>(RPC_IDS.cancelGame, {
      gameId,
      playerId
    });

    return unwrapLobbyResponse<CancelGameSuccessResponse>(response);
  }

  async joinRealtimeMatch(
    matchId: NakamaMatchId,
    gameId: GameId,
    playerId: PlayerId,
    handlers: RealtimeHandlers
  ): Promise<void> {
    const session = this.requireSession();

    this.disconnectRealtime();

    const socket = this.client.createSocket(this.useSSL);
    socket.onmatchdata = (matchData) => {
      const decoded = decodeMatchData(matchData);

      if (!decoded) {
        return;
      }

      handlers.onMessage(decoded.message, decoded.opcode);
    };
    socket.ondisconnect = () => handlers.onDisconnect();
    socket.onerror = () => handlers.onError("Realtime connection error.");

    await socket.connect(session, true);
    await socket.joinMatch(matchId);

    this.socket = socket;

    await this.sendMatchMessage(matchId, REALTIME_OPCODES.JOIN_GAME, {
      type: "join_game",
      gameId,
      playerId
    });
  }

  async submitMove(intent: MoveIntent, matchId: NakamaMatchId): Promise<void> {
    await this.sendMatchMessage(matchId, REALTIME_OPCODES.SUBMIT_MOVE, {
      type: "submit_move",
      move: intent
    });
  }

  async forfeitGame(gameId: GameId, playerId: PlayerId, matchId: NakamaMatchId): Promise<void> {
    await this.sendMatchMessage(matchId, REALTIME_OPCODES.FORFEIT_GAME, {
      type: "forfeit_game",
      gameId,
      playerId
    });
  }

  disconnectRealtime(): void {
    if (!this.socket) {
      return;
    }

    this.socket.disconnect(false);
    this.socket = undefined;
  }

  private async rpc<TResponse>(id: string, input: object): Promise<TResponse> {
    const response = await this.client.rpc(this.requireSession(), id, input);

    if (!response.payload) {
      throw new Error(`RPC ${id} returned an empty response.`);
    }

    return response.payload as TResponse;
  }

  private async sendMatchMessage(
    matchId: NakamaMatchId,
    opcode: number,
    message: object
  ): Promise<void> {
    if (!this.socket) {
      throw new Error("Realtime match is not connected.");
    }

    await this.socket.sendMatchState(matchId, opcode, JSON.stringify(message));
  }

  private requireSession(): Session {
    if (!this.session) {
      throw new Error("A Nakama session is required.");
    }

    return this.session;
  }

  private persistSession(context: Pick<PlayerSessionContext, "deviceId" | "displayName">) {
    const session = this.requireSession();
    const playerId = session.user_id;

    if (!playerId) {
      throw new Error("Nakama session did not include a user id.");
    }

    const sessionContext: PlayerSessionContext = {
      ...context,
      playerId,
      sessionToken: session.token,
      refreshToken: session.refresh_token
    };

    saveStoredContext(sessionContext);

    return sessionContext;
  }

  private toEnterGameContext(
    response: CreateGameSuccessResponse | JoinGameSuccessResponse | RejoinGameSuccessResponse
  ): EnterGameContext {
    return {
      gameId: response.gameId,
      matchId: response.matchId,
      playerId: response.playerSeat.playerId,
      displayName: response.playerSeat.displayName,
      snapshot: response.snapshot
    };
  }
}

function unwrapLobbyResponse<TSuccess extends { ok: true }>(
  response: TSuccess | { ok: false; message: string }
): TSuccess {
  if (!response.ok) {
    throw new Error(response.message);
  }

  return response;
}

function decodeMatchData(
  matchData: MatchData
): { message: RealtimeMessage; opcode: ServerRealtimeOpcode } | null {
  const opcode = matchData.op_code as ServerRealtimeOpcode;

  if (!isServerOpcode(opcode)) {
    return null;
  }

  const raw = new TextDecoder().decode(matchData.data);
  let message: RealtimeMessage;

  try {
    message = JSON.parse(raw) as RealtimeMessage;
  } catch {
    return null;
  }

  return { message, opcode };
}

function isServerOpcode(opcode: number): opcode is ServerRealtimeOpcode {
  return (
    opcode === REALTIME_OPCODES.GAME_SNAPSHOT ||
    opcode === REALTIME_OPCODES.MOVE_REJECTED ||
    opcode === REALTIME_OPCODES.PLAYER_PRESENCE ||
    opcode === REALTIME_OPCODES.GAME_COMPLETED
  );
}

function displayNameToUsername(displayName: string, deviceId: string): string {
  const slug = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);

  return `${slug || "player"}-${deviceId.slice(0, 8)}`;
}
