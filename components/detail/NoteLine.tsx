"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { cleanNote } from "@/lib/detailRating";

const MAX = 2000;

interface NoteLineProps {
  title: string;
  note: string | null;
  /** Saves the note ("" clears it). Rejects on failure. */
  onSave: (note: string) => Promise<void>;
  /** Shown on the right of "Add a note", in the same row ("Not for me", "Share"). */
  aside?: React.ReactNode;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * The title page's note (the `review` field), #184 option D: a quiet "Add a note" link until
 * tapped, a text box in place of the row while editing (saves on blur and when the page or sheet
 * closes), and a 2-line summary above the row once saved. Nothing here is purple (#245 spec §4).
 */
export default function NoteLine({ title, note, onSave, aside }: NoteLineProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Save an unsaved draft if the card closes (or swaps title) while editing.
  const latest = useRef({ editing, draft, note, onSave });
  useEffect(() => {
    latest.current = { editing, draft, note, onSave };
  });
  useEffect(
    () => () => {
      const l = latest.current;
      if (l.editing && cleanNote(l.draft) !== cleanNote(l.note)) l.onSave(l.draft).catch(() => {});
    },
    []
  );

  useEffect(() => {
    if (editing) textRef.current?.focus();
  }, [editing]);

  async function save() {
    if (cleanNote(draft) === cleanNote(note)) {
      setEditing(false);
      return;
    }
    setSaveState("saving");
    try {
      await onSave(draft);
      setSaveState("saved");
      setEditing(false);
    } catch {
      setSaveState("failed");
    }
  }

  if (editing) {
    return (
      <div className="mt-2 w-full">
        <textarea
          ref={textRef}
          rows={3}
          maxLength={MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          aria-label={`Your note on ${title}`}
          placeholder="A note for yourself: what you thought, who recommended it…"
          className="w-full rounded-control border border-border bg-bg px-3 py-2 text-sm text-text focus-visible:outline-focus"
        />
        <div className="mt-1 flex justify-between text-xs text-muted">
          <span aria-live="polite">
            {saveState === "saving" && "Saving…"}
            {saveState === "failed" && (
              <button type="button" onClick={save} className="inline-flex h-11 items-center underline">
                Couldn&apos;t save. Retry
              </button>
            )}
          </span>
          <span>
            {draft.length}/{MAX}
          </span>
        </div>
      </div>
    );
  }

  const saved = cleanNote(note);
  return (
    <div className={saved ? "mt-2" : "mt-1"}>
      {saved ? (
        <>
          <button
            type="button"
            onClick={() => {
              setDraft(note ?? "");
              setEditing(true);
            }}
            aria-label={`Edit your note on ${title}`}
            className="flex w-full items-start gap-2 rounded-control border border-border bg-surface-2 px-3 py-2 text-left text-sm italic text-text"
          >
            <span className="line-clamp-2 flex-1">{saved}</span>
            <span className="shrink-0 text-xs not-italic text-muted underline">Edit</span>
          </button>
          {aside && <div className="mt-1 flex flex-wrap items-center gap-x-4">{aside}</div>}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4">
          <button
            type="button"
            onClick={() => {
              setDraft("");
              setEditing(true);
            }}
            className="inline-flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted hover:text-text"
          >
            <Pencil size={16} strokeWidth={2} aria-hidden="true" />
            Add a note
          </button>
          {aside}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {saveState === "saved" ? "Note saved" : ""}
      </span>
    </div>
  );
}
