"use client";

import { useCallback, useEffect, useState } from "react";
import DetailRating from "@/components/detail/DetailRating";
import QueueButton from "@/components/detail/QueueButton";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { useEntryActions } from "@/components/detail/useEntryActions";
import { loadMyEntry } from "@/lib/myEntries";
import type { CardEntry, RateKind } from "@/lib/detailRating";

interface DetailEntryActionsProps {
  kind: RateKind;
  titleId: number;
  title: string;
}

/**
 * The detail page's "+ Queue" toggle and thumbs (docs/design/218-rate-or-queue/spec.md §4).
 * Waits for my row before showing them, so a tap can't add a title that's already on a list.
 */
export default function DetailEntryActions({ kind, titleId, title }: DetailEntryActionsProps) {
  const [loaded, setLoaded] = useState<{ entry: CardEntry | null } | "failed" | null>(null);

  const load = useCallback(() => {
    loadMyEntry(kind, titleId)
      .then((entry) => setLoaded({ entry }))
      .catch(() => setLoaded("failed"));
  }, [kind, titleId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loaded === "failed") {
    return (
      <p className="inline-flex items-center gap-2 text-sm text-muted">
        Couldn&apos;t load your lists.
        <button
          type="button"
          onClick={() => {
            setLoaded(null);
            load();
          }}
          className="inline-flex h-11 items-center font-medium text-accent-text"
        >
          Retry
        </button>
      </p>
    );
  }
  if (!loaded) {
    return (
      <>
        <span className="sr-only" role="status">Loading your lists…</span>
        <SkeletonBlock className="h-11 w-[116px]" />
        <SkeletonBlock className="h-12 w-[150px]" />
      </>
    );
  }
  return <Loaded kind={kind} titleId={titleId} title={title} initial={loaded.entry} />;
}

function Loaded({ kind, titleId, title, initial }: DetailEntryActionsProps & { initial: CardEntry | null }) {
  const { entry, rate, setQueue } = useEntryActions({ kind, titleId, initial });
  return (
    <>
      <QueueButton title={title} inQueue={!!entry?.inQueue} onToggle={() => setQueue(!entry?.inQueue)} />
      <DetailRating title={title} rating={entry?.rating} onRate={rate} />
    </>
  );
}
