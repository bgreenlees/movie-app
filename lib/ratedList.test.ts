import { describe, expect, it } from "vitest";
import { filterRating, groupRated, ratedPills, ratedView, ratingIcon, ratingLabel, rewatchChip } from "./ratedList";

const e = (id: number, rating: number | null) => ({ id, rating });
const sample = [e(1, 2), e(2, null), e(3, 3), e(4, 1), e(5, 3), e(6, 0), e(7, 5)];

describe("ratingIcon / ratingLabel / rewatchChip", () => {
  it("maps 1–3 and nothing else", () => {
    expect(ratingIcon(3)).toBe("♥");
    expect(ratingIcon(2)).toBe("👍");
    expect(ratingIcon(1)).toBe("👎");
    expect(ratingIcon(null)).toBeNull();
    expect(ratingIcon(0)).toBeNull();
    expect(ratingIcon(5)).toBeNull();
    expect(ratingLabel(3)).toBe("Love");
    expect(ratingLabel(undefined)).toBeNull();
  });
  it("rewatch chip only for a rated title", () => {
    expect(rewatchChip(3)).toBe("Rewatch");
    expect(rewatchChip(1)).toBe("Rewatch");
    expect(rewatchChip(null)).toBeNull();
  });
});

describe("groupRated", () => {
  it("splits by rating, keeping order; out-of-range counts as not rated", () => {
    const g = groupRated(sample);
    expect(g.love.map((x) => x.id)).toEqual([3, 5]);
    expect(g.like.map((x) => x.id)).toEqual([1]);
    expect(g.dislike.map((x) => x.id)).toEqual([4]);
    expect(g.unrated.map((x) => x.id)).toEqual([2, 6, 7]);
  });
});

describe("ratedView", () => {
  it("All: ♥, 👍, 👎, then seen-not-rated", () => {
    const v = ratedView(sample, "all");
    expect(v.rated.map((x) => x.id)).toEqual([3, 5, 1, 4]);
    expect(v.unrated.map((x) => x.id)).toEqual([2, 6, 7]);
  });
  it("a rating filter shows only that group", () => {
    expect(ratedView(sample, "love")).toEqual({ rated: [e(3, 3), e(5, 3)], unrated: [] });
    expect(ratedView(sample, "dislike").rated).toEqual([e(4, 1)]);
  });
  it("Not rated shows only the unrated part", () => {
    const v = ratedView(sample, "unrated");
    expect(v.rated).toEqual([]);
    expect(v.unrated).toHaveLength(3);
  });
});

describe("ratedPills", () => {
  it("counts each group and hides empty ones except All", () => {
    const pills = ratedPills([e(1, 3), e(2, null)]);
    expect(pills.map((p) => [p.filter, p.count])).toEqual([
      ["all", 2],
      ["love", 1],
      ["unrated", 1],
    ]);
  });
  it("keeps All when empty", () => {
    expect(ratedPills([])).toEqual([{ filter: "all", label: "All", count: 0 }]);
  });
});

describe("filterRating", () => {
  it("maps each rating pill to its 1–3 value (the pill draws that icon, no emoji in the label)", () => {
    expect([filterRating("love"), filterRating("like"), filterRating("dislike"), filterRating("all")]).toEqual([3, 2, 1, null]);
    expect(ratedPills([{ rating: 3 }]).map((p) => p.label)).toEqual(["All", "Loved"]);
  });
});
