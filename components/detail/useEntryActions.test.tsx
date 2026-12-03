// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

// Vitest has no "@/" alias, so map the hook's imports by hand.
vi.mock("@/lib/detailRating", () => import("../../lib/detailRating"));
const toastError = vi.fn();
vi.mock("react-hot-toast", () => ({
  default: Object.assign(() => {}, { error: (msg: string) => toastError(msg), dismiss: () => {} }),
}));

import { useEntryActions } from "./useEntryActions";
import type { CardEntry } from "../../lib/detailRating";

function entry(over: Partial<CardEntry> = {}): CardEntry {
  return { id: "e1", rating: null, inQueue: false, seen: false, notForMe: false, watching: false, review: null, ...over };
}

/** A server that answers every write with a 500. */
function failingFetch() {
  const fetchMock = vi.fn(async () => new Response("boom", { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  toastError.mockReset();
});

describe("useEntryActions rolls back a failed save", () => {
  it("rating: shows the new rating at once, then goes back to the saved row; the caller's catch toasts", async () => {
    const fetchMock = failingFetch();
    const initial = entry({ inQueue: true });
    const { result } = renderHook(() => useEntryActions({ kind: "movie", titleId: 7, initial }));

    let saving!: Promise<void>;
    act(() => {
      saving = result.current.rate(2);
    });
    expect(result.current.entry).toMatchObject({ rating: 2, seen: true, inQueue: true }); // optimistic

    // The poster strip and DetailRating show the error when rate() rejects.
    await act(async () => {
      await saving.catch(() => toastError("Couldn't save your rating"));
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.current.entry).toEqual(initial);
    expect(toastError).toHaveBeenCalledWith("Couldn't save your rating");
  });

  it("watchlist: shows it added at once, then goes back to the saved row and toasts", async () => {
    const fetchMock = failingFetch();
    const initial = entry({ rating: 3, seen: true });
    const { result } = renderHook(() => useEntryActions({ kind: "tv", titleId: 9, initial }));

    act(() => {
      void result.current.setQueue(true);
    });
    expect(result.current.entry).toMatchObject({ inQueue: true, rating: 3 }); // optimistic

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Couldn't add it to your watchlist"));
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.current.entry).toEqual(initial);
  });

  it("watchlist on an unlisted title: goes back to no row", async () => {
    failingFetch();
    const { result } = renderHook(() => useEntryActions({ kind: "movie", titleId: 7, initial: null }));
    act(() => {
      void result.current.setQueue(true);
    });
    expect(result.current.entry).toMatchObject({ inQueue: true });
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Couldn't add it to your watchlist"));
    expect(result.current.entry).toBeNull();
  });
});
