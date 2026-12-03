import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: { rateSkip: { upsert: vi.fn(), deleteMany: vi.fn() } },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/validation", () => import("../../../../lib/validation"));

import { DELETE, POST } from "./route";

const call = (fn: typeof POST, body: unknown) =>
  fn(new Request("http://localhost/api/rate/skip", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
});

describe("/api/rate/skip", () => {
  it("401 when signed out, and writes nothing", async () => {
    m.auth.mockResolvedValue(null);
    expect((await call(POST, { mediaType: "movie", tmdbId: 1 })).status).toBe(401);
    expect((await call(DELETE, { mediaType: "movie", tmdbId: 1 })).status).toBe(401);
    expect(m.prisma.rateSkip.upsert).not.toHaveBeenCalled();
    expect(m.prisma.rateSkip.deleteMany).not.toHaveBeenCalled();
  });

  it.each([
    ["bad media type", { mediaType: "book", tmdbId: 1 }],
    ["missing id", { mediaType: "tv" }],
    ["negative id", { mediaType: "tv", tmdbId: -4 }],
    ["string id", { mediaType: "tv", tmdbId: "7" }],
    ["not JSON", "nope"],
  ])("400 for %s", async (_n, body) => {
    expect((await call(POST, body)).status).toBe(400);
    expect((await call(DELETE, body)).status).toBe(400);
    expect(m.prisma.rateSkip.upsert).not.toHaveBeenCalled();
  });

  it("POST stores the skip for the session user only (ignores a userId in the body)", async () => {
    const res = await call(POST, { mediaType: "tv", tmdbId: 5, userId: "someone-else" });
    expect(res.status).toBe(204);
    const arg = m.prisma.rateSkip.upsert.mock.calls[0][0];
    expect(arg.create).toEqual({ userId: "u1", mediaType: "TV", tmdbId: 5 });
  });

  it("DELETE undoes it, scoped to the session user", async () => {
    const res = await call(DELETE, { mediaType: "movie", tmdbId: 9, userId: "someone-else" });
    expect(res.status).toBe(204);
    expect(m.prisma.rateSkip.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", mediaType: "MOVIE", tmdbId: 9 } });
  });
});
