# EventGate frontend

React 18 + TypeScript + Vite, TanStack Query, React Router. One app, a route per role.

| Role | Routes | What they do |
|---|---|---|
| attendee | `/events`, `/tickets` | browse events, book a ticket, show QR (works offline) |
| staff | `/scan` | scan QR codes at the gate, offline queue with auto-sync |
| organizer | `/admin`, `/admin/events/:id`, `/scan` | live report (polls every 5s), CSV export |

## Run

Needs Node 18+ and the Django API running on `localhost:8000` (with the `/api/auth/me/` endpoint, see below).

```bash
npm install
npm run dev        # http://localhost:5173, /api is proxied to Django
npm run typecheck
npm run build
```

## Manual test flow

1. Attendee: sign up at `/signup`, book a ticket at `/events`, open `/tickets`.
2. In another browser profile (or private window) log in as a `staff` user assigned to that event (Django admin).
3. On `/scan` paste the attendee's code in the manual field (use "Can't scan? Show the code" -> Copy) and press *Check in*. A second scan shows "Already checked in".
4. Offline: in DevTools -> Network switch to *Offline*, scan again. The scan is queued; go back online and it syncs.
5. Organizer: open `/admin/events/<id>` and watch the numbers move; try the CSV export, then look at the audit log in Django admin.

## Design decisions

- **Role routing:** `RequireRole` guards each route; the role comes from `/api/auth/me/`. The backend is still the source of truth for permissions, the guard is only UX.
- **Server state in TanStack Query:** hooks in `src/api/hooks.ts`, mutations invalidate the affected queries. 4xx errors are not retried, network errors are.
- **Offline:** queries use `networkMode: "offlineFirst"`. Only the attendee's own tickets are persisted to localStorage, so the QR code opens with no signal. The staff profile is cached so the scanner reopens offline.
- **Scan queue (`src/lib/scanQueue.ts`):** failed-by-network scans go to localStorage and replay in order when connectivity returns. Replaying is safe because the server's check-in is idempotent. Server-rejected scans are dropped from the queue and shown to the staff member.
- **Auth refresh:** one in-flight refresh shared by concurrent requests; an offline refresh failure does not log the user out.
- **Typed API:** hand-written types in `src/api/types.ts`. A natural next step is generating them from the drf-spectacular schema (`/api/schema/`) with `openapi-typescript`.
- **Accessibility:** labelled form fields, 44px tap targets, `aria-live` scan results that do not rely on colour alone, reduced-motion and dark-mode support.

## Known limitations

- Tokens live in `localStorage` (simple, but readable by any XSS). An httpOnly-cookie flow would be stricter.
- Events and ticket types are created in the Django admin; the API has no endpoints for them yet.
- Phones need HTTPS (or localhost) to open the camera. The manual code field works anywhere.

## Deploy (static hosting, e.g. Render Static Site)

Build command `npm install && npm run build`, publish directory `dist`, add a rewrite `/* -> /index.html`,
and set `VITE_API_URL` to the API origin. On the API set `CORS_ALLOWED_ORIGINS` to the frontend URL.
