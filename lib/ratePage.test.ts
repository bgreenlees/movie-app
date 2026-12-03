import { describe, expect, it } from "vitest";
import { counterText, markKey, marksFrom, metaLine, ratedOnScreen } from "./ratePage";
import type { RateItem } from "./rateQueue";

const base: RateItem = { mediaType: "movie", id: 5, title: "Heat", posterPath: null, year: 1995, overview: "", reason: "Popular" };
const show: RateItem = { ...base, mediaType: "tv", id: 5 };

describe("counterText", () => {
  it("follows the design: prompt, progress, then just the count", () => {
    expect(counterText(0, 10)).toEqual({ strong: null, rest: "Rate 10 for better picks" });
    expect(counterText(3, 10)).toEqual({ strong: "3 rated", rest: " · 7 more for better picks" });
    expect(counterText(12, 10)).toEqual({ strong: "12 rated", rest: "" });
  });
});

describe("metaLine", () => {
  it("is year · type, and copes with no year", () => {
    expect(metaLine(base)).toBe("1995 · Movie");
    expect(metaLine({ ...show, year: null })).toBe("TV");
  });
});

describe("marks", () => {
  const marks = {
    ...marksFrom("movie", [{ id: "m5", movieId: 5, status: "WATCHED", rating: 2 }]),
    ...marksFrom("tv", [{ id: "t5", tvShowId: 5, status: "WANT_TO_WATCH" }]),
  };
  it("keeps a movie and a TV show with the same id apart", () => {
    expect(marks[markKey("movie", 5)]).toMatchObject({ id: "m5", rating: 2, seen: true, inQueue: false });
    expect(marks[markKey("tv", 5)]).toMatchObject({ id: "t5", rating: null, inQueue: true });
  });
  it("counts only rated titles on screen", () => {
    expect(ratedOnScreen([base, show], marks)).toBe(1);
    expect(ratedOnScreen([], marks)).toBe(0);
  });
});
