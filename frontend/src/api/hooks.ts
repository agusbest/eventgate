import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const qk = {
  events: ["events"] as const,
  event: (id: number) => ["event", id] as const,
  registrations: ["registrations"] as const,
  report: (id: number) => ["report", id] as const,
};

export const useEvents = () => useQuery({ queryKey: qk.events, queryFn: () => api.events() });

export const useEvent = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.event(id), queryFn: () => api.event(id), enabled });

export const useRegistrations = () =>
  useQuery({ queryKey: qk.registrations, queryFn: () => api.registrations() });

/** Live numbers for the organizer: polls every 5s while the tab is visible. */
export const useEventReport = (id: number, enabled = true) =>
  useQuery({
    queryKey: qk.report(id),
    queryFn: () => api.report(id),
    enabled,
    refetchInterval: 5000,
  });

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ticketTypeId: number) => api.register(ticketTypeId),
    networkMode: "always", // fail fast when offline instead of silently pausing a purchase
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.registrations });
    },
  });
}
