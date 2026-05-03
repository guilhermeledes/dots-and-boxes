import type { GridDimensions } from "shared";
import { MAX_GRID_DOTS, MIN_GRID_DOTS } from "shared";

function gridSizeOptions(): number[] {
  const options: number[] = [];

  for (let size = MIN_GRID_DOTS; size <= MAX_GRID_DOTS; size += 1) {
    options.push(size);
  }

  return options;
}

export function GridSizeControls({
  grid,
  busy,
  onChange
}: {
  grid: GridDimensions;
  busy: boolean;
  onChange: (grid: GridDimensions) => void;
}) {
  const gridOptions = gridSizeOptions();

  return (
    <div className="grid-size-controls">
      <label htmlFor="grid-rows">
        Rows
        <select
          id="grid-rows"
          value={grid.dotRows}
          disabled={busy}
          onChange={(event) => onChange({ ...grid, dotRows: Number(event.target.value) })}
        >
          {gridOptions.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor="grid-columns">
        Columns
        <select
          id="grid-columns"
          value={grid.dotColumns}
          disabled={busy}
          onChange={(event) => onChange({ ...grid, dotColumns: Number(event.target.value) })}
        >
          {gridOptions.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
