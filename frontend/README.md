# EventGate frontend

React 18 + TypeScript + Vite, TanStack Query, React Router. One app, a route per role, mobile-first, with a live
board for tablets and large displays.

| Role      | Routes                                                            | What they do                                                   |
| --------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| attendee  | `/events`, `/tickets`                                             | browse events, book a ticket, show the QR code (works offline) |
| staff     | `/scan`                                                           | scan QR codes at the gate, offline queue with auto-sync        |
| organizer | `/admin`, `/admin/events/:id`, `/admin/events/:id/board`, `/scan` | live report, CSV export, full-screen live board                |

## Run

Needs Node 18+ and the Django API running on `localhost:8000`.

```bash
npm install
npm run dev        # http://localhost:5173, /api is proxied to Django
npm run typecheck
npm run build
npm run preview    # serves the production build (the service worker only runs here, not in dev)
```

## What this app is built for

| Requirement                                                 | How it is handled                                                                                                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route per user role, mobile-first                           | `RequireRole` guards, role-specific navigation, CSS written mobile-first                                                                                                  |
| TanStack Query with clear loading, error and offline states | hooks in `src/api/hooks.ts`; `Loading`, `ErrorState`, offline banner; `offlineFirst` queries; 4xx not retried, network errors retried                                     |
| Screens for tablets and large displays                      | grid layouts from 768px, larger type and targets from 1200px, and the live board (`/admin/events/:id/board`) with `clamp()`-sized numbers readable from a distance        |
| Recover by themselves after network drops                   | the board polls every 5 s, keeps the last data on screen with a "Reconnecting..." status and catches up on reconnect; scans made offline are queued and replayed in order |
| Accessibility                                               | skip link, labelled forms, 44px targets (48px on large screens), `aria-live` scan results that do not rely on colour alone, visible focus, reduced motion, dark mode      |
| Performance on low-end phones                               | every screen is its own chunk (a phone downloads only its role's code), the camera library loads only when the camera starts, vendor chunks cache across deploys          |
| PWA                                                         | web app manifest and a service worker that caches the app shell, so the app opens without signal                                                                          |
| Typed API                                                   | hand-written types in `src/api/types.ts`; `npm run gen:api` generates `src/api/schema.d.ts` from the OpenAPI schema of the Django API                                     |

## Design decisions

- **Offline data:** only the attendee's own tickets are persisted (localStorage), so the QR code opens at a venue without signal. Events, reports and anything with personal data stay in memory.
- **Scan queue (`src/lib/scanQueue.ts`):** scans that fail because of the network are stored and replayed in order. Replaying is safe because the server's check-in is idempotent. Scans the server rejects are dropped from the queue and shown to the staff member.
- **Service worker (`public/sw.js`):** pages are network-first (a new deploy shows up immediately) and fall back to the cached shell offline; hashed assets are cache-first. API calls are never cached by the worker.
- **Auth refresh:** one in-flight refresh shared by concurrent requests; a refresh that fails because of the network does not log the user out.
- **Board:** a separate route without app chrome, with a wake lock (where the browser allows it) and a full-screen button, for a wall display or a tablet on a stand.

## Generate the API types

With the Django API running locally:

```bash
npm install
npm run gen:api
```

This writes `src/api/schema.d.ts`. The hand-written types stay the source of truth until the generated file is
reviewed and committed.

## Device and performance testing

Automated checks do not replace a real phone. Record what you actually tested; do not fill rows you did not run.

**Checklist (run it against the deployed HTTPS URL, so the camera works):**

1. Log in as attendee on a phone, book a ticket, open _My tickets_, switch on airplane mode and reload: the QR code must still open.
2. Log in as staff, scan a ticket with the camera, then repeat with airplane mode on and turn it off again: the queued scan must sync by itself.
3. Open the live board on a tablet or a desktop browser in full screen, turn the network off for a minute and on again: the status must change to "Reconnecting..." and back to "Live" without touching the screen.
4. Install the app (browser menu, _Install app_ or _Add to Home screen_) and open it offline.

**Device log**

| Device | Browser | Scenario | Result | Notes |
| ------ | ------- | -------- | ------ | ----- |
|        |         |          |        |       |

**Lighthouse (Chrome DevTools, Lighthouse tab, Mobile, incognito window)**

| Page               | Performance | Accessibility | Best practices | Notes                                                                                                |
| ------------------ | ----------- | ------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| /login             | 100         | 100           | 100            | Mobile, Navigation mode, simulated throttling, Chrome <versi>, Incognito, 9 Dec 2026, 1 run. SEO 100 |
| /events (attendee) | 100         | 100           | 100            | Same settings, logged in as demo attendee, 1 run. SEO 100                                            |

## Known limitations

- Tokens live in `localStorage` (simple, but readable by any XSS). An httpOnly-cookie flow would be stricter.
- Events and ticket types are created in the Django admin; the API has no endpoints for them yet.
- No end-to-end browser tests yet (for example Playwright with the API mocked).
- Phones need HTTPS (or localhost) to open the camera. The manual code field works anywhere.

## Deploy (static hosting, e.g. Render Static Site)

Build command `npm install && npm run build`, publish directory `dist`, rewrite `/* -> /index.html`, and set
`VITE_API_URL` to the API origin. On the API set `CORS_ALLOWED_ORIGINS` to the frontend URL.
