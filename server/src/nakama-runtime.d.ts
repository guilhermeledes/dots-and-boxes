interface InitModule {
  (ctx: RuntimeContext, logger: Logger, nk: Nakama, initializer: Initializer): void;
}

interface RuntimeContext {
  env?: Record<string, string>;
}

interface Logger {
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

interface Nakama {}

interface Initializer {}
