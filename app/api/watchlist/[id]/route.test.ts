import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: { watchlistEntry: { findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() } },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/validation", () => import("../../../../lib/validation"));
vi.mock("@/lib/entryState", () => import("../../../../lib/entryState"));
vi.mock("@/lib/listRequest", () => import("../../../../lib/listRequest"));

import { PATCH } from "./route";

const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/watchlist/e1", { method: "PATCH", body: JSON.stringify(body) }) as never, {
    params: Promise.resolve({ id: "e1" }),
  });

// A stored row, already backfilled: on the want list, not rated.
const row = (over: Record<string, unknown> = {}) => ({
  id: "e1", userId: "u1", status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, notForMe: false, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.watchlistEntry.findUnique.mockResolvedValue(row());
  m.prisma.watchlistEntry.update.mockResolvedValue({ id: "e1" });
});

describe("PATCH /api/watchlist/[id] validation", () => {
  it.each([
    ["rating 999", { rating: 999 }, "rating"],
    ["rating 0", { rating: 0 }, "rating"],
    ["1 MB review", { review: "a".repeat(1_000_000) }, "review"],
    ["unknown status", { status: "BOGUS" }, "status"],
    ["long platform", { platform: "a".repeat(51) }, "platform"],
  ])("returns 400 for %s", async (_n, body, field) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(field);
    expect(m.prisma.watchlistEntry.update).not.toHaveBeenCalled();
  });

  it("clears a rating with null and only updates the fields sent (plus the flags and status)", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "WATCHED", rating: 2, inQueue: false, seen: true }));
    const res = await patch({ rating: null, review: "Great" });
    expect(res.status).toBe(200);
    expect(m.prisma.watchlistEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { rating: null, review: "Great", status: "WATCHED", inQueue: false, seen: true, notForMe: false },
      })
    );
  });

  it("leaves status and flags alone when neither status nor rating is sent", async () => {
    await patch({ review: "Great" });
    const { where, data } = m.prisma.watchlistEntry.update.mock.calls[0][0];
    expect(data).toEqual({ review: "Great" });
    expect(where).toEqual({ id: "e1", userId: "u1" });
  });

  it("rating a want-list title keeps it on the want list, now seen", async () => {
    await patch({ rating: 3 });
    const data = m.prisma.watchlistEntry.update.mock.calls[0][0].data;
    expect(data).toEqual({ rating: 3, status: "WANT_TO_WATCH", inQueue: true, seen: true, notForMe: false, watchedAt: expect.any(Date) });
  });

  it("rating a not-interested title keeps it not interested, as before", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "NOT_INTERESTED", inQueue: false, notForMe: true }));
    await patch({ rating: 2 });
    expect(m.prisma.watchlistEntry.update.mock.calls[0][0].data).toMatchObject({ status: "NOT_INTERESTED", rating: 2, notForMe: true });
  });

  it("derives flags from status on a row not backfilled yet", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "WATCHED", rating: 1, inQueue: false, seen: false }));
    await patch({ status: "WANT_TO_WATCH" });
    const data = m.prisma.watchlistEntry.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: "WANT_TO_WATCH", rating: 1, inQueue: true, seen: true, notForMe: false, watchedAt: null });
  });

  it("only writes if the row is unchanged since it was read, and retries once it has changed", async () => {
    m.prisma.watchlistEntry.findUnique
      .mockResolvedValueOnce(row())
      .mockResolvedValueOnce(row({ status: "WATCHED", inQueue: false, seen: true }));
    m.prisma.watchlistEntry.update
      .mockRejectedValueOnce(Object.assign(new Error("not found"), { code: "P2025" }))
      .mockResolvedValueOnce({ id: "e1" });
    const res = await patch({ rating: 3 });
    expect(res.status).toBe(200);
    const [first, second] = m.prisma.watchlistEntry.update.mock.calls.map((c) => c[0]);
    expect(first.where).toEqual({ id: "e1", userId: "u1", status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, notForMe: false });
    // Second try is computed from the fresh row: it was marked watched meanwhile, and stays so
    expect(second.data).toMatchObject({ status: "WATCHED", rating: 3 });
  });

  it("gives up with 409 when the row keeps changing", async () => {
    m.prisma.watchlistEntry.update.mockRejectedValue(Object.assign(new Error("not found"), { code: "P2025" }));
    const res = await patch({ rating: 3 });
    expect(res.status).toBe(409);
    expect(m.prisma.watchlistEntry.update).toHaveBeenCalledTimes(3);
  });

  it("returns 404 for another user's row", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ userId: "someone-else" }));
    const res = await patch({ rating: 3 });
    expect(res.status).toBe(404);
    expect(m.prisma.watchlistEntry.update).not.toHaveBeenCalled();
  });

  it("sets watchedAt when marking WATCHED", async () => {
    await patch({ status: "WATCHED" });
    const data = m.prisma.watchlistEntry.update.mock.calls[0][0].data;
    expect(data.status).toBe("WATCHED");
    expect(data.watchedAt).toBeInstanceOf(Date);
  });
});

describe("PATCH /api/watchlist/[id] new fields", () => {
  it("rates and queues at once: seen, still queued, status WANT_TO_WATCH", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "WATCHED", inQueue: false, seen: true }));
    await patch({ rating: 3, inQueue: true });
    const data = m.prisma.watchlistEntry.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ rating: 3, status: "WANT_TO_WATCH", inQueue: true, seen: true, notForMe: false });
    expect(data).not.toHaveProperty("watchedAt"); // already seen
  });

  it("marking seen sets watchedAt, un-marking clears it", async () => {
    await patch({ seen: true, inQueue: false });
    expect(m.prisma.watchlistEntry.update.mock.calls[0][0].data).toMatchObject({ status: "WATCHED", seen: true, inQueue: false });
    expect(m.prisma.watchlistEntry.update.mock.calls[0][0].data.watchedAt).toBeInstanceOf(Date);

    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "WATCHED", inQueue: false, seen: true }));
    await patch({ seen: false, inQueue: true });
    expect(m.prisma.watchlistEntry.update.mock.calls[1][0].data).toMatchObject({ status: "WANT_TO_WATCH", seen: false, watchedAt: null });
  });

  it("taking an unseen title off the queue deletes the row (guarded by the state it was read in)", async () => {
    m.prisma.watchlistEntry.deleteMany.mockResolvedValue({ count: 1 });
    const res = await patch({ inQueue: false, review: "ignored" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(m.prisma.watchlistEntry.deleteMany).toHaveBeenCalledWith({
      where: { id: "e1", userId: "u1", status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, notForMe: false },
    });
    expect(m.prisma.watchlistEntry.update).not.toHaveBeenCalled();
  });

  it("retries the delete when the row changed meanwhile", async () => {
    m.prisma.watchlistEntry.deleteMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const res = await patch({ inQueue: false });
    expect(await res.json()).toEqual({ deleted: true });
    expect(m.prisma.watchlistEntry.deleteMany).toHaveBeenCalledTimes(2);
  });

  it("taking a seen title off the queue keeps it, as watched", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ rating: 2, seen: true }));
    await patch({ inQueue: false });
    expect(m.prisma.watchlistEntry.update.mock.calls[0][0].data).toMatchObject({ status: "WATCHED", rating: 2, inQueue: false, seen: true });
  });

  it("rejects non-boolean flags and ratings above 3", async () => {
    for (const body of [{ inQueue: 1 }, { seen: "true" }, { notForMe: null }, { rating: 4 }]) {
      expect((await patch(body)).status).toBe(400);
    }
    expect(m.prisma.watchlistEntry.update).not.toHaveBeenCalled();
  });

  it("returns the flags on the entry", async () => {
    m.prisma.watchlistEntry.update.mockResolvedValue({ id: "e1", status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false });
    expect((await (await patch({ rating: 3 })).json()).entry).toMatchObject({ inQueue: true, seen: true, notForMe: false });
  });
});

describe("PATCH /api/watchlist/[id] watchedAt", () => {
  it("rating a queued, unseen title sets watchedAt (it becomes seen) and keeps it queued", async () => {
    await patch({ rating: 3 });
    const data = m.prisma.watchlistEntry.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ rating: 3, seen: true, inQueue: true });
    expect(data.watchedAt).toBeInstanceOf(Date);
  });

  it("rating an already-seen title leaves watchedAt alone", async () => {
    m.prisma.watchlistEntry.findUnique.mockResolvedValue(row({ status: "WATCHED", inQueue: false, seen: true }));
    await patch({ rating: 3 });
    expect(m.prisma.watchlistEntry.update.mock.calls[0][0].data).not.toHaveProperty("watchedAt");
  });
});

