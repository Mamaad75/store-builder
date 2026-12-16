'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { StoreAttention } from '@store-builder/shared/modules/orders/abandoned';
import { getAttention } from '@/client/api';

/** How often the menu badges are refreshed while the page is visible. */
export const ATTENTION_POLL_MS = 60_000;

interface Ctx {
  attention: StoreAttention | null;
  /** Read the counts again now (e.g. after confirming an order). */
  refresh: () => void;
}

const AttentionContext = createContext<Ctx>({ attention: null, refresh: () => {} });
export const useStoreAttention = () => useContext(AttentionContext);

/**
 * The store menu's badges: new orders to confirm, receipts to review and abandoned carts. Read when the admin opens, on every page
 * change, when the tab comes back into view, and every minute while it is visible. A failed read keeps the last counts (never an error
 * in the menu). Only for people who may see orders (`enabled`).
 */
export function StoreAttentionProvider({ storeId, enabled, pathname, children }: { storeId: string; enabled: boolean; pathname: string; children: ReactNode }) {
  const [attention, setAttention] = useState<StoreAttention | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(() => {
    if (!enabled || busy.current || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    busy.current = true;
    getAttention(storeId)
      .then(setAttention)
      .catch(() => {})
      .finally(() => {
        busy.current = false;
      });
  }, [storeId, enabled]);

  useEffect(() => {
    refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(refresh, ATTENTION_POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, [enabled, refresh]);

  return <AttentionContext.Provider value={{ attention, refresh }}>{children}</AttentionContext.Provider>;
}

/** The orders badge counts what needs the merchant: new orders to confirm and receipts to review. */
export const ordersBadge = (a: StoreAttention | null) => (a ? a.newOrders + a.receiptsToReview : 0);
