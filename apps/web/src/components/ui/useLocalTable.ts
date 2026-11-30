"use client";

import { useMemo, useState } from "react";

/** Persian/Arabic forms of letters and digits read the same in a search box. */
export function foldFa(s: string): string {
  return s
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

/**
 * Search and pages over a list that is already loaded in full (small lists: discount codes, plans, invitations). The search matches the
 * text `haystack` returns for an item; a new search goes back to page 1.
 */
export function useLocalTable<T>(items: T[] | null, haystack: (item: T) => string, pageSize = 10) {
  const [query, setQueryRaw] = useState("");
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => {
    if (!items) return null;
    const q = foldFa(query);
    return q ? items.filter((i) => foldFa(haystack(i)).includes(q)) : items;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- haystack is a stable formatter supplied inline
  }, [items, query]);
  const pageCount = filtered ? Math.max(1, Math.ceil(filtered.length / pageSize)) : 1;
  const current = Math.min(page, pageCount);
  return {
    query,
    setQuery: (q: string) => {
      setQueryRaw(q);
      setPage(1);
    },
    page: current,
    setPage,
    pageCount,
    total: filtered?.length ?? 0,
    pageItems: filtered ? filtered.slice((current - 1) * pageSize, current * pageSize) : null,
  };
}
