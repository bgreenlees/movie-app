"use client";

import Link from "next/link";
import { heroPrimaryButton } from "@/components/detail/buttonStyles";
import { Plus } from "lucide-react";
import DetailEntryActions from "@/components/detail/DetailEntryActions";

interface TVWatchlistActionProps {
  tvShowId: number;
  tvShowName: string;
  isLoggedIn: boolean;
}

/** The TV detail page's rating and "+ Watchlist" toggle, or "Sign in to add" when signed out. */
export default function TVWatchlistAction({ tvShowId, tvShowName, isLoggedIn }: TVWatchlistActionProps) {
  if (!isLoggedIn) {
    return (
      <Link
        href={`/login?callbackUrl=${encodeURIComponent(`/tv/${tvShowId}`)}`}
        className={heroPrimaryButton}
      >
        <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
        Sign in to add
      </Link>
    );
  }
  return <DetailEntryActions kind="tv" titleId={tvShowId} title={tvShowName} />;
}
