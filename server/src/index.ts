import { NakamaAdapterFactory } from "./adapters/nakama/nakama-adapter-factory";
import { NakamaRuntimeModule } from "./adapters/nakama/runtime-module";

const InitModule: InitModule = function (_ctx, logger, nk, initializer) {
  new NakamaRuntimeModule(new NakamaAdapterFactory(nk)).register(logger, initializer);
};

// Keep the global runtime entrypoint visible after Rollup tree-shaking.
const initModuleRef: InitModule | undefined = InitModule;
!initModuleRef && InitModule.bind(null);
