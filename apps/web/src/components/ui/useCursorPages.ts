"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface CursorPage<T> {
  items: T[];
  /** Where the next page starts, or null on the last page. */
  next: string | null;
}

/**
 * Real previous / next pages over a newest-first keyset API (which only knows "after this cursor"): the cursor of every page already
 * visited is kept, so going back re-asks the server for exactly that page. Any change of `key` (search, filter, tab) starts again at
 * page 1; the previous rows stay visible (with `loading`) until the new answer arrives. Answers that arrive after a newer request are
 * ignored.
 */
export function useCursorPages<T>(fetchPage: (cursor: string | undefined) => Promise<CursorPage<T>>, key: string) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [answeredKey, setAnsweredKey] = useState<string | null>(null);
  const [paging, setPaging] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const cursors = useRef<(string | undefined)[]>([undefined]);
  const seq = useRef(0);
  const fetchRef = useRef(fetchPage);
  useEffect(() => {
    fetchRef.current = fetchPage;
  });

  const load = useCallback(async (target: number, forKey: string) => {
    const mine = ++seq.current;
    try {
      const res = await fetchRef.current(cursors.current[target - 1]);
      if (mine !== seq.current) return;
      cursors.current[target] = res.next ?? undefined;
      cursors.current.length = target + 1;
      setRows(res.items);
      setPage(target);
      setHasNext(res.next !== null);
      setError(null);
    } catch (e) {
      if (mine === seq.current) setError(e);
    } finally {
      if (mine === seq.current) {
        setAnsweredKey(forKey);
        setPaging(false);
      }
    }
  }, []);

  useEffect(() => {
    cursors.current = [undefined];
    void load(1, key);
  }, [key, load]);

  return {
    rows,
    page,
    hasNext,
    loading: paging || answeredKey !== key,
    error,
    goTo: (p: number) => {
      setPaging(true);
      void load(p, key);
    },
    reload: () => {
      setPaging(true);
      void load(page, key);
    },
  };
}
