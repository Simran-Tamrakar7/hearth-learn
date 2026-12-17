"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readScopedRaw, subscribeUserScope, writeScopedRaw } from "@/lib/userScope";
import { levelFilterStoreKey, parseLevelFilter, type LevelFilter } from "@/app/manuals/features/levels";

const EVENT = "hearth_level_filter_updated";

function subscribe(onChange: () => void) {
  const offScope = subscribeUserScope(onChange);
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    offScope();
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Per-manual, per-user chapter level selection (localStorage via userScope). Server render = "all". */
export function useLevelFilter(manualId: string): [LevelFilter, (next: LevelFilter) => void] {
  const key = levelFilterStoreKey(manualId);
  const raw = useSyncExternalStore(
    subscribe,
    () => readScopedRaw(key),
    () => null
  );
  const set = useCallback(
    (next: LevelFilter) => {
      writeScopedRaw(key, next);
      window.dispatchEvent(new Event(EVENT));
    },
    [key]
  );
  return [parseLevelFilter(raw), set];
}
