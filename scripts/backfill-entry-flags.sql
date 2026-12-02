-- Backfill the "Rate it or queue it" flags from today's `status` + `rating`.
-- Spec: docs/specs/rate-or-queue.md §4. Same rules as flagsFromStatus() in lib/entryState.ts;
-- keep the two in step.
--
-- Safe to run more than once. It only touches rows that
--   (a) have no flags yet (all false: created before the columns existed, or by old code), or
--   (b) have flags that disagree with `status` (old code changed the status after a backfill), or
--   (c) break a flag rule: a rating without `seen` (old code rated the row after a backfill), or
--       for TV, `watching` without `in_queue`.
-- So every row the checks below reject is one these UPDATEs repair.
-- New code always writes flags and status together, so it never leaves either kind behind, and
-- this never overwrites a row new code wrote. It never changes `status`, `rating` or any other
-- column, and never deletes a row.
--
-- Run it in the Neon SQL editor (or psql) against the branch you mean. Check the host first.

-- 0. Look first (counts only, no personal data)
SELECT status, rating, count(*) FROM watchlist_entries GROUP BY 1, 2 ORDER BY 1, 2;
SELECT status, rating, count(*) FROM tv_watchlist_entries GROUP BY 1, 2 ORDER BY 1, 2;

BEGIN;

UPDATE watchlist_entries SET
  in_queue   = (status = 'WANT_TO_WATCH'),
  not_for_me = (status = 'NOT_INTERESTED'),
  seen       = (status = 'WATCHED' OR rating IS NOT NULL)
WHERE (NOT in_queue AND NOT seen AND NOT not_for_me)
   OR (rating IS NOT NULL AND NOT seen)
   OR status::text <>
      CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;

UPDATE tv_watchlist_entries SET
  in_queue   = (status IN ('WANT_TO_WATCH', 'WATCHING')),
  watching   = (status = 'WATCHING'),
  not_for_me = (status = 'NOT_INTERESTED'),
  seen       = (status = 'WATCHED' OR rating IS NOT NULL)
WHERE (NOT in_queue AND NOT seen AND NOT not_for_me AND NOT watching)
   OR (rating IS NOT NULL AND NOT seen)
   OR (watching AND NOT in_queue)
   OR status::text <>
      CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN watching THEN 'WATCHING'
           WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;

-- 1. Checks: all four must return 0, otherwise run ROLLBACK; instead of COMMIT;
--    Flags disagree with status:
SELECT count(*) AS movie_drift FROM watchlist_entries WHERE status::text <>
  CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;
SELECT count(*) AS tv_drift FROM tv_watchlist_entries WHERE status::text <>
  CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN watching THEN 'WATCHING'
       WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;
--    A row with no flags left, or a rating without seen:
SELECT count(*) AS movie_invalid FROM watchlist_entries
  WHERE (NOT in_queue AND NOT seen AND NOT not_for_me) OR (rating IS NOT NULL AND NOT seen);
SELECT count(*) AS tv_invalid FROM tv_watchlist_entries
  WHERE (NOT in_queue AND NOT seen AND NOT not_for_me) OR (rating IS NOT NULL AND NOT seen)
     OR (watching AND NOT in_queue);

COMMIT;
