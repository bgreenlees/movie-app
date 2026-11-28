import { describe, expect, it } from "vitest";
import { countColumns, picksForColumns } from "./pickCount";

describe("picksForColumns", () => {
  it("gives complete rows, at least two, about a dozen", () => {
    expect(picksForColumns(2)).toBe(12);
    expect(picksForColumns(3)).toBe(12);
    expect(picksForColumns(4)).toBe(12);
    expect(picksForColumns(5)).toBe(15);
    expect(picksForColumns(6)).toBe(12);
    expect(picksForColumns(7)).toBe(14);
    expect(picksForColumns(11)).toBe(22);
  });

  it("is always a multiple of the columns and at least two rows", () => {
    for (let c = 1; c <= 20; c++) {
      const n = picksForColumns(c);
      expect(n % c).toBe(0);
      expect(n / c).toBeGreaterThanOrEqual(2);
    }
  });

  it("falls back to a phone layout for a bad value", () => {
    expect(picksForColumns(NaN)).toBe(12);
    expect(picksForColumns(0)).toBe(picksForColumns(1));
  });
});

describe("countColumns", () => {
  it("counts the resolved tracks", () => {
    expect(countColumns("150px 150px 150px")).toBe(3);
    expect(countColumns("113.5px 113.5px")).toBe(2);
    expect(countColumns("150px")).toBe(1);
  });

  it("returns null when there is no track list", () => {
    expect(countColumns("none")).toBeNull();
    expect(countColumns("")).toBeNull();
    expect(countColumns(undefined)).toBeNull();
  });
});
