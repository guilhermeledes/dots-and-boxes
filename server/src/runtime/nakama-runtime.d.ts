declare namespace nkruntime {
  type JsonMap = { [key: string]: unknown };

  type Context = {
    env: { [key: string]: string };
    executionMode: string;
    node: string;
    version: string;
    headers?: { [key: string]: string[] };
    queryParams?: { [key: string]: string[] };
    userId?: string;
    username?: string;
    vars?: { [key: string]: string };
    userSessionExp?: number;
    sessionId?: string;
    clientIp?: string;
    clientPort?: string;
    matchId?: string;
    matchNode?: string;
    matchLabel?: string;
    matchTickRate?: number;
    lang?: string;
  };

  const enum Codes {
    CANCELLED = 1,
    UNKNOWN = 2,
    INVALID_ARGUMENT = 3,
    DEADLINE_EXCEEDED = 4,
    NOT_FOUND = 5,
    ALREADY_EXISTS = 6,
    PERMISSION_DENIED = 7,
    RESOURCE_EXHAUSTED = 8,
    FAILED_PRECONDITION = 9,
    ABORTED = 10,
    OUT_OF_RANGE = 11,
    UNIMPLEMENTED = 12,
    INTERNAL = 13,
    UNAVAILABLE = 14,
    DATA_LOSS = 15,
    UNAUTHENTICATED = 16
  }

  type Error = {
    message: string;
    code: Codes;
  };

  interface Logger {
    debug(format: string, ...args: unknown[]): void;
    info(format: string, ...args: unknown[]): void;
    warn(format: string, ...args: unknown[]): void;
    error(format: string, ...args: unknown[]): void;
    withField(key: string, value: unknown): Logger;
    withFields(fields: JsonMap): Logger;
    getFields(): JsonMap;
  }

  interface Presence {
    userId: string;
    sessionId: string;
    username: string;
    node: string;
    status?: string;
    reason?: string;
    persistence?: boolean;
  }

  interface RpcFunction {
    (ctx: Context, logger: Logger, nk: Nakama, payload: string): string | void;
  }

  interface MatchDispatcher {
    broadcastMessage(
      opcode: number,
      data?: ArrayBuffer | string | null,
      presences?: Presence[] | null,
      sender?: Presence | null,
      reliable?: boolean
    ): void;
    broadcastMessageDeferred(
      opcode: number,
      data?: ArrayBuffer | string | null,
      presences?: Presence[] | null,
      sender?: Presence,
      reliable?: boolean
    ): void;
    matchKick(presences: Presence[]): void;
    matchLabelUpdate(label: string): void;
  }

  interface MatchMessage {
    sender: Presence;
    persistence: boolean;
    status: string;
    opCode: number;
    data: ArrayBuffer;
    reliable: boolean;
    receiveTimeMs: number;
  }

  interface MatchState {
    [key: string]: unknown;
  }

  interface MatchHandler<State = MatchState> {
    matchInit: MatchInitFunction<State>;
    matchJoinAttempt: MatchJoinAttemptFunction<State>;
    matchJoin: MatchJoinFunction<State>;
    matchLeave: MatchLeaveFunction<State>;
    matchLoop: MatchLoopFunction<State>;
    matchTerminate: MatchTerminateFunction<State>;
    matchSignal: MatchSignalFunction<State>;
  }

  interface MatchInitFunction<State = MatchState> {
    (ctx: Context, logger: Logger, nk: Nakama, params: JsonMap): {
      state: State;
      tickRate: number;
      label: string;
    };
  }

  interface MatchJoinAttemptFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      presence: Presence,
      metadata: JsonMap
    ): { state: State; accept: boolean; rejectMessage?: string } | null;
  }

  interface MatchJoinFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      presences: Presence[]
    ): { state: State } | null;
  }

  interface MatchLeaveFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      presences: Presence[]
    ): { state: State } | null;
  }

  interface MatchLoopFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      messages: MatchMessage[]
    ): { state: State } | null;
  }

  interface MatchTerminateFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      graceSeconds: number
    ): { state: State } | null;
  }

  interface MatchSignalFunction<State = MatchState> {
    (
      ctx: Context,
      logger: Logger,
      nk: Nakama,
      dispatcher: MatchDispatcher,
      tick: number,
      state: State,
      data: string
    ): { state: State; data?: string } | null;
  }

  interface Initializer {
    registerRpc(id: string, func: RpcFunction): void;
    registerMatch<State = MatchState>(name: string, functions: MatchHandler<State>): void;
  }

  type StoragePermissionRead = 0 | 1 | 2;
  type StoragePermissionWrite = 0 | 1;

  interface StorageReadRequest {
    collection: string;
    key: string;
    userId: string;
  }

  interface StorageWriteRequest {
    collection: string;
    key: string;
    userId: string;
    value: JsonMap;
    version?: string;
    permissionRead?: StoragePermissionRead;
    permissionWrite?: StoragePermissionWrite;
  }

  interface StorageObject {
    collection: string;
    key: string;
    userId: string;
    value: JsonMap;
    version: string;
    permissionRead: StoragePermissionRead;
    permissionWrite: StoragePermissionWrite;
    createTime: number;
    updateTime: number;
  }

  interface StorageObjectAck {
    collection: string;
    key: string;
    userId: string;
    version: string;
  }

  interface StorageObjectList {
    objects?: StorageObject[];
    cursor?: string;
  }

  type Match = {
    matchId: string;
    authoritative: boolean;
    label: string;
    size: number;
    tickRate: number;
    handlerName: string;
  };

  type Stream = {
    mode: number;
    subject?: string;
    subcontext?: string;
    label?: string;
  };

  interface Nakama {
    storageRead(requests: StorageReadRequest[]): StorageObject[];
    storageWrite(requests: StorageWriteRequest[]): StorageObjectAck[];
    storageList(userId: string, collection: string, limit?: number, cursor?: string): StorageObjectList;
    streamUserJoin(
      userId: string,
      sessionId: string,
      stream: Stream,
      hidden: boolean,
      persistence: boolean,
      status?: string
    ): boolean;
    streamUserLeave(userId: string, sessionId: string, stream: Stream): boolean;
    streamSend(stream: Stream, data: string, presences?: Presence[] | null, reliable?: boolean): void;
    matchCreate(module: string, params?: JsonMap): string;
    matchList(
      limit?: number,
      authoritative?: boolean,
      label?: string,
      minSize?: number,
      maxSize?: number,
      query?: string
    ): Match[];
  }

  interface InitModule {
    (ctx: Context, logger: Logger, nk: Nakama, initializer: Initializer): void;
  }
}

type InitModule = nkruntime.InitModule;
type RuntimeContext = nkruntime.Context;
type Logger = nkruntime.Logger;
type Nakama = nkruntime.Nakama;
type Initializer = nkruntime.Initializer;
