import { QueryClient } from "@tanstack/react-query";
import type { Query } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { ApiError } from "../api/client";

const DAY = 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: DAY, // must be >= persist maxAge
      networkMode: "offlineFirst", // serve cached data when offline instead of erroring
      retry: (count, error) => {
        // Don't retry 4xx (permissions, validation); retry network/5xx a couple of times.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return count < 2;
      },
    },
  },
});

export const PERSIST_KEY = "eventgate.rq";
export const persister = createSyncStoragePersister({ storage: window.localStorage, key: PERSIST_KEY });

/**
 * Only the attendee's own tickets are persisted, so the QR code still opens at a venue with no signal.
 * Everything else (events, reports, PII-bearing data) stays in memory.
 */
export const persistOptions = {
  persister,
  maxAge: DAY,
  buster: "v1",
  dehydrateOptions: {
    shouldDehydrateQuery: (query: Query) =>
      query.state.status === "success" && query.queryKey[0] === "registrations",
  },
};

export function clearPersistedCache() {
  queryClient.clear();
  window.localStorage.removeItem(PERSIST_KEY);
}
