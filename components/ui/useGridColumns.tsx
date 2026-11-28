"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { POSTER_GRID_CLASS } from "@/lib/posterGrid";
import { DEFAULT_COLUMNS, countColumns, picksForColumns } from "@/lib/pickCount";

/**
 * Measures how many columns the shared poster grid has right now (it's
 * `auto-fill`, so only the browser knows) and how many picks make complete
 * rows. Render `probe` in the same container as the picks grid: it's an empty
 * zero-height grid with the same classes, present while picks are still
 * loading, so the count is known before the first draw.
 */
export function useGridColumns() {
  const [cols, setCols] = useState(DEFAULT_COLUMNS);
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    const measure = () => {
      const n = countColumns(getComputedStyle(el).gridTemplateColumns);
      if (n) setCols(n);
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(el);
    }
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);

  const probe = (
    <div
      ref={ref}
      aria-hidden="true"
      className={POSTER_GRID_CLASS}
      style={{ height: 0, overflow: "hidden", visibility: "hidden" }}
    >
      <div />
    </div>
  );
  return { cols, count: picksForColumns(cols), probe };
}
