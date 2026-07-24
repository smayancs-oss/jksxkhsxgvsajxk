# Dashboard API

This folder no longer serves the dashboard UI. The UI lives in `/website`
(deployed separately, e.g. on Vercel) — see that project's README.

What's left here is a small JSON API (`dashboard/api/`) that the website calls
for anything it can't know on its own: live guild/member roles, and data from
the bot's JSON stores (tickets, suggestions, mod logs, config/modules).

## Running

Starts automatically with the bot (`index.js` calls `startDashboard(client)`
once the client is ready) on `DASHBOARD_PORT` (default `3001`).

Required env vars — see `.env`:
- `DASHBOARD_API_KEY` — shared secret the website must send as `x-api-key`. Every
  request without a matching key is rejected with 401.
- `DASHBOARD_CORS_ORIGINS` — comma-separated list of origins allowed to call this
  API directly from a browser. Server-to-server calls (e.g. from the website's
  Next.js server) aren't subject to CORS at all — only the API key gates those.
- `GUILD_ID` — which guild's roles/data this API reflects.

## Security model

- **Authentication of the caller** (is this really our website's backend?) —
  the `x-api-key` header, checked in `api/auth.js#requireApiKey`.
- **Authorization of the acting user** (does *this Discord user* have
  permission?) — every request that reads or changes staff-facing data
  includes an `actingUserId`. The API live-fetches that member from the guild
  and re-derives their tier from their actual roles (`api/auth.js#requireLiveTier`)
  on *every* request — it never trusts a tier the website cached in its own
  session cookie. This mirrors the trust boundary that mattered in the old
  in-process dashboard, just moved to an explicit re-check since the caller is
  now a separate service.

## Endpoints

All under `/api`, all requiring `x-api-key`:

| Method | Path | Min tier | Notes |
|---|---|---|---|
| GET | `/members/:userId/tier` | — | Used right after website login |
| GET | `/stats` | — | Overview counts |
| GET | `/tickets` | staff | |
| GET | `/tickets/:id` | staff | + action log |
| POST | `/tickets/:id/close` | staff | body: `{ actingUserId }` |
| POST | `/tickets/:id/reopen` | staff | body: `{ actingUserId }` |
| GET | `/suggestions` | staff | |
| GET | `/logs` | staff | mod logs |
| GET | `/config` | staff | |
| POST | `/config/modules/:name` | admin | toggles a feature module |

`GET /health` (no `/api` prefix, no API key) is available for uptime checks.
