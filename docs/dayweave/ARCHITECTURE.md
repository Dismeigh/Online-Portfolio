# DayWeaver — architecture

- **Page:** `dist/dayweave/` — `index.html`, `weave.js` (the app), `dayweave.css` (design tokens + components), `sw.js` (its own service worker, scope `/dayweave/`, caches the shell only, never `/api/`), `manifest.webmanifest`, `icons/`.
- **API:** `functions/api/dw/[action].js` → `lib/dayweave.js`. Signed-out actions: `join`, `signin`, `signout`, `reset`, `check`, `passkey-options`, `passkey-signin`. Signed-in: `GET me|sessions|passkeys`, `POST profile|household|password|end-session|passkey-new|passkey-add|passkey-remove`.
- **Owner tools:** `dist/dashboard/dayweave/` + `functions/api/admin/dayweave.js` (dashboard sign-in): make invite links, reset links, cancel unused links.
- **Database:** D1 (`ARCADE` binding), migration 43 in `lib/schema.js`. Tables: `dw_users`, `dw_sessions`, `dw_invites`, `dw_fails`, `dw_passkeys`, `dw_challenges`, `dw_household`.
- **Isolation from the rest of the site:** own cookie (`dw_session`, path `/api/dw`), own users and sessions; the dashboard cookie is never accepted by `/api/dw/*` and the DayWeaver cookie never by `/api/admin/*` (tested).
- **No inline event handlers:** every control uses `data-act`, handled by delegated listeners, so the site's strict CSP applies unchanged.
