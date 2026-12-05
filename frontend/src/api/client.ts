import type {
  CheckInResult, EventItem, EventReport, Me, Registration, SignupPayload, TokenPair,
} from "./types";

const BASE: string = import.meta.env.VITE_API_URL ?? "";

// ---------------------------------------------------------------- tokens
const ACCESS = "eventgate.access";
const REFRESH = "eventgate.refresh";

export const hasTokens = (): boolean => Boolean(localStorage.getItem(REFRESH));
const getAccess = () => localStorage.getItem(ACCESS);
const getRefresh = () => localStorage.getItem(REFRESH);
export function setTokens(access: string, refresh: string) {
  localStorage.setItem(ACCESS, access);
  localStorage.setItem(REFRESH, refresh);
}
export function clearTokens() {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
}

let onAuthFailure: () => void = () => {};
export function setAuthFailureHandler(fn: () => void) {
  onAuthFailure = fn;
}

// ---------------------------------------------------------------- errors
export class ApiError extends Error {
  status: number; // 0 means "network unavailable"
  body: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export const isNetworkError = (e: unknown): boolean => e instanceof ApiError && e.status === 0;

export function errorMessage(e: unknown): string {
  if (isNetworkError(e)) return "Can't reach the server. Check your connection.";
  return e instanceof Error ? e.message : "Something went wrong.";
}

/** DRF returns {detail: "..."} or {field: ["msg", ...]}; flatten both into one line. */
function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (typeof b.detail === "string") return b.detail;
    const parts: string[] = [];
    for (const [key, value] of Object.entries(b)) {
      const msg = Array.isArray(value) ? value.join(" ") : typeof value === "string" ? value : "";
      if (msg) parts.push(key === "non_field_errors" ? msg : `${key}: ${msg}`);
    }
    if (parts.length) return parts.join(" · ");
  }
  return fallback;
}

// ---------------------------------------------------------------- transport
async function raw(path: string, init: RequestInit, auth: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = getAccess();
  if (auth && token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(BASE + path, { ...init, headers });
  } catch {
    throw new ApiError(0, "Network unavailable");
  }
}

type RefreshResult = "ok" | "invalid" | "network";
let refreshing: Promise<RefreshResult> | null = null;

function refreshAccess(): Promise<RefreshResult> {
  const refresh = getRefresh();
  if (!refresh) return Promise.resolve("invalid");
  if (!refreshing) {
    refreshing = (async (): Promise<RefreshResult> => {
      try {
        const res = await raw("/api/auth/refresh/", { method: "POST", body: JSON.stringify({ refresh }) }, false);
        if (!res.ok) return "invalid";
        const data = (await res.json()) as { access: string };
        localStorage.setItem(ACCESS, data.access);
        return "ok";
      } catch {
        return "network"; // offline: keep the session, retry later
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

interface Options {
  auth?: boolean;
  parse?: "json" | "blob";
}

async function request<T>(path: string, init: RequestInit = {}, opts: Options = {}): Promise<T> {
  const auth = opts.auth ?? true;
  let res = await raw(path, init, auth);

  if (res.status === 401 && auth && getRefresh()) {
    const result = await refreshAccess();
    if (result === "ok") {
      res = await raw(path, init, auth);
    } else if (result === "invalid") {
      clearTokens();
      onAuthFailure();
    } else {
      throw new ApiError(0, "Network unavailable");
    }
  }

  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, messageFrom(body, res.statusText || `Error ${res.status}`), body);
  }
  if (res.status === 204) return undefined as T;
  if (opts.parse === "blob") return (await res.blob()) as T;
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ---------------------------------------------------------------- endpoints
export const api = {
  login: (username: string, password: string) =>
    request<TokenPair>("/api/auth/token/", json("POST", { username, password }), { auth: false }),
  signup: (payload: SignupPayload) =>
    request<unknown>("/api/auth/signup/", json("POST", payload), { auth: false }),
  me: () => request<Me>("/api/auth/me/"),

  events: () => request<EventItem[]>("/api/events/"),
  event: (id: number) => request<EventItem>(`/api/events/${id}/`),
  report: (id: number) => request<EventReport>(`/api/events/${id}/report/`),
  exportCsv: (id: number) => request<Blob>(`/api/events/${id}/export/`, {}, { parse: "blob" }),

  registrations: () => request<Registration[]>("/api/registrations/"),
  register: (ticketTypeId: number) =>
    request<Registration>("/api/registrations/", json("POST", { ticket_type: ticketTypeId })),

  checkIn: (token: string) => request<CheckInResult>("/api/checkin/", json("POST", { token })),
};
