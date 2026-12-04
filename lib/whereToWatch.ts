// The title page's "Where to watch" row (#245, docs/design/245-card-refine/spec.md §3).
// Pure: turns TMDB's US providers and my saved services into what the row shows.
import { buildProviderOptions, type ProviderOption } from "./detailView";
import { PROVIDER_NAME_OVERRIDES } from "./providers";
import { watchLink } from "./watchLinks";

export interface WatchProvider {
  id: number;
  /** The service, not the plan: "Paramount+", "Netflix". */
  name: string;
  logoPath: string | null;
  /** "Stream", "Rent", "Buy" or "Rent or buy". */
  kind: string;
  yours: boolean;
  /** Where its button or chip goes (lib/watchLinks.ts); null = no working link, show a plain label. */
  href: string | null;
}

export type WhereToWatchState =
  /** On at least one of my services: "Watch on X" buttons. */
  | "yours"
  /** Streaming, but on none of mine (or I'm signed out / have no services saved): quiet chips. */
  | "streaming"
  /** Not streaming anywhere; rent or buy only. */
  | "rentbuy"
  /** Nothing at all in the US. */
  | "none";

export interface WhereToWatchModel {
  state: WhereToWatchState;
  /** At most 2 of my services, as "Watch on X" buttons. */
  watchOn: WatchProvider[];
  /** "streaming" state: up to 3 chips shown straight away. */
  chips: WatchProvider[];
  /** Other streaming services, collapsed behind "Also on …". */
  alsoOn: WatchProvider[];
  /** Rent and buy, collapsed behind `rentBuyLabel` … */
  rentBuy: WatchProvider[];
  rentBuyLabel: "Rent or buy on" | "Rent on" | "Buy on";
}

export const MAX_WATCH_ON = 2;
export const MAX_CHIPS = 3;

/** True for add-on channels sold through another store, e.g. "HBO Max Amazon Channel". */
export function isChannel(name: string): boolean {
  return /\bchannel$/i.test(name.trim());
}

// Plan words TMDB adds to a service name: "Netflix Standard with Ads", "Peacock Premium Plus".
const PLAN_SUFFIX = /\s+(?:(?:basic|standard|premium|essential|ultimate)(?:\s+plus)?|with ads)(?:\s+with ads)?$/i;

/** "Paramount Plus Premium" → "Paramount+" (via lib/providers.ts), "Netflix Standard with Ads" → "Netflix". */
export function serviceName(id: number, name: string): string {
  const override = PROVIDER_NAME_OVERRIDES[id];
  if (override) return override;
  if (isChannel(name)) return name.trim();
  let clean = name.trim();
  for (let i = 0; i < 2 && PLAN_SUFFIX.test(clean); i++) clean = clean.replace(PLAN_SUFFIX, "");
  return clean || name.trim();
}

// A comparable key for a service: "AMC Plus", "AMC+" and "amc+" match.
function serviceKey(name: string): string {
  return name.toLowerCase().replace(/\s*\+/g, " plus").replace(/[^a-z0-9]+/g, "");
}

/** The service a channel sells: "HBO Max Amazon Channel" → "HBO Max". */
export function channelBase(name: string): string {
  return name
    .trim()
    .replace(/\s+(?:amazon|apple\s*tv|roku\s+premium|prime\s+video)?\s*channels?$/i, "")
    .replace(PLAN_SUFFIX, "");
}

/** "A", "A and B", "A, B and C", "A, B and 5 more". */
export function summarizeNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

// Direct services before add-on channels, keeping TMDB's order otherwise.
function directFirst(list: WatchProvider[]): WatchProvider[] {
  return [...list.filter((p) => !isChannel(p.name)), ...list.filter((p) => isChannel(p.name))];
}

interface RawProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
}

export function buildWhereToWatch(
  us: { flatrate?: RawProvider[]; rent?: RawProvider[]; buy?: RawProvider[]; link?: string } | null | undefined,
  userServiceIds: Iterable<number>,
  title: string
): WhereToWatchModel {
  const options: ProviderOption[] = buildProviderOptions(us, userServiceIds);

  // One entry per service name: two plans of one service ("Netflix", "Netflix Standard with Ads")
  // become one, and it's mine if either is.
  const byName = new Map<string, WatchProvider>();
  for (const o of options) {
    const name = serviceName(o.id, o.name);
    const key = serviceKey(name);
    const seen = byName.get(key);
    if (seen) {
      seen.yours ||= o.yours;
      if (o.kind === "Stream") seen.kind = "Stream";
      continue;
    }
    byName.set(key, { id: o.id, name, logoPath: o.logoPath, kind: o.kind, yours: o.yours, href: watchLink(name, title) });
  }
  const all = [...byName.values()];

  // Hide add-on channels of a service I already have here ("HBO Max Amazon Channel" when HBO Max is mine).
  const mineKeys = new Set(all.filter((p) => p.yours && !isChannel(p.name)).map((p) => serviceKey(p.name)));
  const visible = all.filter((p) => !(isChannel(p.name) && mineKeys.has(serviceKey(channelBase(p.name)))));

  const streams = visible.filter((p) => p.kind === "Stream");
  const yours = directFirst(streams.filter((p) => p.yours));
  const others = directFirst(streams.filter((p) => !p.yours));
  const rentBuy = visible.filter((p) => p.kind !== "Stream");
  const rentBuyLabel = rentBuy.every((p) => p.kind === "Buy")
    ? "Buy on"
    : rentBuy.every((p) => p.kind === "Rent")
      ? "Rent on"
      : "Rent or buy on";

  const base = { rentBuy, rentBuyLabel } as const;
  if (yours.length > 0) {
    return {
      ...base,
      state: "yours",
      watchOn: yours.slice(0, MAX_WATCH_ON),
      chips: [],
      // A third service of mine goes first in "Also on".
      alsoOn: [...yours.slice(MAX_WATCH_ON), ...others],
    };
  }
  if (others.length > 0) {
    return { ...base, state: "streaming", watchOn: [], chips: others.slice(0, MAX_CHIPS), alsoOn: others.slice(MAX_CHIPS) };
  }
  return { ...base, state: rentBuy.length > 0 ? "rentbuy" : "none", watchOn: [], chips: [], alsoOn: [] };
}
