"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import TrailerBand from "@/components/ui/TrailerBand";
import TrailerModal from "@/components/movies/TrailerModal";
import type { RateKind } from "@/lib/detailRating";

/** The 44px Trailer band on the title page's backdrop or poster, and the trailer it plays. */
export default function TitleTrailer({ kind, id, title, size = "hero" }: { kind: RateKind; id: number; title: string; size?: "grid" | "hero" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TrailerBand title={title} size={size} onClick={() => setOpen(true)} />
      {/* In the body, not here: the sheet's slide-in makes it the containing block for fixed elements. */}
      {open &&
        createPortal(<TrailerModal movieId={id} movieTitle={title} mediaType={kind} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
