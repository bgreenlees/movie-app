import { describe, expect, it } from "vitest";
import { emptyState } from "./entryState";
import { hasFlags, parseFlags, parseList, resolveChange, withFlags } from "./listRequest";

describe("parseFlags", () => {
  it("takes real booleans only", () => {
    expect(parseFlags("tv", { inQueue: true, seen: false, watching: true })).toEqual({
      ok: true,
      value: { inQueue: true, seen: false, watching: true },
    });
    for (const v of [1, "true", null, {}]) expect(parseFlags("movie", { inQueue: v }).ok).toBe(false);
  });
  it("names the field and ignores `watching` for movies", () => {
    expect(parseFlags("movie", { seen: "x" })).toMatchObject({ error: expect.stringContaining("seen") });
    expect(parseFlags("movie", { watching: true })).toEqual({ ok: true, value: {} });
  });
  it("hasFlags", () => {
    expect(hasFlags({})).toBe(false);
    expect(hasFlags({ seen: false })).toBe(true);
  });
});

describe("parseList", () => {
  it("accepts the fixed set; watching is TV only", () => {
    expect(parseList("movie", null)).toEqual({ ok: true, value: null });
    expect(parseList("movie", "rated")).toEqual({ ok: true, value: "rated" });
    expect(parseList("tv", "watching").ok).toBe(true);
    expect(parseList("movie", "watching").ok).toBe(false);
    expect(parseList("tv", "{ $ne: 1 }").ok).toBe(false);
  });
});

describe("resolveChange", () => {
  it("old requests keep old results: rating a not-interested row leaves it not interested", () => {
    const cur = { ...emptyState(), notForMe: true };
    expect(resolveChange("movie", cur, "NOT_INTERESTED", { rating: 3, flags: {} })).toMatchObject({ notForMe: true, rating: 3 });
  });
  it("flag requests use the §3 rules: rating clears not-for-me, off-queue unseen deletes", () => {
    const cur = { ...emptyState(), notForMe: true };
    expect(resolveChange("movie", cur, "NOT_INTERESTED", { rating: 3, flags: { inQueue: true } })).toMatchObject({
      notForMe: false, inQueue: true, seen: true, rating: 3,
    });
    expect(resolveChange("movie", { ...emptyState(), inQueue: true }, "WANT_TO_WATCH", { flags: { inQueue: false } })).toBe("delete");
  });
  it("a status sent with flags is applied first, and the flags win", () => {
    expect(resolveChange("movie", emptyState(), "WANT_TO_WATCH", { status: "WANT_TO_WATCH", flags: { inQueue: false, seen: true } })).toMatchObject({
      inQueue: false, seen: true,
    });
  });
});

describe("withFlags", () => {
  it("adds flags, derived for rows not backfilled; `watching` only for TV", () => {
    const row = { status: "WATCHED", rating: null, inQueue: false, seen: false, notForMe: false };
    expect(withFlags("movie", row)).toEqual({ ...row, seen: true });
    expect(withFlags("tv", { ...row, status: "WATCHING", watching: false })).toMatchObject({ inQueue: true, watching: true });
  });
});
