"use client";

import { useEffect, useState } from "react";
import PairCard, { PAIR_GRID, type PairCardTitle } from "@/components/watch-together/PairCard";
import Skeleton from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import type { MediaChoice } from "@/lib/moodPicker";
import type { ShelfItem } from "@/lib/watchTogetherShelves";

interface ShelvesData {
  friend: { id: string; name: string | null };
  bothWantToWatch: ShelfItem[];
  friendLovedForMe: ShelfItem[];
  iLovedForFriend: ShelfItem[];
}

const keyOf = (t: { mediaType: "movie" | "tv"; id: number }) => `${t.mediaType}-${t.id}`;

function Shelf({
  title,
  subtitle,
  items,
  hasEntry,
  onAdd,
  onTrailer,
}: {
  title: string;
  subtitle: string;
  items: ShelfItem[];
  hasEntry: (t: ShelfItem) => boolean;
  onAdd: (t: PairCardTitle) => void;
  onTrailer: (t: PairCardTitle) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="mb-10">
      <h2 className="text-lg font-bold mb-1" style={{ color: "var(--primary)" }}>
        {title}
      </h2>
      <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>
        {subtitle}
      </p>
      <ul className={PAIR_GRID}>
        {items.map((item) => (
          <li key={keyOf(item)}>
            <PairCard item={item} hasEntry={hasEntry(item)} onAdd={() => onAdd(item)} onTrailer={() => onTrailer(item)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The three Watch Together shelves (Both Want to Watch, what your friend loved,
 * what you loved), under the picks on What to Watch. They're lists, not picks,
 * so the mood controls don't apply; the Both/Movies/TV filter does. Empty
 * shelves are hidden.
 */
export default function WatchTogetherShelves({
  partnerId,
  partnerName,
  media,
  hasEntry,
  onAdd,
  onTrailer,
  onNotFound,
}: {
  partnerId: string;
  partnerName: string | null;
  media: MediaChoice;
  hasEntry: (t: { id: number; mediaType: "movie" | "tv" }) => boolean;
  onAdd: (t: PairCardTitle) => void;
  onTrailer: (t: PairCardTitle) => void;
  /** The connection is gone (404) */
  onNotFound?: () => void;
}) {
  const [data, setData] = useState<ShelvesData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Ignore responses that arrive after the friend changed or the page unmounted
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/watch-together/${encodeURIComponent(partnerId)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 404) return onNotFound?.();
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const loaded: ShelvesData = await res.json();
        if (controller.signal.aborted) return;
        setData(loaded);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onNotFound's identity must not refetch
  }, [partnerId, attempt]);

  const name = partnerName?.trim() || data?.friend.name?.trim() || "your friend";
  const only = (items: ShelfItem[]) => (media === "both" ? items : items.filter((i) => i.mediaType === media));
  const shelves = data && {
    both: only(data.bothWantToWatch),
    theirs: only(data.friendLovedForMe),
    mine: only(data.iLovedForFriend),
  };
  // "No shelves yet" means the API has nothing at all, not that the filter hid it
  const nothingAtAll =
    !!data && data.bothWantToWatch.length === 0 && data.friendLovedForMe.length === 0 && data.iLovedForFriend.length === 0;

  if (failed && !data) {
    return (
      <ErrorState
        title="Couldn't load the shelves"
        onRetry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!data || !shelves) return <Skeleton count={5} label="Loading shelves" />;

  return (
    <div className="mt-10" aria-label={`Shelves with ${name}`}>
      <Shelf
        title="Both Want to Watch"
        subtitle="Movies and shows on both your lists"
        items={shelves.both}
        hasEntry={hasEntry}
        onAdd={onAdd}
        onTrailer={onTrailer}
      />
      <Shelf
        title={`${name} Loved — You Haven't Seen`}
        subtitle={`${name}'s top-rated titles that aren't on your lists yet`}
        items={shelves.theirs}
        hasEntry={hasEntry}
        onAdd={onAdd}
        onTrailer={onTrailer}
      />
      <Shelf
        title={`You Loved — ${name} Hasn't Seen`}
        subtitle={`Your top-rated titles that ${name} hasn't added yet`}
        items={shelves.mine}
        hasEntry={hasEntry}
        onAdd={onAdd}
        onTrailer={onTrailer}
      />
      {nothingAtAll && (
        <EmptyState
          icon="🍿"
          title="No shelves yet"
          body={`Rate some movies and shows, and ask ${name} to do the same, to fill in more shelves here.`}
        />
      )}
    </div>
  );
}
