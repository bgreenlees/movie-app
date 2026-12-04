"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { TMDBEpisode } from "@/lib/tmdb";
import type { TitleSeason } from "@/lib/titlePage";
import { joinMeta, yearOf } from "@/lib/detailView";

function formatAirDate(dateStr: string | null) {
  if (!dateStr) return "TBA";
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

type Episodes = TMDBEpisode[] | "loading" | "failed";

/**
 * A TV show's seasons; tap one to see its episodes (moved here from the old TV card, #245 spec §1).
 * Episodes load on first open.
 */
export default function SeasonList({ tvId, seasons }: { tvId: number; seasons: TitleSeason[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [episodes, setEpisodes] = useState<Record<number, Episodes>>({});

  function load(n: number) {
    setEpisodes((prev) => ({ ...prev, [n]: "loading" }));
    fetch(`/api/tv/${tvId}/season/${n}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Request failed: ${r.status}`);
        return r.json();
      })
      .then((d) => setEpisodes((prev) => ({ ...prev, [n]: (d.episodes || []) as TMDBEpisode[] })))
      .catch(() => setEpisodes((prev) => ({ ...prev, [n]: "failed" })));
  }

  function toggle(n: number) {
    if (open === n) {
      setOpen(null);
      return;
    }
    setOpen(n);
    const current = episodes[n];
    if (!current || current === "failed") load(n);
  }

  if (seasons.length === 0) return null;
  const now = new Date();
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-h2 text-text">Seasons</h2>
      <ul className="flex max-w-3xl flex-col gap-2">
        {seasons.map((season) => {
          const isOpen = open === season.number;
          const eps = episodes[season.number];
          const panelId = `season-${tvId}-${season.number}`;
          return (
            <li key={season.number} className="overflow-hidden rounded-card border border-border bg-surface">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(season.number)}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                <span>
                  <span className="block text-title text-text">{season.name}</span>
                  <span className="text-meta text-muted">
                    {joinMeta([`${season.episodeCount} episode${season.episodeCount === 1 ? "" : "s"}`, yearOf(season.airDate)])}
                  </span>
                </span>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-muted transition-transform duration-150 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
              <div id={panelId} hidden={!isOpen} className="border-t border-border">
                {eps === "loading" && <p className="px-4 py-3 text-meta text-muted">Loading episodes…</p>}
                {eps === "failed" && (
                  <p className="flex items-center gap-2 px-4 py-1 text-meta text-muted">
                    Couldn&apos;t load episodes.
                    <button type="button" onClick={() => load(season.number)} className="inline-flex h-11 items-center text-text underline">
                      Retry
                    </button>
                  </p>
                )}
                {Array.isArray(eps) && (
                  <ol className="divide-y divide-border">
                    {eps.map((ep) => {
                      const aired = ep.air_date ? new Date(ep.air_date) <= now : false;
                      return (
                        <li key={ep.episode_number} className="flex items-start gap-3 px-4 py-2.5">
                          <span className="mt-0.5 w-8 shrink-0 font-mono text-meta text-muted">E{String(ep.episode_number).padStart(2, "0")}</span>
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-sm font-medium ${aired ? "text-text" : "text-muted"}`}>{ep.name}</span>
                            {ep.air_date && (
                              <span className="text-meta text-muted">
                                {formatAirDate(ep.air_date)}
                                {!aired && " · Upcoming"}
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
