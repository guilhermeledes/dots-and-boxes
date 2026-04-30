const DEFAULT_DOT_ROWS = 5;
const DEFAULT_DOT_COLUMNS = 5;

let InitModule: InitModule = (_ctx, logger, _nk, _initializer) => {
  const bootstrapSnapshot = {
    grid: {
      dotRows: DEFAULT_DOT_ROWS,
      dotColumns: DEFAULT_DOT_COLUMNS
    },
    status: "waiting",
    moveCount: 0,
    version: 0
  };

  logger.info("dots-and-boxes runtime initialized", {
    grid: bootstrapSnapshot.grid,
    status: bootstrapSnapshot.status
  });
};
