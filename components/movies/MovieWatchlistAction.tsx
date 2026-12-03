"use client";

import Link from "next/link";
import { heroPrimaryButton } from "@/components/detail/buttonStyles";
import { Plus } from "lucide-react";
import DetailEntryActions from "@/components/detail/DetailEntryActions";

interface MovieWatchlistActionProps {
  movieId: number;
  movieTitle: string;
  isLoggedIn: boolean;
}

/** The movie detail page's rating and "+ Watchlist" toggle, or "Sign in to add" when signed out. */
export default function MovieWatchlistAction({ movieId, movieTitle, isLoggedIn }: MovieWatchlistActionProps) {
  if (!isLoggedIn) {
    return (
      <Link
        href={`/login?callbackUrl=${encodeURIComponent(`/movie/${movieId}`)}`}
        className={heroPrimaryButton}
      >
        <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
        Sign in to add
      </Link>
    );
  }
  return <DetailEntryActions kind="movie" titleId={movieId} title={movieTitle} />;
}
