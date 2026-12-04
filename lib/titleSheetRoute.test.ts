import { describe, expect, it } from "vitest";
import { blocksTitleSheet } from "./titleSheetRoute";

describe("blocksTitleSheet", () => {
  it("lets a title opened from a grid page show as a sheet", () => {
    expect(blocksTitleSheet("/movie/550", "/search")).toBe(false);
    expect(blocksTitleSheet("/tv/1396", "/tv")).toBe(false);
    expect(blocksTitleSheet("/movie/550", "/what-to-watch?with=abc")).toBe(false);
    expect(blocksTitleSheet("/movie/550", null)).toBe(false);
  });

  it("stops the TV list pages being read as a title id", () => {
    expect(blocksTitleSheet("/tv/watching", "/tv")).toBe(true);
    expect(blocksTitleSheet("/tv/watchlist", "/search")).toBe(true);
    expect(blocksTitleSheet("/movie/abc")).toBe(true);
  });

  it("opens the full page from a full title page (no grid to sit over)", () => {
    expect(blocksTitleSheet("/movie/550", "/movie/346698")).toBe(true);
    expect(blocksTitleSheet("/tv/1396", "/movie/346698")).toBe(true);
    expect(blocksTitleSheet("/tv/1396", "/tv/95396")).toBe(true);
  });

  it("leaves every other page alone", () => {
    expect(blocksTitleSheet("/tv", "/movie/1")).toBe(false);
    expect(blocksTitleSheet("/search", "/movie/1")).toBe(false);
    expect(blocksTitleSheet("/", null)).toBe(false);
  });
});
