import { describe, expect, it } from "vitest";
import {
  buildNoteRequest,
  buildNotForMeRequest,
  buildQueueRequest,
  buildRateRequest,
  buildRevertRequest,
  cleanNote,
  nextRating,
  normalizeRating,
  offerUnqueue,
  optimisticQueue,
  optimisticRate,
  readWriteResult,
  removedMessage,
  toCardEntry,
  type CardEntry,
} from "./detailRating";

function entry(over: Partial<CardEntry> = {}): CardEntry {
  return {
    id: "e1",
    rating: null,
    inQueue: false,
    seen: false,
    notForMe: false,
    watching: false,
    review: null,
    ...over,
  };
}

describe("normalizeRating", () => {
  it("keeps 1–3 and maps everything else to 0", () => {
    expect([1, 2, 3].map(normalizeRating)).toEqual([1, 2, 3]);
    expect([0, 4, -1, 2.5, null, undefined].map(normalizeRating)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("nextRating", () => {
  it("clears when the selected thumb is tapped again", () => {
    expect(nextRating(2, 2)).toBe(0);
  });
  it("switches or sets otherwise", () => {
    expect(nextRating(2, 3)).toBe(3);
    expect(nextRating(0, 1)).toBe(1);
  });
});

describe("buildRateRequest", () => {
  it("PATCHes only the rating on an existing movie row, so a queued title stays queued", () => {
    expect(buildRateRequest("movie", 5, "abc", 3)).toEqual({
      url: "/api/watchlist/abc",
      method: "PATCH",
      body: { rating: 3 },
    });
  });
  it("clears with null on an existing TV entry", () => {
    expect(buildRateRequest("tv", 9, "t1", 0)).toEqual({
      url: "/api/tv/watchlist/t1",
      method: "PATCH",
      body: { rating: null },
    });
  });
  it("adds an unlisted movie as rated, not queued (no status, no inQueue)", () => {
    expect(buildRateRequest("movie", 5, null, 2)).toEqual({
      url: "/api/watchlist",
      method: "POST",
      body: { movieId: 5, rating: 2 },
    });
  });
  it("adds an unlisted TV show as rated, not queued", () => {
    expect(buildRateRequest("tv", 9, null, 1)).toEqual({
      url: "/api/tv/watchlist",
      method: "POST",
      body: { tvShowId: 9, rating: 1 },
    });
  });
  it("does nothing when clearing a rating on an unlisted title", () => {
    expect(buildRateRequest("movie", 5, null, 0)).toBeNull();
  });
  it("escapes the entry id in the URL", () => {
    expect(buildRateRequest("movie", 5, "a/b", 1)?.url).toBe("/api/watchlist/a%2Fb");
  });
});

describe("buildQueueRequest", () => {
  it("PATCHes inQueue on an existing row, both ways", () => {
    expect(buildQueueRequest("movie", 5, "e1", true)).toEqual({ url: "/api/watchlist/e1", method: "PATCH", body: { inQueue: true } });
    expect(buildQueueRequest("tv", 9, "t1", false)).toEqual({ url: "/api/tv/watchlist/t1", method: "PATCH", body: { inQueue: false } });
  });
  it("POSTs an unlisted title onto the queue", () => {
    expect(buildQueueRequest("movie", 5, null, true)).toEqual({ url: "/api/watchlist", method: "POST", body: { movieId: 5, inQueue: true } });
    expect(buildQueueRequest("tv", 9, null, true)).toEqual({ url: "/api/tv/watchlist", method: "POST", body: { tvShowId: 9, inQueue: true } });
  });
  it("has nothing to do when unqueueing an unlisted title", () => {
    expect(buildQueueRequest("movie", 5, null, false)).toBeNull();
  });
});

describe("buildNotForMeRequest", () => {
  it("PATCHes the flag on an existing row", () => {
    expect(buildNotForMeRequest("movie", 5, "e1", true)).toEqual({ url: "/api/watchlist/e1", method: "PATCH", body: { notForMe: true } });
  });
  it("POSTs an unlisted title as not for me", () => {
    expect(buildNotForMeRequest("tv", 9, null, true)).toEqual({ url: "/api/tv/watchlist", method: "POST", body: { tvShowId: 9, notForMe: true } });
  });
  it("has nothing to do when clearing it on an unlisted title", () => {
    expect(buildNotForMeRequest("tv", 9, null, false)).toBeNull();
  });
});

describe("notes", () => {
  it("cleanNote trims and turns blank into null", () => {
    expect(cleanNote("  hi ")).toBe("hi");
    expect(cleanNote("   ")).toBeNull();
    expect(cleanNote(undefined)).toBeNull();
  });
  it("saves or clears the note on an existing row", () => {
    expect(buildNoteRequest("movie", 5, "e1", " good ")).toEqual({ url: "/api/watchlist/e1", method: "PATCH", body: { review: "good" } });
    expect(buildNoteRequest("movie", 5, "e1", "")).toEqual({ url: "/api/watchlist/e1", method: "PATCH", body: { review: null } });
  });
  it("queues an unlisted title so the note has a row", () => {
    expect(buildNoteRequest("tv", 9, null, "for Laura")).toEqual({
      url: "/api/tv/watchlist",
      method: "POST",
      body: { tvShowId: 9, inQueue: true, review: "for Laura" },
    });
  });
  it("has nothing to do for an empty note on an unlisted title", () => {
    expect(buildNoteRequest("movie", 5, null, "  ")).toBeNull();
  });
});

describe("buildRevertRequest", () => {
  it("deletes the row a change created on an unlisted title", () => {
    expect(buildRevertRequest("movie", 5, null, "new1")).toEqual({ url: "/api/watchlist/new1", method: "DELETE" });
    expect(buildRevertRequest("movie", 5, null, null)).toBeNull();
  });
  it("puts the queue and not-for-me flags back on a row that still exists", () => {
    const before = entry({ inQueue: true, seen: true, rating: 2 });
    expect(buildRevertRequest("movie", 5, before, "e1")).toEqual({
      url: "/api/watchlist/e1",
      method: "PATCH",
      body: { inQueue: true, notForMe: false },
    });
  });
  it("restores TV watching too", () => {
    const before = entry({ inQueue: true, watching: true });
    expect(buildRevertRequest("tv", 9, before, "t1")?.body).toEqual({ inQueue: true, notForMe: false, watching: true });
  });
  it("re-creates a deleted row with its note", () => {
    const before = entry({ inQueue: true, review: "from Sam" });
    expect(buildRevertRequest("movie", 5, before, null)).toEqual({
      url: "/api/watchlist",
      method: "POST",
      body: { movieId: 5, inQueue: true, notForMe: false, seen: false, review: "from Sam" },
    });
  });
  it("re-creates a deleted TV row with its progress", () => {
    const before = entry({ inQueue: true, watching: true, currentSeason: 2, currentEpisode: 4 });
    expect(buildRevertRequest("tv", 9, before, null)?.body).toEqual({
      tvShowId: 9,
      inQueue: true,
      notForMe: false,
      watching: true,
      seen: false,
      currentSeason: 2,
      currentEpisode: 4,
    });
  });
});

describe("offerUnqueue", () => {
  it("offers only when a queued, unrated title gets its first rating", () => {
    expect(offerUnqueue(entry({ inQueue: true }), 3)).toBe(true);
  });
  it("doesn't offer when the rating changes or is cleared", () => {
    expect(offerUnqueue(entry({ inQueue: true, seen: true, rating: 2 }), 3)).toBe(false);
    expect(offerUnqueue(entry({ inQueue: true, seen: true, rating: 2 }), 0)).toBe(false);
  });
  it("doesn't offer for unqueued or unlisted titles", () => {
    expect(offerUnqueue(entry({ seen: true }), 3)).toBe(false);
    expect(offerUnqueue(null, 3)).toBe(false);
  });
});

describe("removedMessage", () => {
  it("mentions the note when one goes with the row", () => {
    expect(removedMessage(entry({ review: "x" }))).toBe("Removed from your watchlist, with your note");
    expect(removedMessage(entry({ review: "  " }))).toBe("Removed from your watchlist");
    expect(removedMessage(null)).toBe("Removed from your watchlist");
  });
});

describe("toCardEntry", () => {
  it("uses the flags the API returns", () => {
    expect(
      toCardEntry("movie", { id: "e1", status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, review: "n" })
    ).toEqual({ id: "e1", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false, review: "n" });
  });
  it("derives flags from status when they're missing", () => {
    expect(toCardEntry("tv", { id: "t1", status: "WATCHING", rating: null, currentSeason: 2, currentEpisode: 3 })).toEqual({
      id: "t1",
      rating: null,
      inQueue: true,
      seen: false,
      notForMe: false,
      watching: true,
      review: null,
      currentSeason: 2,
      currentEpisode: 3,
    });
  });
  it("rejects anything without an id and status", () => {
    expect(toCardEntry("movie", null)).toBeNull();
    expect(toCardEntry("movie", { id: 1, status: "WATCHED" })).toBeNull();
    expect(toCardEntry("movie", { id: "x" })).toBeNull();
  });
});

describe("readWriteResult", () => {
  it("reads the updated row", () => {
    expect(readWriteResult("movie", { entry: { id: "e1", status: "WATCHED", rating: 1, seen: true } })?.rating).toBe(1);
  });
  it("reads a deletion as null", () => {
    expect(readWriteResult("movie", { deleted: true })).toBeNull();
  });
  it("throws on anything else", () => {
    expect(() => readWriteResult("movie", { error: "x" })).toThrow();
    expect(() => readWriteResult("movie", null)).toThrow();
  });
});

describe("optimisticRate / optimisticQueue (what a tap shows at once)", () => {
  it("a rating on an unlisted title marks it seen, not on the watchlist", () => {
    expect(optimisticRate(null, 2)).toMatchObject({ rating: 2, seen: true, inQueue: false });
    expect(buildRateRequest("movie", 7, null, 2)).toEqual({ url: "/api/watchlist", method: "POST", body: { movieId: 7, rating: 2 } });
  });
  it("a rating never takes a title off the watchlist", () => {
    expect(optimisticRate(entry({ inQueue: true }), 3)).toMatchObject({ rating: 3, inQueue: true, seen: true });
  });
  it("clearing a rating keeps the row otherwise; on nothing it stays nothing", () => {
    expect(optimisticRate(entry({ rating: 2, seen: true, inQueue: true }), 0)).toMatchObject({ rating: null, inQueue: true, seen: true });
    expect(optimisticRate(null, 0)).toBeNull();
  });
  it("adding to the watchlist keeps the rating and clears not-for-me", () => {
    expect(optimisticQueue(entry({ rating: 3, seen: true, notForMe: true }), true)).toMatchObject({ inQueue: true, rating: 3, notForMe: false });
    expect(optimisticQueue(null, true)).toMatchObject({ inQueue: true, rating: null });
  });
  it("taking an unseen title off the watchlist removes the row; a seen one keeps it", () => {
    expect(optimisticQueue(entry({ inQueue: true }), false)).toBeNull();
    expect(optimisticQueue(entry({ inQueue: true, seen: true, rating: 2 }), false)).toMatchObject({ inQueue: false, rating: 2 });
  });
});
