"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Plus, Share2 } from "lucide-react";
import toast from "react-hot-toast";
import { PosterStrip } from "@/components/ui/PosterActions";
import NoteLine from "@/components/detail/NoteLine";
import ShareButton from "@/components/ui/ShareButton";
import { heroPrimaryButton } from "@/components/detail/buttonStyles";
import { useEntryActions } from "@/components/detail/useEntryActions";
import { loadMyEntry } from "@/lib/myEntries";
import { nextRating, normalizeRating, type CardEntry, type RateKind } from "@/lib/detailRating";
import { announceTitleSaved } from "@/lib/titleEvents";
import { useSheet } from "@/components/title/Sheet";

type Actions = ReturnType<typeof useEntryActions>;

type EntryState =
  | { status: "signed-out" }
  | { status: "loading" }
  | { status: "failed"; retry: () => void }
  | ({ status: "ready" } & Actions);

const EntryContext = createContext<EntryState>({ status: "loading" });

interface ProviderProps {
  kind: RateKind;
  titleId: number;
  isLoggedIn: boolean;
  children: React.ReactNode;
}

/**
 * My row for this title, shared by the strip under the title and the quiet row at the end of the
 * text column (#245 spec §2, §4), so a rating hides "Not for me" straight away. Every save is
 * announced, so a grid behind the sheet refreshes its poster's strip.
 */
export function TitleEntryProvider({ kind, titleId, isLoggedIn, children }: ProviderProps) {
  const [loaded, setLoaded] = useState<{ entry: CardEntry | null } | "failed" | null>(null);

  const load = useCallback(() => {
    loadMyEntry(kind, titleId)
      .then((entry) => setLoaded({ entry }))
      .catch(() => setLoaded("failed"));
  }, [kind, titleId]);

  useEffect(() => {
    if (isLoggedIn) load();
  }, [isLoggedIn, load]);

  if (!isLoggedIn) return <EntryContext.Provider value={{ status: "signed-out" }}>{children}</EntryContext.Provider>;
  if (loaded === "failed") {
    const retry = () => {
      setLoaded(null);
      load();
    };
    return <EntryContext.Provider value={{ status: "failed", retry }}>{children}</EntryContext.Provider>;
  }
  if (!loaded) return <EntryContext.Provider value={{ status: "loading" }}>{children}</EntryContext.Provider>;
  return (
    <Ready kind={kind} titleId={titleId} initial={loaded.entry}>
      {children}
    </Ready>
  );
}

function Ready({ kind, titleId, initial, children }: { kind: RateKind; titleId: number; initial: CardEntry | null; children: React.ReactNode }) {
  const onSaved = useCallback(() => announceTitleSaved({ kind, titleId }), [kind, titleId]);
  const actions = useEntryActions({ kind, titleId, initial, onSaved });
  return <EntryContext.Provider value={{ status: "ready", ...actions }}>{children}</EntryContext.Provider>;
}

/** The full-width strip under the title: [ 👎 👍 ♥ │ + Watchlist ]. */
export function TitleStrip({ kind, titleId, title }: { kind: RateKind; titleId: number; title: string }) {
  const state = useContext(EntryContext);
  if (state.status === "signed-out") {
    const href = kind === "movie" ? `/movie/${titleId}` : `/tv/${titleId}`;
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(href)}`} className={`${heroPrimaryButton} self-start`}>
        <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
        Sign in to add
      </Link>
    );
  }
  if (state.status === "failed") {
    return (
      <p className="inline-flex items-center gap-2 text-sm text-muted">
        Couldn&apos;t load your lists.
        <button type="button" onClick={state.retry} className="inline-flex h-11 items-center font-medium text-text underline">
          Retry
        </button>
      </p>
    );
  }
  if (state.status === "loading") {
    return (
      <>
        <span className="sr-only" role="status">
          Loading your lists…
        </span>
        <PosterStrip variant="wide" title={title} rating={null} inQueue={false} disabled />
      </>
    );
  }
  const current = normalizeRating(state.entry?.rating);
  return (
    <PosterStrip
      variant="wide"
      title={title}
      rating={state.entry?.rating}
      inQueue={!!state.entry?.inQueue}
      onRate={(value) => {
        // useEntryActions already put the display back; say so.
        state.rate(nextRating(current, value)).catch(() => toast.error("Couldn't save your rating"));
      }}
      onToggleWatchlist={() => state.setQueue(!state.entry?.inQueue)}
    />
  );
}

const QUIET = "inline-flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted hover:text-text";

interface QuietRowProps {
  title: string;
  shareUrl: string;
  shareText?: string;
}

/** The quiet row at the end of the text column: Add a note · Not for me · Share (#245 spec §4). */
export function TitleQuietRow({ title, shareUrl, shareText }: QuietRowProps) {
  const state = useContext(EntryContext);
  // Over the grid, "Not for me" hides the title and closes the sheet (as the old card did); the
  // full page stays, showing "Hidden from your picks · Show again".
  const sheet = useSheet();
  const share = (
    <ShareButton
      url={shareUrl}
      title={title}
      text={shareText}
      className={QUIET}
      icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
    />
  );
  if (state.status !== "ready") return <div className="flex flex-wrap items-center gap-x-4">{share}</div>;

  const { entry, setNotForMe, saveNote } = state;
  const rated = normalizeRating(entry?.rating) > 0;
  const notForMe = rated ? null : entry?.notForMe ? (
    <span className="inline-flex h-11 items-center gap-1 px-1 text-sm text-muted">
      Hidden from your picks ·
      <button type="button" onClick={() => setNotForMe(false)} className="h-11 font-medium text-muted underline hover:text-text">
        Show again
      </button>
    </span>
  ) : (
    <button
      type="button"
      onClick={() => {
        setNotForMe(true);
        sheet?.close();
      }}
      className={QUIET}
    >
      <Ban size={16} strokeWidth={2} aria-hidden="true" />
      Not for me
    </button>
  );

  return (
    <NoteLine
      title={title}
      note={entry?.review ?? null}
      onSave={saveNote}
      aside={
        <>
          {notForMe}
          {share}
        </>
      }
    />
  );
}
