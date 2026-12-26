# PhishGuard API - graduation release

Node.js 24 + Express + PostgreSQL. Supports campaigns, employees, templates, tracking, education, reports, Gemini AI and authenticated email diagnostics.

## Local development

Run `npm ci`, `npm run typecheck`, `npm test`, then `npm start`. Without DATABASE_URL, data is stored in local PGlite. Put secrets in `.env` only, never in the repository.

## Render release

This branch replaces the legacy API contract. Coordinate with the matching frontend release. Use `DATABASE_SCHEMA=phishguard_v2` with a backed-up external PostgreSQL database to avoid collisions with legacy tables. Review `render.yaml` and `.env.example`; fill secrets in Render's environment editor. Do not merge or switch the live service until the new schema, URLs and mail provider have been reviewed.

Build: `npm ci --omit=dev`. Start: `npm start`. Health: `/api/health`.

AI: `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `AI_MODEL`. Email: configure Resend HTTPS or SMTP and authorised recipient domains. The email settings page distinguishes provider verification from actual inbox delivery.

The release is prepared and locally tested. Live account access, deployment, DNS/provider setup and inbox acceptance must be completed separately. See `docs/PHASE_6_7_REVIEW.md` and `docs/AI_DESIGN.md`.

## Frontend source

The matching React frontend is included under web/. Run npm ci and npm run build from that folder, then upload dist contents to Hostinger. The root remains the Render backend.
## Academic review package

The current AI-assisted assignment draft is in [docs/university-assignment/START-HERE.md](docs/university-assignment/START-HERE.md). It includes the Hebrew report and editable sources, the student approval document, the Arabic explanation guide, verified test evidence, and the linked proposed backlog.

Human review and real survey/team participation remain pending. This branch does not deploy production.
