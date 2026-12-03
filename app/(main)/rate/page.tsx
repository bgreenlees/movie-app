"use client";

import { Check } from "lucide-react";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import PosterCard, { POSTER_GRID } from "@/components/ui/PosterCard";
import Skeleton from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import TrailerModal from "@/components/movies/TrailerModal";
import { RATINGS_TARGET } from "@/lib/pairPicks";
import { counterText, markKey, marksFrom, metaLine, ratedOnScreen, withMark, type Mark } from "@/lib/ratePage";
import type { RateItem } from "@/lib/rateQueue";

type Phase = "loading" | "ready" | "error";
const MAX_EMPTY_FETCHES = 3;

async function loadMarks(): Promise<Record<string, Mark> | null> {
  try {
    const urls = [
      ["movie", "/api/watchlist?list=queue"],
      ["movie", "/api/watchlist?list=rated"],
      // "Not for me" too, so a hidden title isn't treated as unlisted (its strip would add a second row).
      ["movie", "/api/watchlist?list=notForMe"],
      ["tv", "/api/tv/watchlist?list=queue"],
      ["tv", "/api/tv/watchlist?list=rated"],
      ["tv", "/api/tv/watchlist?list=notForMe"],
    ] as const;
    const res = await Promise.all(urls.map(([, url]) => fetch(url)));
    if (res.some((r) => !r.ok)) return null;
    const data = (await Promise.all(res.map((r) => r.json()))) as Array<{ entries?: never[] }>;
    return Object.assign({}, ...data.map((d, i) => marksFrom(urls[i][0], d.entries ?? [])));
  } catch {
    return null;
  }
}

export default function RatePage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [items, setItems] = useState<RateItem[]>([]);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [marksLoaded, setMarksLoaded] = useState(false);
  const [trailer, setTrailer] = useState<{ id: number; title: string; mediaType: RateItem["mediaType"] } | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const cursorRef = useRef<string | null>(null);
  const fetching = useRef(false);
  const shown = useRef(new Set<string>()); // titles already in the grid, so a page never repeats one
  const sentinelRef = useRef<HTMLDivElement>(null);

  const refreshMarks = useCallback(async () => {
    const next = await loadMarks();
    if (next) {
      setMarks(next);
      setMarksLoaded(true);
    }
  }, []);

  const loadMore = useCallback(async (first = false) => {
    if (fetching.current) return;
    fetching.current = true;
    setLoadingMore(true);
    try {
      for (let attempt = 0; attempt < MAX_EMPTY_FETCHES; attempt++) {
        const qs = cursorRef.current ? `?cursor=${encodeURIComponent(cursorRef.current)}` : "";
        const res = await fetch(`/api/rate/queue${qs}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { items: RateItem[]; nextCursor: string | null };
        cursorRef.current = data.nextCursor;
        const fresh = data.items.filter((i) => {
          const key = markKey(i.mediaType, i.id);
          if (shown.current.has(key)) return false;
          shown.current.add(key);
          return true;
        });
        if (fresh.length > 0) setItems((q) => [...q, ...fresh]);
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
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void loadMore(true);
    void loadMarks().then((next) => {
      if (next) {
        setMarks(next);
        setMarksLoaded(true);
      }
    });
  }, [loadMore]);

  // Reaching the end of the grid loads the next page (re-created after each load, so a sentinel
  // that is still on screen fires again).
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || phase !== "ready" || exhausted || loadingMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: "400px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [phase, exhausted, loadingMore, items.length, loadMore]);

  const counter = counterText(ratedOnScreen(items, marks), RATINGS_TARGET);

  return (
    <div className="mx-auto max-w-7xl p-6">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h1 className="text-h1 text-text">Rate</h1>
        <p aria-live="polite" className="text-meta text-muted">
          {counter.strong && <strong className="font-bold text-text">{counter.strong}</strong>}
          {counter.rest}
        </p>
      </div>

      {phase === "loading" && <Skeleton label="Loading titles to rate" />}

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

      {phase === "ready" && items.length === 0 && (
        <EmptyState
          icon={<Check size={28} strokeWidth={1.75} aria-hidden="true" />}
          title="You've rated everything we can think of"
          body="Check back later. New titles show up as you watch more."
          action={{ label: "See your picks", href: "/what-to-watch" }}
        />
      )}

      {phase === "ready" && items.length > 0 && (
        <>
          <div className={POSTER_GRID}>
            {items.map((item) => {
              const mark = marks[markKey(item.mediaType, item.id)];
              return (
                <PosterCard
                  key={markKey(item.mediaType, item.id)}
                  id={item.id}
                  mediaType={item.mediaType}
                  title={item.title}
                  posterPath={item.posterPath}
                  overview={item.overview}
                  meta={metaLine(item)}
                  entry={marksLoaded ? (mark ?? null) : undefined}
                  // A grid tap updates the counter at once; the title stays in place (spec §5).
                  onSaved={(saved) => setMarks((m) => withMark(m, markKey(item.mediaType, item.id), saved))}
                  onChange={refreshMarks}
                  onTrailer={() => setTrailer({ id: item.id, title: item.title, mediaType: item.mediaType })}
                />
              );
            })}
          </div>
          <div ref={sentinelRef} className="flex flex-col items-center gap-2 py-8" aria-live="polite">
            {exhausted ? (
              <p className="text-sm text-muted">That&apos;s everything</p>
            ) : loadingMore ? (
              <p role="status" className="text-sm text-muted">
                Loading more…
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void loadMore()}
                className="cursor-pointer rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-text"
              >
                Load more
              </button>
            )}
          </div>
        </>
      )}
      <TrailerModal
        movieId={trailer?.id ?? null}
        movieTitle={trailer?.title ?? ""}
        mediaType={trailer?.mediaType}
        onClose={() => setTrailer(null)}
      />
    </div>
  );
}
