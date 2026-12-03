import { describe, expect, it } from "vitest";
import { counterText, isTypingTarget, keyAction, metaLine, queueCall, rateCall, skipCall, undoCall, type DoneAction } from "./ratePage";
import type { RateItem } from "./rateQueue";

const base: RateItem = { mediaType: "movie", id: 5, title: "Heat", posterPath: null, year: 1995, overview: "", reason: "Popular" };
const own: RateItem = { ...base, entryId: "e9", reason: "Seen, not rated" };
const show: RateItem = { ...base, mediaType: "tv", id: 8 };

describe("rateCall / queueCall / skipCall", () => {
  it("creates a rated row for a new title (rating alone means seen, not queued)", () => {
    expect(rateCall(base, 3)).toEqual({ url: "/api/watchlist", method: "POST", body: { movieId: 5, rating: 3 } });
    expect(rateCall(show, 2)).toEqual({ url: "/api/tv/watchlist", method: "POST", body: { tvShowId: 8, rating: 2 } });
  });
  it("updates the existing row for a seen-not-rated title", () => {
    expect(rateCall(own, 1)).toEqual({ url: "/api/watchlist/e9", method: "PATCH", body: { rating: 1 } });
  });
  it("queues without rating", () => {
    expect(queueCall(base).body).toEqual({ movieId: 5, inQueue: true });
    expect(queueCall(own)).toMatchObject({ method: "PATCH", body: { inQueue: true } });
  });
  it("skip sends the title, never a user id", () => {
    expect(skipCall(show)).toEqual({ url: "/api/rate/skip", method: "POST", body: { mediaType: "tv", tmdbId: 8 } });
  });
});

describe("undoCall", () => {
  const done = (over: Partial<DoneAction>): DoneAction => ({ item: base, kind: "rated", entryId: null, ...over });
  it("removes a newly created rated row", () => {
    expect(undoCall(done({ entryId: "n1" }))).toEqual({ url: "/api/watchlist/n1", method: "PATCH", body: { seen: false, rating: null } });
  });
  it("only clears the rating on a row that existed before", () => {
    expect(undoCall(done({ item: own, entryId: "e9" }))).toMatchObject({ url: "/api/watchlist/e9", body: { rating: null } });
  });
  it("lifts a skip, and un-queues", () => {
    expect(undoCall(done({ kind: "skipped" }))).toEqual({ url: "/api/rate/skip", method: "DELETE", body: { mediaType: "movie", tmdbId: 5 } });
    expect(undoCall(done({ kind: "queued", entryId: "n2" }))).toMatchObject({ url: "/api/watchlist/n2", body: { inQueue: false } });
  });
  it("has nothing to undo when the create never returned an id", () => {
    expect(undoCall(done({}))).toBeNull();
  });
});

describe("counterText", () => {
  it("follows the design: prompt, progress, then just the count", () => {
    expect(counterText(0, 10)).toEqual({ strong: null, rest: "Rate 10 for better picks" });
    expect(counterText(3, 10)).toEqual({ strong: "3 rated", rest: " · 7 more for better picks" });
    expect(counterText(12, 10)).toEqual({ strong: "12 rated", rest: "" });
  });
});

describe("keyboard", () => {
  it("maps 1/2/3, space, q, u and ignores the rest", () => {
    expect(keyAction("2")).toEqual({ action: "rate", rating: 2 });
    expect(keyAction(" ")).toEqual({ action: "skip" });
    expect(keyAction("Q")).toEqual({ action: "queue" });
    expect(keyAction("u")).toEqual({ action: "undo" });
    expect(keyAction("4")).toBeNull();
    expect(keyAction("Enter")).toBeNull();
  });
  it("ignores typing targets", () => {
    expect(isTypingTarget({ tagName: "input" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("metaLine", () => {
  it("is year · type, and copes with no year", () => {
    expect(metaLine(base)).toBe("1995 · Movie");
    expect(metaLine({ ...show, year: null })).toBe("TV");
  });
});
