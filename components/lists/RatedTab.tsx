"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { POSTER_GRID } from "@/components/ui/PosterCard";
import EmptyState from "@/components/ui/EmptyState";
import { heroSecondaryButton } from "@/components/detail/buttonStyles";
import { RATING_OPTIONS } from "@/components/ui/ratingOptions";
import { filterRating, ratedPills, ratedView, type RatedFilter, type RatedItem } from "@/lib/ratedList";

interface RatedTabProps<T extends RatedItem> {
  entries: T[];
  /** "movies" or "shows", for the empty-state wording. */
  noun: string;
  icon: ReactNode;
  /** One poster. `unrated` is true in the "Seen, not rated" section (add a Rate prompt there). */
  renderCard: (entry: T, unrated: boolean) => ReactNode;
}

/** The Rated tab: filter pills, rated titles (loved, liked, didn't like), then "Seen, not rated" with a Rate prompt. */
export default function RatedTab<T extends RatedItem>({ entries, noun, icon, renderCard }: RatedTabProps<T>) {
  const [filter, setFilter] = useState<RatedFilter>("all");

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={icon}
        title="Nothing rated yet"
        body="Rate a few to sharpen your picks."
        action={{ label: "Rate some titles", href: "/rate" }}
      />
    );
  }

  const pills = ratedPills(entries);
  // A filter whose group emptied (after a refresh) falls back to All.
  const active = pills.some((p) => p.filter === filter) ? filter : "all";
  const { rated, unrated } = ratedView(entries, active);

  return (
    <>
      <div className="-mx-6 mb-6 flex gap-2 overflow-x-auto px-6 py-1" role="group" aria-label={`Filter rated ${noun}`}>
        {pills.map((p) => {
          const selected = p.filter === active;
          const option = RATING_OPTIONS.find((o) => o.value === filterRating(p.filter));
          return (
            <button
              key={p.filter}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilter(p.filter)}
              className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold ${
                selected ? "border-text bg-text text-bg" : "border-border text-text"
              }`}
            >
              {option && <option.Icon size={14} strokeWidth={2} fill="currentColor" aria-hidden="true" />}
              {p.label} <span className={selected ? "font-medium" : "font-medium text-muted"}>{p.count}</span>
            </button>
          );
        })}
      </div>

      {rated.length > 0 && <div className={POSTER_GRID}>{rated.map((e) => renderCard(e, false))}</div>}

      {unrated.length > 0 && (
        <section className={rated.length > 0 ? "mt-8 border-t border-border pt-6" : ""}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-h2 text-text">
                Seen, not rated <span className="font-medium text-muted">{unrated.length}</span>
              </h2>
              <p className="text-meta text-muted">You&apos;ve seen these. A quick rating sharpens your picks.</p>
            </div>
            <Link href="/rate" className={heroSecondaryButton}>
              Rate them
            </Link>
          </div>
          <div className={POSTER_GRID}>{unrated.map((e) => renderCard(e, true))}</div>
        </section>
      )}
    </>
  );
}

/** "Rate it" under a "Seen, not rated" poster. Opens the poster's card, where the thumbs are. */
export function RateItButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Rate ${title}`}
      className="-my-2 h-11 cursor-pointer text-left text-[13px] font-bold text-accent-text"
    >
      Rate it
    </button>
  );
}
