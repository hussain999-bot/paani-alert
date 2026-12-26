# Paani Alert

A civic reporting web app for Karachi's water and rain problems. Residents report leaks, flooded streets, no-water supply and overflowing water with a photo and a map pin; the public tracks every report on a live map from **New → In progress → Fixed**; and residents who run dry can join a **water tanker queue** and watch their live position and estimated arrival.

**Gemini Vision (bonus):** the backend sends each report photo to Gemini, which rates urgency from 1 to 5 with a short reason. If no API key is set (or Gemini fails), the backend falls back to a rule-based estimate, so reporting never breaks.

Everything runs locally with **zero accounts and zero API keys** — SQLite, local photo storage and rule-based urgency are the defaults. Gemini, Supabase Storage and Supabase Postgres are optional upgrades enabled purely through environment variables.

---

## Features

| Area | What it does |
| --- | --- |
| **Report an issue** (`/report`) | Photo upload (camera on mobile, drag-and-drop on desktop) with preview, problem type, optional description, "Use my current location" via browser GPS, or tap/drag a pin on the map. Reverse-geocodes the pin to prefill the address. |
| **AI urgency** | Photo is sent to Gemini in a background task; the success screen and the map poll until the rating arrives. Shows score 1–5, label, reason and whether it was AI-rated or an automatic estimate. |
| **Live map** (`/map`) | Leaflet + OpenStreetMap (no API key). Colour-coded markers (red = New, amber = In progress, green = Fixed; urgent new reports pulse), filters by status and problem type, report list, detail drawer with photo, urgency, timeline and shareable deep links (`/map?report=ID`). Auto-refreshes every 5 s. |
| **Water tanker queue** (`/tanker`) | Submit a request (name, phone, address, optional notes and GPS) → instantly get a token number, live queue position, how many are ahead, and an estimated wait. Shareable status link (`/tanker?id=ID`), saves your request in the browser, auto-refreshes every 5 s. |
| **Admin dashboard** (`/admin`) | Passcode-protected. Reports tab: live stats, filters, move reports between New / In progress / Fixed (reopen allowed) with an optional note added to the public timeline. Tanker queue tab: dispatch, mark delivered, or cancel requests; queue positions and ETAs recalculate automatically. |
| **Landing page** (`/`) | Live map preview with the latest urgent report, live stat cards, how it works, recent reports, feature highlights and tanker CTA. |

### Reliability & UX details

- Photos are validated with Pillow, auto-rotated, resized (max edge 1600 px), re-encoded to JPEG (quality 82) and **EXIF-stripped** (including GPS) before storage — max upload 6 MB.
- Stale-while-revalidate queries (TanStack Query) keep the last data visible while polling in the background, with inline error banners and Retry buttons when the API is unreachable.
- If Supabase Storage upload fails, the photo automatically falls back to local disk storage.
- If Gemini is not configured, times out, or returns anything unexpected, urgency silently falls back to a rule-based score.
- Tanker and report endpoints validate phone numbers, coordinates (inside Karachi bounds) and state transitions (invalid transitions return `409`).
- Maps are driven by Leaflet directly (no `react-leaflet`): each map is created in an effect and fully removed in its cleanup. That makes them safe with Next.js 16's `<Activity>` route caching, which hides pages instead of unmounting them and re-runs effects when you navigate back (the earlier `react-leaflet` `MapContainer` destroyed its map on hide and crashed on return with `appendChild` / "Map container is being reused").
- Responsive from 390 px phones up to desktop, keyboard-accessible controls, visible focus rings, `aria-live` toasts via Sonner, skeleton loaders, English-only copy.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript, Tailwind CSS 4.3, TanStack Query, Leaflet 1.9 (imperative, no react-leaflet), lucide-react, Sonner |
| Backend | Python 3.15 + FastAPI, SQLAlchemy 2, Pydantic 2, Pillow, httpx, uvicorn |
| Database | SQLite locally (zero setup) → Supabase Postgres (PostgreSQL) in production |
| Photo storage | Local `backend/uploads/` → Supabase Storage bucket in production |
| AI | Google Gemini REST API (`gemini-3.5-flash-lite` by default), server-side only |
| Map tiles | OpenStreetMap standard tiles (free, no key) |

---

## Project structure

```
paani-alert/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, /uploads static mount, /api/health, /api/meta
│   │   ├── config.py          # env loading and defaults
│   │   ├── database.py        # SQLAlchemy engine/session (SQLite or Postgres)
│   │   ├── models.py          # Report, ReportUpdate, TankerRequest
│   │   ├── schemas.py         # Pydantic request/response models
│   │   ├── deps.py            # X-Admin-Passcode dependency
│   │   ├── storage.py         # image validation/compression + local/Supabase save
│   │   ├── ai.py              # Gemini Vision call, fallback, background/inline task
│   │   └── routers/
│   │       ├── reports.py     # public report endpoints
│   │       ├── tankers.py     # public tanker endpoints + queue helpers
│   │       └── admin.py       # login, report statuses, tanker dispatch
│   ├── index.py               # Vercel Functions entrypoint (exports the FastAPI app)
│   ├── .python-version        # Python version used on Vercel (3.13)
│   ├── tests/smoke_test.py    # end-to-end API smoke test
│   ├── seed.py                # demo data + placeholder photos
│   ├── requirements.txt
│   ├── .env.example           # copy to .env
│   ├── .env.remote.example    # copy to .env.remote (Supabase targets for live seeding)
│   └── data/ · uploads/       # SQLite DB + local photos (git-ignored)
├── frontend/
│   ├── src/app/               # routes: /, /report, /map, /tanker, /admin
│   ├── src/components/        # report form, map, drawer, tanker client, admin dashboard, header/footer
│   ├── src/lib/               # api client, types, formatting, geo + photo resize helpers
│   ├── next.config.ts
│   └── .env.local             # NEXT_PUBLIC_API_URL
├── start-paani.ps1            # one-command Windows launcher (API + website in separate windows)
└── stop-paani.ps1             # frees ports 3000 and 8000
```

---

## Quick start (local, zero accounts)

Prerequisites: **Python 3.11+** (tested on 3.15) and **Node.js 20+** (tested on 26) with npm. On Windows the Python launcher is `py`; on macOS/Linux use `python3`.

### Easiest way (Windows): one-command launcher

From the `paani-alert` folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-paani.ps1
```

It checks/creates the Python virtualenv, `backend/.env`, demo data, `node_modules` and `frontend/.env.local` as needed, then opens **two separate PowerShell windows** — one for the API (port 8000) and one for the website (port 3000) — waits until both respond, and opens <http://localhost:3000> in your browser. **Keep both windows open while using the site**; close them (or run `.\stop-paani.ps1`) to stop the servers. Add `-NoBrowser` to skip opening the browser. The launcher runs the API without auto-reload, so after editing backend code or `backend\.env`, run `.\stop-paani.ps1` and start again. The manual steps below do the same thing by hand.

### Manual setup

#### 1. Backend

```powershell
cd paani-alert\backend

# create an isolated environment and install dependencies
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# configure (defaults work as-is)
Copy-Item .env.example .env

# optional: load demo data — 10 reports across Karachi + 6 tanker requests
.\.venv\Scripts\python.exe seed.py --reset

# run the API on http://localhost:8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

macOS/Linux equivalents: `python3 -m venv .venv`, `source .venv/bin/activate`, `pip install -r requirements.txt`, `cp .env.example .env`, `python seed.py --reset`, `uvicorn app.main:app --reload --port 8000`.

Check it is up: open <http://localhost:8000/api/health> — you should see `{"status":"ok","ai_enabled":false,"storage":"local","database":"sqlite"}`. Interactive API docs are at <http://localhost:8000/docs>.

#### 2. Frontend

Open a second terminal:

```powershell
cd paani-alert\frontend
npm install
Copy-Item .env.example .env.local   # already present locally; sets NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Open <http://localhost:3000>.

- Landing page: <http://localhost:3000>
- Report an issue: <http://localhost:3000/report>
- Live map: <http://localhost:3000/map>
- Water tanker queue: <http://localhost:3000/tanker>
- Admin dashboard: <http://localhost:3000/admin> — local default passcode **`paani-admin`** (change `ADMIN_PASSCODE` in `backend/.env` before sharing or deploying).

> The frontend fetches data in the browser, so the backend must allow the frontend origin via `CORS_ORIGINS`. The default allows `http://localhost:3000` and `http://127.0.0.1:3000`. If you open the frontend on a LAN IP, add that origin (`http://<ip>:3000`) to `backend/.env`.

#### 3. Useful commands

| Task | Command |
| --- | --- |
| Reset demo data | `cd backend && .\.venv\Scripts\python.exe seed.py --reset` |
| API smoke tests | `cd backend && .\.venv\Scripts\python.exe tests\smoke_test.py` (uses a temporary database; prints `ALL SMOKE TESTS PASSED`) |
| Lint frontend | `cd frontend && npx eslint src` |
| Type-check frontend | `cd frontend && npx tsc --noEmit` |
| Production build | `cd frontend && npm run build && npm run start` |
| Production API (no reload) | `cd backend && .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000` |

---

## Environment variables

### Backend — `backend/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | empty → SQLite at `backend/data/paani.db` | Set to a Postgres URL to use Supabase Postgres, e.g. `postgresql+psycopg://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres` (use the **Session pooler** URI from Supabase → Connect; a plain `postgresql://` URL works too — the backend switches it to `postgresql+psycopg://` automatically). Requires `psycopg[binary]`. |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated frontend origins allowed to call the API. Add your production frontend URL. |
| `CORS_ORIGIN_REGEX` | empty | Optional regex for extra allowed origins (e.g. `https://.*\.vercel\.app` for Vercel deployments). |
| `ADMIN_PASSCODE` | `paani-admin` | Passcode for the admin dashboard (`X-Admin-Passcode` header). **Change before deploying.** |
| `AI_INLINE` | auto: on when `VERCEL` is set, off locally | `1` rates urgency with Gemini before the POST response returns (needed on serverless, which freezes after responding); local dev uses a background task so reporting stays instant. |
| `GEMINI_API_KEY` | empty | Google AI Studio key. Empty → rule-based urgency fallback. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model used for vision urgency rating. |
| `GEMINI_TIMEOUT_SECONDS` | `25` | Timeout for the Gemini request before falling back. |
| `SUPABASE_URL` | empty | Supabase project URL. With `SUPABASE_SERVICE_KEY`, photos are uploaded to Supabase Storage; otherwise stored on local disk. |
| `SUPABASE_SERVICE_KEY` | empty | Supabase server-side secret key: the new secret key (`sb_secret_...` from Settings → API Keys) or a legacy `service_role` key. Never expose in the frontend. |
| `SUPABASE_BUCKET` | `report-photos` | Public Supabase Storage bucket name. |
| `MAX_UPLOAD_BYTES` | `6291456` (6 MB) | Maximum accepted photo size. |
| `MAX_IMAGE_EDGE` | `1600` | Longest edge of the stored JPEG in pixels. |
| `JPEG_QUALITY` | `82` | Re-encode quality. |
| `AVG_MINUTES_PER_TANKER` | `25` | Assumed minutes per tanker for the ETA estimate (`(ahead + 1) × this`). |

### Frontend — `frontend/.env.local`

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Base URL of the Python API, **without** a trailing `/api`. Baked in at build time, so set it before `npm run build`. |

---

## Optional upgrades (all free tiers)

### 1. Gemini urgency rating (bonus)

1. Go to <https://aistudio.google.com/apikey> and create a free API key.
2. Put it in `backend/.env`: `GEMINI_API_KEY=...`
3. Restart the backend. `/api/health` now shows `"ai_enabled":true`.

When you submit a report, the backend sends the compressed JPEG plus the report type and description to `https://generativelanguage.googleapis.com/v1beta/models/<GEMINI_MODEL>:generateContent` with a JSON response schema asking for `{urgency 1–5, category, reason, confidence}`. The result is stored on the report (`urgency_score`, `urgency_label`, `urgency_reason`, `ai_status: "done"`). Any error or timeout produces `ai_status: "fallback"` with the rule-based score instead (flooding 5, no water 4, leak 3, overflow 3). The key lives only in the Python backend and is never sent to the browser.

### 2. Supabase Storage for photos

1. Create a free project at <https://supabase.com>.
2. Storage → create a **public** bucket named `report-photos`.
3. Copy the **Project URL** (`https://<project-ref>.supabase.co`) from the Connect dialog, and a server-side key from **Settings → API Keys**: the new **secret key** (`sb_secret_...`) or the legacy `service_role` key. Put them in `backend/.env` (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`).
4. Restart the backend. `/api/health` shows `"storage":"supabase"`, and new photos are stored as absolute public URLs. If an upload fails, the photo falls back to local disk.

### 3. Supabase Postgres for the database

1. In Supabase, open **Connect** and copy the **Session pooler** connection string.
2. Set `DATABASE_URL=postgresql+psycopg://...` in `backend/.env` (plain `postgresql://` is auto-converted).
3. `psycopg[binary]` is already in `requirements.txt` (install with `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` after pulling this change).
4. Restart the backend. Tables are created automatically on startup. There is no migration tool — `init_db()` runs `CREATE TABLE IF NOT EXISTS`-style creation via SQLAlchemy.

---

## Deploying Paani Alert online (free tiers, no credit card)

Both halves deploy to **Vercel's free Hobby plan**: the FastAPI backend runs as a Vercel Function (Vercel's FastAPI preset) and the Next.js frontend is a normal Vercel project. Supabase provides Postgres and photo storage, so nothing depends on ephemeral server disks. (Render's free tier works too, but new Render accounts may be asked for card verification, so this guide uses Vercel for both.)

### 1. Push the code to GitHub

Create an empty repository `paani-alert` at <https://github.com/new> (no README, no .gitignore), then from the `paani-alert` folder:

```powershell
git init
git add -A
git commit -m "Paani Alert: Karachi water issue reporting app"
git branch -M main
git remote add origin https://github.com/<your-username>/paani-alert.git
git push -u origin main
```

A GitHub sign-in window may open the first time you push. Secrets (`backend/.env`, `backend/.env.*`, `frontend/.env.local`) are git-ignored.

### 2. Supabase (Postgres + photo storage)

1. Create a free project at <https://supabase.com> (save the database password you choose).
2. **Storage → New bucket**: name `report-photos`, turn **Public** on.
3. **Connect** (top bar) → **Session pooler** → copy the URI. This is the production `DATABASE_URL` (plain `postgresql://` is fine — the backend adds `+psycopg` automatically).
4. Copy the **Project URL** (`https://<project-ref>.supabase.co`) and, from **Settings → API Keys**, the secret key (`sb_secret_...`; the legacy `service_role` key also works).

### 3. Vercel project 1 — Python API

1. Create a free account at <https://vercel.com> (sign in with GitHub; the Hobby plan needs no card).
2. **Add New → Project** → import your `paani-alert` repository.
3. Configure:
   - **Project Name**: `paani-alert-api`
   - **Root Directory**: `backend`
   - **Framework Preset**: FastAPI (auto-detected from `requirements.txt`)
   - **Environment Variables**:
     - `DATABASE_URL` — the Supabase session-pooler URI from step 2
     - `ADMIN_PASSCODE` — choose a strong passcode for `/admin` (don't keep `paani-admin` on the public site)
     - `GEMINI_API_KEY` — your Google AI Studio key (optional; empty uses the fallback)
     - `GEMINI_MODEL` — `gemini-3.5-flash-lite`
     - `SUPABASE_URL` — your project URL
     - `SUPABASE_SERVICE_KEY` — your `sb_secret_...` key
     - `SUPABASE_BUCKET` — `report-photos`
     - `CORS_ORIGINS` — `http://localhost:3000`
     - `CORS_ORIGIN_REGEX` — `https://.*\.vercel\.app` (allows your Vercel frontend and preview URLs)
4. Deploy, then open `https://<api-project>.vercel.app/api/health` — it should report `"ai_enabled":true`, `"storage":"supabase"`, `"database":"postgres"`.

How the backend adapts to Vercel: `backend/index.py` exports the FastAPI `app`; `backend/.python-version` picks Python 3.13; local data/upload folders fall back to writable `/tmp`; Gemini urgency runs **inline** before the POST response returns (`AI_INLINE` turns on automatically on Vercel, because serverless freezes background work after responding); the database pool is kept small per function instance.

### 4. Vercel project 2 — Next.js frontend

1. **Add New → Project** → import the same `paani-alert` repository again.
2. Configure:
   - **Project Name**: `paani-alert`
   - **Root Directory**: `frontend`
   - **Framework Preset**: Next.js
   - **Environment Variable**: `NEXT_PUBLIC_API_URL` = your API URL from step 3 (e.g. `https://paani-alert-api.vercel.app`, no trailing slash)
3. Deploy. Open the production URL (e.g. `https://paani-alert.vercel.app`): the live map, report form, tanker queue and admin dashboard should all work against the production API.

### 5. Seed the live demo data

Copy `backend/.env.remote.example` to `backend/.env.remote` and fill in `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` (the same Supabase values used on Vercel). Then from `backend`:

```powershell
.\.venv\Scripts\python.exe seed.py --reset --remote --env-file .env.remote
```

This wipes the remote reports/tankers, inserts the 10 demo reports + timeline + 6 tanker requests and uploads the demo photos to Supabase Storage. `--remote` refuses to run unless `DATABASE_URL` is PostgreSQL and Supabase storage is configured, so it cannot touch your local SQLite database. `.env.remote` is git-ignored.

**Free-tier notes:** Vercel Hobby needs no credit card. Functions scale to zero when idle and cold-start quickly (a few seconds for Python), unlike Render's ~1 minute spin-up. Vercel Functions reject request bodies over 4.5 MB before they reach FastAPI, which is why the report form resizes large photos in the browser before upload. Hobby includes monthly allowances for function invocations/Active CPU and bandwidth — plenty for a hackathon demo.

---

## API reference

Base URL: `http://localhost:8000`. JSON unless noted. Errors are FastAPI-style `{"detail": "..."}` (422 for validation with a list of messages, 401 bad admin passcode, 404 missing, 409 conflicting state transition).

### Public

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | `{status, ai_enabled, storage, database}` |
| `GET` | `/api/meta` | `{app_name, city, ai_enabled, avg_minutes_per_tanker, max_upload_mb}` |
| `GET` | `/api/reports` | All reports, newest first, each with `updates[]` timeline |
| `GET` | `/api/reports/stats` | `{total, new, in_progress, fixed}` |
| `GET` | `/api/reports/{id}` | One report (used by polling after submit) |
| `POST` | `/api/reports` | `multipart/form-data`: `type` (`leak` \| `flooding` \| `no_water` \| `overflow`), `photo` (JPEG/PNG/WEBP ≤ 6 MB), `lat` (Kutiyana bounds 24.6–25.4), `lng` (66.6–67.6), optional `description` (≤ 600), optional `address` (≤ 300). Returns the report with `ai_status: "pending"`; urgency is filled in by a background task within seconds. |
| `POST` | `/api/tankers` | JSON `{name, phone, address, notes?, lat?, lng?}` → `TankerQueueOut` with `token`, `position`, `ahead`, `queue_length`, `eta_minutes` |
| `GET` | `/api/tankers/{id}` | Live queue state for one request |

### Admin (header `X-Admin-Passcode: <ADMIN_PASSCODE>`)

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/admin/login` | JSON `{passcode}` → `{ok: true}` or 401 |
| `GET` | `/api/admin/tankers` | All tanker requests with live `position`/`ahead`/`queue_length`/`eta_minutes` |
| `PATCH` | `/api/admin/reports/{id}/status` | JSON `{status: "new" \| "in_progress" \| "fixed", note?}`. Changing to a different status appends a `ReportUpdate` and appends to the public timeline. Same status → 409. |
| `PATCH` | `/api/admin/tankers/{id}/status` | JSON `{status: "dispatched" \| "delivered" \| "cancelled"}`. Allowed transitions: `queued → dispatched \| cancelled`, `dispatched → delivered \| cancelled`; terminal states → 409. |

### Data model (summary)

- **Report** — `id`, `type`, `description`, `photo_url`, `lat`, `lng`, `address`, `status` (`new` / `in_progress` / `fixed`), `urgency_score` (1–5), `urgency_label`, `urgency_reason`, `ai_status` (`pending` / `done` / `fallback`), `created_at`, `updated_at`, `updates[]`.
- **ReportUpdate** — `id`, `report_id`, `status`, `note`, `created_at`.
- **TankerRequest** — `id`, `token` (sequential), `name`, `phone`, `address`, `lat`, `lng`, `notes`, `status` (`queued` / `dispatched` / `delivered` / `cancelled`), timestamps; queue fields are computed per request (`position` among queued in token order, `ahead = position - 1`, `eta_minutes = (ahead + 1) × AVG_MINUTES_PER_TANKER`).

---

## How it works (flows)

**Reporting:** form → `POST /api/reports` (multipart) → backend validates + compresses/strips photo → stores locally or in Supabase → inserts report (`status: new`, `ai_status: pending`) → schedules background urgency task → returns immediately. The success screen polls `GET /api/reports/{id}` every 2 s until `urgency_score` is present.

**Live map:** polls `GET /api/reports` every 5 s; filters are applied client-side; the detail drawer shows the report timeline and deep-links via `/map?report=ID` (the URL is kept in sync with `history.replaceState`).

**Tanker queue:** `POST /api/tankers` assigns the next token and returns position/ETA; the status page (linked by `/tanker?id=ID` and remembered in `localStorage`) polls `GET /api/tankers/{id}` every 5 s until the request is delivered or cancelled. Queue position is always recomputed from currently queued tokens, so dispatch/cancel actions shift everyone behind automatically.

**Admin:** passcode verified with `POST /api/admin/login`, then stored in `sessionStorage` for the tab and sent as `X-Admin-Passcode` on every admin request. A 401 on any admin call signs the user out with a message.

---

## Testing

```powershell
cd backend
.\.venv\Scripts\python.exe tests\smoke_test.py
```

The smoke test spins up the FastAPI app in-process against a temporary SQLite database and covers: health/meta, report creation with photo re-encoding and fallback urgency, list/stats, tanker creation with token/position/ETA, admin login/auth (401), report status transitions and conflict (409), tanker dispatch/deliver/conflicts, and validation errors (422).

Frontend checks:

```powershell
cd frontend
npx tsc --noEmit
npx eslint src
npm run build
```

---

## Troubleshooting

**Chrome shows "This page couldn't load — Reload to try again, or go back."**
That is Chrome's network-error page: the browser could not reach the website server on `localhost:3000` at the moment you reloaded. Causes and fixes:

- **The frontend server was stopped or restarting.** After a rebuild or a crash, or if its terminal window was closed, the server is briefly unreachable. Make sure a PowerShell window running the website is still open (it should show `Ready` / `Local: http://localhost:3000`). If it is not, run `.\start-paani.ps1` again and click **Reload** once both windows are up.
- **Both servers must be running.** The website (port 3000) and the API (port 8000) are two separate programs. Without the API, pages still open but data won't load; without the website, the browser shows the error page above.
- **Port already in use / stale process.** Run `.\stop-paani.ps1` to free ports 3000 and 8000, then `.\start-paani.ps1`.
- **Reloading is safe.** Clicking **Reload** (or pressing F5) after the server is back works normally; reports, tankers and the admin sign-in are saved server-side or in the browser.

Verify the servers from PowerShell at any time:

```powershell
curl.exe -s http://localhost:8000/api/health     # {"status":"ok",...}
curl.exe -s -o NUL -w "%{http_code}" http://localhost:3000/   # 200
```

**A Next.js dev error overlay mentions `appendChild` in `TileLayer` or "Map container is being reused by another instance".**
That crash came from `react-leaflet`'s `MapContainer` clashing with Next.js 16's `<Activity>` route caching: pages are hidden instead of unmounted, and their effects are cleaned up and re-run when you navigate back — the old map was destroyed on hide and then reused on show. It is fixed in the current code: both maps use plain Leaflet and are created/destroyed inside effects (`frontend/src/components/map/leaflet-report-map.tsx`, `leaflet-location-map.tsx`). If you still see it, an old server is running — run `.\stop-paani.ps1`, then `.\start-paani.ps1`.

**The report list on `/map` or the landing page is empty / "Can't load reports".**
The API isn't reachable. Check the backend window for errors and confirm `frontend/.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:8000` (restart the frontend after changing it).

**Admin dashboard says "Incorrect passcode".**
Use the value of `ADMIN_PASSCODE` in `backend/.env` (default `paani-admin`). Restart the backend after changing it.

**Urgency shows "Automatic estimate" instead of a Gemini rating.**
`GEMINI_API_KEY` is empty in `backend/.env`, or the Gemini call failed (see the backend window log). The rule-based estimate is the intended fallback; add a key and restart the backend to enable Gemini. If the log shows `Gemini HTTP 404 ... no longer available to new users`, Google has retired that model for new keys — set `GEMINI_MODEL` in `backend/.env` to a model your key can use (the default is `gemini-3.5-flash-lite`; `gemini-flash-lite-latest` also works) and restart the backend. `GET https://generativelanguage.googleapis.com/v1beta/models` with your key lists the available models.

**First load after `npm run dev` is slow.**
The dev server compiles each page on first visit; later loads are fast. Use `npm run build` + `npm run start` for the fastest, pre-built experience.

---

## Notes & limitations

- **Civic prototype.** Reports are public and unauthenticated by design (no sign-up), so treat the data as demonstrative. Anyone with the admin passcode can change statuses — use a strong passcode in any shared deployment.
- **Karachi only.** Coordinates are validated to roughly 24.6–25.4 N, 66.6–67.6 E; reverse geocoding uses OpenStreetMap Nominatim (browser-side, best-effort; the address field is optional and editable).
- **Realtime is polling** (2–5 s intervals) rather than WebSockets — simpler and reliable on free hosting, with a small delay before updates appear.
- **Map tiles** use OpenStreetMap's public tile server, which is fine for demos and small traffic; for heavy production traffic switch to a dedicated tile provider (MapTiler, Mapbox, Stadia, etc.) in `frontend/src/components/map/leaflet-report-map.tsx` and `leaflet-location-map.tsx`.
- **No database migrations** — schema is created on startup; changing models later needs a migration tool (e.g. Alembic) or manual SQL.
- **English only** as requested.
