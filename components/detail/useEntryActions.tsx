"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  buildNoteRequest,
  buildNotForMeRequest,
  buildQueueRequest,
  buildRateRequest,
  buildRevertRequest,
  cleanNote,
  offerUnqueue,
  optimisticQueue,
  optimisticRate,
  readWriteResult,
  removedMessage,
  type CardEntry,
  type RateKind,
  type RateRequest,
} from "@/lib/detailRating";

interface Options {
  kind: RateKind;
  titleId: number;
  /** My row for this title when the card opened (null: not on a list). */
  initial: CardEntry | null;
  /** Called with the saved row (null: removed) after each successful write. */
  onSaved?: (entry: CardEntry | null) => void;
}

const BLANK: CardEntry = {
  id: "",
  rating: null,
  inQueue: false,
  seen: false,
  notForMe: false,
  watching: false,
  review: null,
};

/** A toast with one action button (Undo, Remove from watchlist). 6 seconds. */
function actionToast(message: string, label: string, onAction: () => void) {
  toast(
    (t) => (
      <span className="flex items-center gap-3">
        <span>{message}</span>
        <button
          type="button"
          className="-my-2 inline-flex h-11 shrink-0 items-center font-bold text-accent"
          onClick={() => {
            toast.dismiss(t.id);
            onAction();
          }}
        >
          {label}
        </button>
      </span>
    ),
    { duration: 6000 }
  );
}

/**
 * Rate, watchlist, "not for me" and note for one title, shared by the poster strip, the poster
 * card and the detail page (docs/design/218-rate-or-queue/spec.md §3–§4,
 * docs/design/237-poster-actions/spec.md §5).
 *
 * Every tap shows at once (optimistic). Writes run one at a time, each built from the last row
 * the server confirmed, so quick taps on an unlisted title can't create it twice. If a write
 * fails, the display goes back to the confirmed row.
 */
export function useEntryActions({ kind, titleId, initial, onSaved }: Options) {
  const [entry, setEntry] = useState<CardEntry | null>(initial);
  const confirmed = useRef<CardEntry | null>(initial);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  const run = useCallback(
    (
      optimistic: (shown: CardEntry | null) => CardEntry | null,
      build: (current: CardEntry | null) => RateRequest | null,
      after?: (before: CardEntry | null, result: CardEntry | null) => void
    ): Promise<void> => {
      setEntry(optimistic);
      pending.current += 1;
      const job = chain.current.then(async () => {
        const before = confirmed.current;
        try {
          const req = build(before);
          if (!req) return;
          const res = await fetch(req.url, {
            method: req.method,
            ...(req.body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(req.body) }),
          });
          if (!res.ok) throw new Error(`Request failed: ${res.status}`);
          const result = req.method === "DELETE" ? null : readWriteResult(kind, await res.json());
          confirmed.current = result;
          onSavedRef.current?.(result);
          after?.(before, result);
        } catch (err) {
          // Show the last confirmed row; later queued writes start from it too.
          setEntry(confirmed.current);
          throw err;
        } finally {
          pending.current -= 1;
          if (pending.current === 0) setEntry(confirmed.current);
        }
      });
      // Keep the chain alive after a failure; the caller gets the failure from `job`.
      chain.current = job.catch(() => {});
      return job;
    },
    [kind]
  );

  /** Puts the row back as it was before a watchlist / not-for-me change (the toasts' Undo). */
  const revert = useCallback(
    (before: CardEntry | null) =>
      run(
        () => before,
        (current) => buildRevertRequest(kind, titleId, before, current?.id ?? null)
      ).catch(() => toast.error("Couldn't undo")),
    [run, kind, titleId]
  );

  const setQueue = useCallback(
    (on: boolean) =>
      run(
        (e) => optimisticQueue(e, on),
        (current) => buildQueueRequest(kind, titleId, current?.id || null, on),
        (before, result) => {
          // Every change says what happened, with Undo (spec §5 Behaviour). Taking an unseen
          // title off deletes its row and its note, so the message mentions the note.
          if (on && !before?.inQueue && result?.inQueue) {
            actionToast("Added to your watchlist", "Undo", () => revert(before));
          } else if (!on && before?.inQueue) {
            actionToast(result ? removedMessage(null) : removedMessage(before), "Undo", () => revert(before));
          }
        }
      ).catch(() => toast.error(on ? "Couldn't add it to your watchlist" : "Couldn't remove it from your watchlist")),
    [run, kind, titleId, revert]
  );

  /** Resolves when saved; rejects on failure (DetailRating shows the error). */
  const rate = useCallback(
    (rating: number) =>
      run(
        (e) => optimisticRate(e, rating),
        (current) => buildRateRequest(kind, titleId, current?.id || null, rating),
        (before, result) => {
          if (offerUnqueue(before, rating) && result?.inQueue) {
            actionToast("Saved. Watched it?", "Remove from watchlist", () => {
              setQueue(false);
            });
          }
        }
      ),
    [run, kind, titleId, setQueue]
  );

  const setNotForMe = useCallback(
    (on: boolean) =>
      run(
        (e) => {
          if (on) return { ...(e ?? BLANK), notForMe: true, inQueue: false, watching: false };
          if (!e) return null;
          const next = { ...e, notForMe: false };
          return next.seen || next.inQueue ? next : null;
        },
        (current) => buildNotForMeRequest(kind, titleId, current?.id || null, on),
        (before) => {
          if (on) actionToast("Hidden from your picks", "Undo", () => revert(before));
        }
      ).catch(() => toast.error("Couldn't save that")),
    [run, kind, titleId, revert]
  );

  /** Resolves when saved; rejects on failure (the note line shows it). */
  const saveNote = useCallback(
    (note: string) =>
      run(
        (e) => {
          const n = cleanNote(note);
          if (e) return { ...e, review: n };
          return n ? { ...BLANK, inQueue: true, review: n } : null;
        },
        (current) => buildNoteRequest(kind, titleId, current?.id || null, note)
      ),
    [run, kind, titleId]
  );

  return { entry, rate, setQueue, setNotForMe, saveNote };
}
