"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { RATINGS_TARGET } from "@/lib/pairPicks";
import {
  RATE_LABEL,
  counterText,
  isTypingTarget,
  keyAction,
  metaLine,
  queueCall,
  rateCall,
  skipCall,
  undoCall,
  type ApiCall,
  type DoneAction,
} from "@/lib/ratePage";
import type { RateItem } from "@/lib/rateQueue";
import { getPosterUrl } from "@/lib/tmdbImages";

type Phase = "loading" | "ready" | "error";
const PREFETCH_AT = 5;
const MAX_EMPTY_FETCHES = 3;

async function send(call: ApiCall): Promise<{ ok: boolean; entryId: string | null }> {
  try {
    const res = await fetch(call.url, {
      method: call.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(call.body),
    });
    if (!res.ok) return { ok: false, entryId: null };
    if (res.status === 204) return { ok: true, entryId: null };
    const data = (await res.json().catch(() => null)) as { entry?: { id?: string } } | null;
    return { ok: true, entryId: data?.entry?.id ?? null };
  } catch {
    return { ok: false, entryId: null };
  }
}

export default function RatePage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [queue, setQueue] = useState<RateItem[]>([]);
  const [exhausted, setExhausted] = useState(false);
  const [last, setLast] = useState<DoneAction | null>(null);
  const lastRef = useRef<DoneAction | null>(null);
  const [sessionRated, setSessionRated] = useState(0);

  const cursorRef = useRef<string | null>(null);
  const fetching = useRef(false);
  /** The save for the latest action; Undo waits for it so it knows the new row's id. */
  const pendingSave = useRef<Promise<unknown>>(Promise.resolve());
  const shown = useRef(new Set<string>()); // titles already put in the queue this session

  const loadMore = useCallback(async (first = false) => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      for (let attempt = 0; attempt < MAX_EMPTY_FETCHES; attempt++) {
        const qs = cursorRef.current ? `?cursor=${encodeURIComponent(cursorRef.current)}` : "";
        const res = await fetch(`/api/rate/queue${qs}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { items: RateItem[]; nextCursor: string | null };
        cursorRef.current = data.nextCursor;
        const fresh = data.items.filter((i) => {
          const key = `${i.mediaType}:${i.id}`;
          if (shown.current.has(key)) return false;
          shown.current.add(key);
          return true;
        });
        if (fresh.length > 0) setQueue((q) => [...q, ...fresh]);
        if (!data.nextCursor) {
          setExhausted(true);
          break;
        }
        if (fresh.length > 0) break;
      }
      if (first) setPhase("ready");
    } catch {
      if (first) setPhase("error");
      else toast.error("Couldn't load more titles");
    } finally {
      fetching.current = false;
    }
  }, []);

  useEffect(() => {
    void loadMore(true);
  }, [loadMore]);

  // Keep the next titles coming so there's never a spinner between them
  useEffect(() => {
    if (phase === "ready" && !exhausted && queue.length <= PREFETCH_AT) void loadMore();
  }, [phase, exhausted, queue.length, loadMore]);

  const current = queue[0] ?? null;
  const next = queue[1] ?? null;

  const announce = current ? `Next: ${current.title}, ${metaLine(current).replace(" · ", " ").toLowerCase()}` : "";

  // Preload the next poster
  useEffect(() => {
    const url = next ? getPosterUrl(next.posterPath) : null;
    if (!url) return;
    const img = new window.Image();
    img.src = url;
  }, [next]);

  const act = useCallback(
    async (kind: "rated" | "queued" | "skipped", rating?: 1 | 2 | 3) => {
      const item = queue[0];
      if (!item) return;
      const call = kind === "rated" ? rateCall(item, rating as 1 | 2 | 3) : kind === "queued" ? queueCall(item) : skipCall(item);
      // Optimistic: move on at once, put the title back if the save fails
      setQueue((q) => q.slice(1));
      const entryId = item.entryId ?? null;
      const done: DoneAction = { item, kind, rating, entryId };
      setLast(done);
      lastRef.current = done;
      if (kind === "rated") setSessionRated((n) => n + 1);
      const saving = send(call);
      pendingSave.current = saving;
      const res = await saving;
      if (!res.ok) {
        toast.error(`Couldn't save your ${kind === "rated" ? "rating" : kind === "queued" ? "queue" : "answer"} for ${item.title}`);
        setQueue((q) => [item, ...q]);
        setLast((l) => (l === done ? null : l));
        if (kind === "rated") setSessionRated((n) => Math.max(0, n - 1));
        return;
      }
      if (res.entryId) {
        done.entryId = res.entryId;
        setLast((l) => (l === done ? { ...done } : l));
      }
    },
    [queue],
  );

  const undo = useCallback(async () => {
    if (!last) return;
    await pendingSave.current; // the create may still be in flight
    const done = last.item === lastRef.current?.item ? lastRef.current : last;
    const call = undoCall(done);
    if (!call) return;
    setLast(null);
    setQueue((q) => [done.item, ...q]);
    if (done.kind === "rated") setSessionRated((n) => Math.max(0, n - 1));
    const res = await send(call);
    if (!res.ok) {
      toast.error(`Couldn't undo for ${done.item.title}`);
      setQueue((q) => q.filter((i) => i !== done.item));
      setLast(done);
      if (done.kind === "rated") setSessionRated((n) => n + 1);
    }
  }, [last]);

  // Keyboard shortcuts (1 / 2 / 3, Space, Q, U)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target as HTMLElement | null)) return;
      const a = keyAction(e.key);
      if (!a) return;
      e.preventDefault();
      if (a.action === "rate") void act("rated", a.rating);
      else if (a.action === "skip") void act("skipped");
      else if (a.action === "queue") void act("queued");
      else void undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, undo]);

  const counter = counterText(sessionRated, RATINGS_TARGET);
  const waiting = phase === "ready" && !current && !exhausted; // next page still loading

  return (
    <div className="mx-auto max-w-[920px] px-4 pb-[190px] pt-5 lg:px-8 lg:pb-10 lg:pt-10">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h1 className="text-h1 text-text">Rate</h1>
        <p aria-live="polite" className="text-meta text-muted">
          {counter.strong && <strong className="font-bold text-text">{counter.strong}</strong>}
          {counter.rest}
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {phase === "error" && (
        <ErrorState
          title="Couldn't load titles to rate"
          onRetry={() => {
            setPhase("loading");
            cursorRef.current = null;
            setExhausted(false);
            void loadMore(true);
          }}
        />
      )}

      {(phase === "loading" || waiting) && <RateLoading />}

      {phase === "ready" && !current && exhausted && (
        <EmptyState
          icon="✓"
          title="You've rated everything we can think of"
          body="Check back later. New titles show up as you watch more."
          action={{ label: "See your picks", href: "/what-to-watch" }}
        />
      )}

      {phase === "ready" && current && (
        <Card item={current} last={last} onAct={act} onUndo={undo} />
      )}
    </div>
  );
}

function Poster({ item, className }: { item: RateItem; className: string }) {
  const url = getPosterUrl(item.posterPath);
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-card bg-surface-2 shadow-pop ${className}`}>
      {url ? (
        <Image src={url} alt="" fill priority sizes="(max-width: 1024px) 220px, 280px" className="object-cover" draggable={false} />
      ) : (
        <span className="flex h-full w-full items-center justify-center p-4 text-center text-[15px] text-muted">{item.title}</span>
      )}
    </div>
  );
}

function Card({
  item,
  last,
  onAct,
  onUndo,
}: {
  item: RateItem;
  last: DoneAction | null;
  onAct: (kind: "rated" | "queued" | "skipped", rating?: 1 | 2 | 3) => void;
  onUndo: () => void;
}) {
  return (
    <div className="lg:grid lg:grid-cols-[280px_1fr] lg:gap-10">
      <Poster item={item} className="mx-auto w-[min(220px,52vw)] lg:mx-0 lg:w-[280px]" />
      <div className="mt-4 text-center lg:mt-0 lg:text-left">
        <p className="text-label uppercase text-accent-text">{item.reason}</p>
        <h2 className="mt-1 line-clamp-3 font-display text-[24px] font-bold leading-[1.15] text-text lg:text-display">{item.title}</h2>
        <p className="mt-1 text-meta text-muted">{metaLine(item)}</p>
        {item.overview && <p className="mt-3 hidden max-w-[560px] line-clamp-4 text-body text-muted lg:block">{item.overview}</p>}
        <div
          className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-bg px-4 pb-3 pt-2 text-left lg:static lg:mt-6 lg:max-w-[520px] lg:border-0 lg:bg-transparent lg:p-0"
        >
          <Controls item={item} last={last} onAct={onAct} onUndo={onUndo} />
        </div>
      </div>
    </div>
  );
}

function Controls({
  item,
  last,
  onAct,
  onUndo,
  disabled = false,
}: {
  item: RateItem;
  last: DoneAction | null;
  onAct: (kind: "rated" | "queued" | "skipped", rating?: 1 | 2 | 3) => void;
  onUndo: () => void;
  disabled?: boolean;
}) {
  const hint = "hidden rounded border border-border px-1.5 text-[11px] text-muted lg:inline";
  return (
    <>
      <div className="flex h-9 items-center justify-between text-meta text-muted lg:h-11">
        {last ? (
          <>
            <span className="truncate">
              ✓ {last.item.title}
              {last.kind === "rated" && last.rating ? ` · ${RATE_LABEL[last.rating].emoji}` : last.kind === "queued" ? " · queued" : " · skipped"}
            </span>
            <button type="button" onClick={onUndo} className="inline-flex h-11 cursor-pointer items-center gap-2 px-1 font-bold text-accent-text">
              Undo <kbd className={hint}>U</kbd>
            </button>
          </>
        ) : (
          <span />
        )}
      </div>
      <div role="group" aria-label={`Your rating for ${item.title}`} className="grid grid-cols-3 gap-2">
        {([1, 2, 3] as const).map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onAct("rated", r)}
            className="flex h-[60px] cursor-pointer flex-col items-center justify-center rounded-control border border-border bg-surface-2 transition-colors hover:bg-surface lg:h-16"
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              {RATE_LABEL[r].emoji}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
              {RATE_LABEL[r].label} <kbd className={hint}>{r}</kbd>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onAct("skipped")}
          className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control border border-border font-bold text-text hover:bg-surface-2"
        >
          Haven&apos;t seen <kbd className={hint}>Space</kbd>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onAct("queued")}
          aria-label="Queue it: haven't seen it, but want to"
          className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-border px-4 font-bold text-text hover:bg-surface-2"
        >
          + Queue <kbd className={hint}>Q</kbd>
        </button>
      </div>
    </>
  );
}

function RateLoading() {
  return (
    <div role="status" aria-busy="true" className="lg:grid lg:grid-cols-[280px_1fr] lg:gap-10">
      <span className="sr-only">Loading titles to rate…</span>
      <SkeletonBlock className="mx-auto aspect-[2/3] w-[min(220px,52vw)] lg:mx-0 lg:w-[280px]" />
      <div className="mt-4 flex flex-col items-center gap-2 lg:mt-0 lg:items-start">
        <SkeletonBlock className="h-3 w-28 !rounded-chip" />
        <SkeletonBlock className="h-7 w-56 !rounded-chip" />
        <SkeletonBlock className="h-4 w-24 !rounded-chip" />
      </div>
      <div aria-hidden="true" className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-bg px-4 pb-3 pt-11 opacity-45 lg:hidden">
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[60px] rounded-control border border-border bg-surface-2" />
          ))}
        </div>
        <div className="mt-2 h-11 rounded-control border border-border" />
      </div>
    </div>
  );
}
