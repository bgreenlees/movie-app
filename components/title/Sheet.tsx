"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";

/** The title page shown over the grid gets this, so "Not for me" and "More like this" can close or replace it. */
const SheetContext = createContext<{ close: () => void } | null>(null);
export function useSheet() {
  return useContext(SheetContext);
}

// Only while the URL is a title page. After a link out of the sheet (a cast member, say) Next.js
// keeps this slot's last page, so the sheet hides itself rather than covering the new page.
const TITLE_PATH = /^\/(movie|tv)\/\d+/;

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/**
 * The frame for the title page shown over the grid (#245 spec §1): a sheet from the bottom on
 * phones, a centred panel on wider screens, the page behind dimmed. Close (✕, Esc, a tap on the
 * dimmed page, or a swipe down on phones) goes back, so the grid is exactly where it was.
 */
export default function Sheet({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const open = TITLE_PATH.test(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    router.back();
  }, [router]);

  // A new title in the same sheet ("More like this" replaces the URL) can be closed again.
  useEffect(() => {
    closing.current = false;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  // Focus moves to ✕ on open and goes back to the poster on close. The page behind can't scroll.
  useEffect(() => {
    if (!open) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, [open]);

  // Esc closes; Tab stays inside the sheet.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // Let an open trailer (or other dialog on top) close first.
        if (document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 1) return;
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.hasAttribute("hidden") && el.offsetParent !== null
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panelRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;

  // Swipe down on phones: only when the sheet is scrolled to the top.
  const onTouchStart = (e: React.TouchEvent) => {
    dragStart.current = (scrollRef.current?.scrollTop ?? 0) <= 0 ? e.touches[0].clientY : null;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (dragStart.current === null) return;
    setDrag(Math.max(0, e.touches[0].clientY - dragStart.current));
  };
  const onTouchEnd = () => {
    if (dragStart.current !== null && drag > 96) close();
    dragStart.current = null;
    setDrag(0);
  };

  return (
    <SheetContext.Provider value={{ close }}>
      <div className="fixed inset-0 z-50">
        <div aria-hidden="true" className="absolute inset-0 bg-black/70" onClick={close} />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-title"
          style={drag ? { transform: `translateY(${drag}px)` } : undefined}
          className="absolute inset-x-0 bottom-0 top-3 overflow-hidden rounded-t-sheet bg-bg shadow-pop transition-transform duration-200 ease-overlay starting:translate-y-full motion-reduce:transition-none sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:top-6 sm:w-[min(1120px,calc(100vw-64px))] sm:-translate-x-1/2 sm:rounded-sheet sm:starting:translate-y-6"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain">
            {children}
          </div>
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 z-10 h-1 w-9 -translate-x-1/2 rounded-full bg-white/60 sm:hidden" />
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white transition-colors duration-150 hover:bg-black/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:right-4 sm:top-4"
          >
            <X size={22} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </SheetContext.Provider>
  );
}
