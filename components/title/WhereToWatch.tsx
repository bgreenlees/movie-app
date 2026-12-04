"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { summarizeNames, type WatchProvider, type WhereToWatchModel } from "@/lib/whereToWatch";

const LOGO_BASE = "https://image.tmdb.org/t/p/w92";

function Logo({ provider, size, className = "" }: { provider: WatchProvider; size: number; className?: string }) {
  if (!provider.logoPath) {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className={`flex shrink-0 items-center justify-center bg-surface-2 text-[11px] font-bold text-text ${className}`}
      >
        {provider.name.charAt(0)}
      </span>
    );
  }
  return <Image src={`${LOGO_BASE}${provider.logoPath}`} alt="" width={size} height={size} className={`shrink-0 ${className}`} />;
}

/** "Watch on HBO Max ↗": one of my services, a big button (#245 spec §3). No working link: a plain label (#254). */
function WatchOnButton({ provider, title }: { provider: WatchProvider; title: string }) {
  const box =
    "flex h-12 w-full items-center gap-3 rounded-control border border-border bg-surface-2 pl-2.5 pr-3.5 text-[15px] font-bold text-text sm:w-auto sm:min-w-60";
  if (!provider.href) {
    return (
      <div className={box}>
        <Logo provider={provider} size={28} className="rounded-[7px]" />
        <span className="min-w-0 flex-1 truncate">On {provider.name}</span>
      </div>
    );
  }
  return (
    <a
      href={provider.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Watch ${title} on ${provider.name} (opens in a new tab)`}
      className={`${box} transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`}
    >
      <Logo provider={provider} size={28} className="rounded-[7px]" />
      <span className="min-w-0 flex-1 truncate">Watch on {provider.name}</span>
      <ExternalLink size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 text-muted" />
    </a>
  );
}

/** A quiet provider chip: streaming elsewhere, or inside an opened "Also on" / rent-or-buy list. */
function ProviderChip({ provider, title, showKind }: { provider: WatchProvider; title: string; showKind?: boolean }) {
  const verb = provider.kind === "Stream" ? "Watch" : provider.kind === "Buy" ? "Buy" : provider.kind === "Rent" ? "Rent" : "Rent or buy";
  const kind = showKind && <span className="text-meta font-normal text-muted">{provider.kind}</span>;
  if (!provider.href) {
    return (
      <li>
        <span className="inline-flex h-11 items-center gap-2 rounded-control border border-border px-3 text-sm font-bold text-text">
          <Logo provider={provider} size={24} className="rounded-chip" />
          {provider.name}
          {kind}
        </span>
      </li>
    );
  }
  return (
    <li>
      <a
        href={provider.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${verb} ${title} on ${provider.name} (opens in a new tab)`}
        className="inline-flex h-11 items-center gap-2 rounded-control border border-border px-3 text-sm font-bold text-text transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Logo provider={provider} size={24} className="rounded-chip" />
        {provider.name}
        {kind}
        <ExternalLink size={14} strokeWidth={2} aria-hidden="true" className="text-muted" />
      </a>
    </li>
  );
}

function Credit() {
  return <p className="text-meta text-muted">Streaming data from JustWatch</p>;
}

/** "(◎◎◎) Also on TNT, TBS and 1 more ⌄": a collapsed list (#245 spec §3). */
function Disclosure({ label, providers, title, showKind }: { label: string; providers: WatchProvider[]; title: string; showKind?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (providers.length === 0) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full max-w-[640px] cursor-pointer items-center gap-2.5 text-left text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
          {providers.slice(0, 3).map((p) => (
            <span key={p.id} className="rounded-[6px] shadow-[0_0_0_2px_var(--color-bg)]">
              <Logo provider={p} size={20} className="rounded-[5px]" />
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          {label} {summarizeNames(providers.map((p) => p.name))}
        </span>
        <Chevron size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      </button>
      <div id={panelId} hidden={!open} className="flex flex-col gap-2">
        <ul className="flex flex-wrap gap-2">
          {providers.map((p) => (
            <ProviderChip key={p.id} provider={p} title={title} showKind={showKind} />
          ))}
        </ul>
        <Credit />
      </div>
    </div>
  );
}

interface WhereToWatchProps {
  where: WhereToWatchModel;
  title: string;
  isLoggedIn: boolean;
  /** Whether I've saved any streaming services (only matters when signed in). */
  hasServices: boolean;
  /** This title's own URL, to come back to after signing in. */
  selfHref: string;
}

/**
 * Where to watch, directly under the strip: my services first as "Watch on X" buttons, other
 * streaming and rent/buy collapsed (#245 spec §3). Logos are the only colour here.
 */
export default function WhereToWatch({ where, title, isLoggedIn, hasServices, selfHref }: WhereToWatchProps) {
  const rentBuy = <Disclosure label={where.rentBuyLabel} providers={where.rentBuy} title={title} showKind />;

  if (where.state === "none") {
    return (
      <section aria-label="Where to watch">
        <p className="text-sm text-muted">Not available to stream, rent or buy in the US yet.</p>
      </section>
    );
  }

  if (where.state === "rentbuy") {
    return (
      <section aria-label="Where to watch" className="flex flex-col gap-1">
        <p className="text-sm text-muted">Not streaming right now.</p>
        {rentBuy}
      </section>
    );
  }

  if (where.state === "streaming") {
    const lead = isLoggedIn && hasServices ? "Not on your services. Streaming on:" : "Streaming on:";
    return (
      <section aria-label="Where to watch" className="flex flex-col gap-2">
        <div className="flex max-w-[640px] flex-wrap items-baseline justify-between gap-x-4 text-sm text-muted">
          <p>{lead}</p>
          {!isLoggedIn ? (
            <Link href={`/login?callbackUrl=${encodeURIComponent(selfHref)}`} className="inline-flex min-h-11 items-center text-text underline">
              Sign in to see your services first
            </Link>
          ) : (
            !hasServices && (
              <Link href="/profile" className="inline-flex min-h-11 items-center text-text underline">
                Add your services
              </Link>
            )
          )}
        </div>
        <ul className="flex flex-wrap gap-2">
          {where.chips.map((p) => (
            <ProviderChip key={p.id} provider={p} title={title} />
          ))}
        </ul>
        <Disclosure label="Also on" providers={where.alsoOn} title={title} />
        {rentBuy}
      </section>
    );
  }

  return (
    <section aria-label="Where to watch" className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {where.watchOn.map((p) => (
          <WatchOnButton key={p.id} provider={p} title={title} />
        ))}
      </div>
      <div className="flex flex-col">
        <Disclosure label="Also on" providers={where.alsoOn} title={title} />
        {rentBuy}
      </div>
    </section>
  );
}
