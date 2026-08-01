# PhishGuard Backend

Node.js + Express + Drizzle ORM + PostgreSQL. Stores phishing-simulation **campaign reports** (campaigns, employees, and tracked events) and serves them back to the PhishGuard frontend.

## What it does
- `POST /api/campaigns` — save one campaign report (or an array). Idempotent upsert.
- `GET  /api/campaigns` — list all reports with employees + events.
- `GET  /api/campaigns/:id` — one full report.
- `POST /api/campaigns/:id/events` — append a tracked event (open / click / fake_submission / education_viewed / reported_suspicious).
- `GET  /health` — health check.

Tables are created automatically on first startup — no manual migration step.

---

## Deploy in ~15 minutes (free tier)

### 1) Create a PostgreSQL database (Neon — free)
1. Go to https://neon.tech and sign up.
2. Create a project → it gives you a **connection string** that looks like:
   `postgresql://user:password@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
3. Copy it. This is your `DATABASE_URL`.

(Any managed Postgres works: Render Postgres, Supabase, Railway, etc.)

### 2) Deploy the backend (Render — free)
1. Push this `phishguard-backend` folder to a GitHub repo.
2. Go to https://render.com → **New → Web Service** → connect the repo.
3. Settings:
   - Build command: `npm install`
   - Start command: `npm start`
4. Add an environment variable:
   - `DATABASE_URL` = the Neon string from step 1.
5. Deploy. Render gives you an HTTPS URL, e.g. `https://phishguard-backend.onrender.com`.
6. Open `https://<your-url>/health` — you should see `{"ok":true}`.

> Note: on Render's free plan the service sleeps after ~15 min idle; the first request wakes it (a few seconds). Open `/health` a minute before your demo to warm it up.

### 3) Connect the frontend to the backend
1. In your site's `index.html`, set the backend URL:
   ```html
   <script>window.__PG_API__ = "https://phishguard-backend.onrender.com";</script>
   ```
   (No trailing slash.)
2. Re-upload `index.html` to your hosting (phish-guard.tech).
3. Done. Now every campaign you create is saved to PostgreSQL, and reloading the site pulls saved reports back from the database.

### 4) Verify it's really saving
- Create a campaign on the site.
- Open `https://<your-backend-url>/api/campaigns` in a browser — you'll see your campaign report as JSON, straight from PostgreSQL.
- For the demo you can show this JSON, or the Neon dashboard's table view of the `campaigns` / `events` tables.

---

## Run locally (optional)
```bash
npm install
cp .env.example .env      # then paste your DATABASE_URL into .env
npm start                 # http://localhost:3000
```

## Test (no database needed)
```bash
npm install
node --import tsx test/e2e.mjs   # runs against an in-memory Postgres (PGlite)
```

## Safety
The frontend calls the backend **non-blocking**: if the backend is down or the URL is empty, the site keeps working (data stays in the browser). So the live demo never breaks even if the API is asleep.
