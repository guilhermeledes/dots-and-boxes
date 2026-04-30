import { describe, expect, it } from "vitest";
import type { EdgeId } from "./move";

describe("rules test foundation", () => {
  it("uses canonical edge coordinates for future rules tests", () => {
    const edge: EdgeId = {
      orientation: "horizontal",
      row: 0,
      column: 0
    };

    expect(edge).toEqual({
      orientation: "horizontal",
      row: 0,
      column: 0
    });
  });
});
