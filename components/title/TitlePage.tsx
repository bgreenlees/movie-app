import Image from "next/image";
import type { TitlePageData } from "@/lib/titlePage";
import { CastShelf, MoreLikeThis } from "@/components/detail/DetailShelves";
import TitleTrailer from "@/components/title/TitleTrailer";
import WhereToWatch from "@/components/title/WhereToWatch";
import SeasonList from "@/components/title/SeasonList";
import { TitleEntryProvider, TitleQuietRow, TitleStrip } from "@/components/title/TitleEntry";

export type TitlePageVariant = "page" | "sheet";

interface TitlePageProps {
  data: TitlePageData;
  /** "page": the full page from a link; "sheet": over the grid. Only the frame differs (spec §1). */
  variant: TitlePageVariant;
  isLoggedIn: boolean;
  hasServices: boolean;
}

// Desktop scrim over the full-bleed backdrop (#245 spec §2, style guide rule 29). Stronger than the
// old one, which dropped to 2.3:1 behind the title on bright art. Uses --color-bg, so it works in
// both themes.
const SCRIM_WIDE =
  "linear-gradient(to top, var(--color-bg) 0%, color-mix(in srgb, var(--color-bg) 92%, transparent) 30%, color-mix(in srgb, var(--color-bg) 80%, transparent) 60%, color-mix(in srgb, var(--color-bg) 50%, transparent) 100%)";

// Phone: the text sits on a blurred copy of the backdrop under this scrim.
const SCRIM_PHONE =
  "linear-gradient(to bottom, color-mix(in srgb, var(--color-bg) 45%, transparent) 0, color-mix(in srgb, var(--color-bg) 82%, transparent) 340px, var(--color-bg) 640px)";

// No backdrop: a soft accent glow instead of a photo (60-09, Dirty Hands).
const FALLBACK =
  "radial-gradient(ellipse at 70% 0%, color-mix(in srgb, var(--color-accent) 28%, transparent) 0%, transparent 65%), var(--color-surface)";

function formatAirDate(dateStr: string | null) {
  if (!dateStr) return "TBA";
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

/**
 * The title page (#245, docs/design/245-card-refine/spec.md): one component for movies and TV,
 * shown as a full page from a link or as a sheet over the grid from a poster. The content, order
 * and style are the same both ways; the caller supplies the frame (nav or sheet).
 *
 * Text column order: eyebrow, title, meta, strip, Where to watch, tagline, overview, credits, then
 * the quiet row (Add a note · Not for me · Share).
 */
export default function TitlePage({ data, variant, isLoggedIn, hasServices }: TitlePageProps) {
  const { kind, id, title, backdropUrl, posterUrl } = data;
  const selfHref = kind === "movie" ? `/movie/${id}` : `/tv/${id}`;
  const sheet = variant === "sheet";
  const next = data.nextEpisode;
  const daysAway = next ? daysUntil(next.airDate) : null;

  const poster = (
    <div
      className={`relative aspect-[2/3] shrink-0 overflow-hidden rounded-card bg-surface-2 shadow-pop sm:w-56 lg:w-72 ${
        backdropUrl ? "hidden sm:block" : "mx-auto w-[184px] sm:mx-0"
      }`}
    >
      {posterUrl ? (
        <Image src={posterUrl} alt={`${title} poster`} fill priority sizes="(min-width: 1024px) 288px, (min-width: 640px) 224px, 184px" className="object-cover" />
      ) : (
        <div aria-hidden="true" className="flex h-full w-full items-center justify-center font-display text-display text-muted">
          {title.charAt(0)}
        </div>
      )}
      {/* The band is 36px on the phone's small fallback poster, 44px from 640 up. */}
      <span className="sm:hidden">
        <TitleTrailer kind={kind} id={id} title={title} size="grid" />
      </span>
      <span className="hidden sm:inline">
        <TitleTrailer kind={kind} id={id} title={title} size="hero" />
      </span>
    </div>
  );

  return (
    <div data-variant={variant} className="bg-bg">
      <section aria-labelledby="detail-title" className="relative isolate overflow-hidden">
        {/* ≥640: the full-bleed backdrop (or glow) behind everything, under the strong scrim. */}
        <div aria-hidden="true" className="absolute inset-0 -z-20 hidden sm:block">
          {backdropUrl ? (
            <Image src={backdropUrl} alt="" fill priority sizes={sheet ? "1120px" : "100vw"} className="object-cover object-top" />
          ) : (
            <div className="h-full w-full" style={{ background: FALLBACK }} />
          )}
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 hidden sm:block" style={{ backgroundImage: SCRIM_WIDE }} />

        {/* <640 with a backdrop: the 4:3 backdrop is the only hero image, with the Trailer band. */}
        {backdropUrl && (
          <div className="relative aspect-[4/3] w-full overflow-hidden sm:hidden">
            <Image src={backdropUrl} alt="" fill priority sizes="100vw" className="object-cover object-top" />
            <TitleTrailer kind={kind} id={id} title={title} size="hero" />
          </div>
        )}

        <div className="relative isolate">
          {/* <640: a blurred copy of the backdrop (or the glow) behind the text. */}
          <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden sm:hidden">
            {backdropUrl ? (
              <Image src={backdropUrl} alt="" fill sizes="100vw" className="scale-125 object-cover opacity-70 blur-[36px] saturate-[1.15]" />
            ) : (
              <div className="h-full w-full" style={{ background: FALLBACK }} />
            )}
            {backdropUrl && <div className="absolute inset-0" style={{ backgroundImage: SCRIM_PHONE }} />}
          </div>

          <div
            className={`mx-auto flex max-w-[1376px] flex-col gap-5 px-4 pb-6 sm:flex-row sm:items-end sm:gap-8 sm:px-6 lg:gap-10 lg:px-8 ${
              backdropUrl ? "pt-5 sm:pt-40 lg:pt-[196px]" : "pt-8 sm:pt-12"
            } ${sheet ? "sm:pb-8" : "sm:pb-2"}`}
          >
            {poster}

            <TitleEntryProvider kind={kind} titleId={id} isLoggedIn={isLoggedIn}>
              <div className="flex min-w-0 flex-1 flex-col gap-4 pb-2">
                <div className="flex flex-col gap-2">
                  <p className="text-label uppercase text-accent-text">{data.eyebrow}</p>
                  <h1
                    id="detail-title"
                    className={`font-display text-display text-text ${sheet ? "lg:text-[52px] lg:leading-[58px]" : "lg:text-[56px] lg:leading-[60px]"}`}
                  >
                    {title}
                  </h1>
                  {data.meta && <p className="text-[15px] leading-6 text-text/85">{data.meta}</p>}
                </div>

                <TitleStrip kind={kind} titleId={id} title={title} />
                <WhereToWatch where={data.where} title={title} isLoggedIn={isLoggedIn} hasServices={hasServices} selfHref={selfHref} />

                {data.tagline && <p className="text-body italic text-muted">&ldquo;{data.tagline}&rdquo;</p>}
                {data.overview && <p className="max-w-[680px] text-body text-text/85">{data.overview}</p>}
                {data.credits.length > 0 && (
                  <dl className="flex flex-col gap-1 text-meta">
                    {data.credits.map((c) => (
                      <div key={c.label} className="flex gap-2">
                        <dt className="font-bold text-muted">{c.label}</dt>
                        <dd className="text-text">{c.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                <TitleQuietRow title={title} shareUrl={selfHref} shareText={data.overview || undefined} />
              </div>
            </TitleEntryProvider>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-[1376px] flex-col gap-12 px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        {next && (
          <section aria-label="Next episode" className="max-w-xl rounded-card border border-border bg-surface px-4 py-3">
            <p className="text-label uppercase text-muted">Next episode</p>
            <p className="mt-1 text-title text-text">
              S{String(next.season).padStart(2, "0")}E{String(next.episode).padStart(2, "0")} — {next.name}
            </p>
            <p className="text-meta text-muted">
              {formatAirDate(next.airDate)}
              {daysAway !== null && daysAway > 0 && ` · in ${daysAway} day${daysAway === 1 ? "" : "s"}`}
              {daysAway !== null && daysAway === 0 && " · Today"}
              {daysAway !== null && daysAway < 0 && " · Aired"}
            </p>
          </section>
        )}
        <CastShelf cast={data.cast} />
        {kind === "tv" && data.seasons && <SeasonList tvId={id} seasons={data.seasons} />}
        <MoreLikeThis items={data.similar} replace={sheet} />
        {data.where.state !== "none" && <p className="text-meta text-muted">Streaming data from JustWatch</p>}
      </div>
    </div>
  );
}
