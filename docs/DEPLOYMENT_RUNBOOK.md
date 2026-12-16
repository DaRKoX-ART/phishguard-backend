# Graduation release deployment runbook

## Prepared artifacts

- `output/releases/phishguard-hostinger.zip`: built frontend; excludes development galleries and secrets.
- `output/releases/phishguard-backend.zip`: standalone Node 24 backend source and locked dependencies.
- `output/releases/phishguard-submission-documents.zip`: Hebrew PDFs, SVG diagrams and technical evidence.
- `output/releases/manifest.json`: artifact hashes and credential exclusion result.

## Existing services and release order

Use the existing Hostinger domain phish-guard.tech and Render service phishguard-api. Both have been deployed; see RELEASE_STATUS.md and verification/delivery-readiness.json for remaining setup and observed status. New frontend bundles require a separate Hostinger upload.

1. Back up the current Hostinger public_html and record the currently deployed Render commit/environment settings. Keep credentials out of reports.
2. Ensure an external PostgreSQL database is available. Use `DATABASE_SCHEMA=phishguard_v2`; this release must not reuse incompatible legacy tables in public. Review database permissions, backups and retention before release.
3. Set Node 24, build `npm ci --omit=dev`, start `npm start`, and health `/api/health`. Fill JWT_SECRET, DATABASE_URL, APP_URL, API_URL and the initial admin account in Render's environment editor.
4. Set AI_PROVIDER=gemini, GEMINI_API_KEY and AI_MODEL from the local configured provider. Do not send the key through chat or put it in the frontend.
5. Configure a sending provider. Resend uses HTTPS and requires a valid API key plus a verified sender domain. SMTP is also supported, but free Render instances block common SMTP ports 25/465/587. Do not change an existing service to a paid plan without account-owner approval.
6. Verify backend health and admin sign-in. Upload the frontend ZIP contents to Hostinger public_html, including .htaccess. Verify config.js points to the live API and that HTTPS SPA routes refresh correctly.
7. In Settings run provider verification, send a requested test message and confirm actual inbox arrival and rendering. Provider acceptance alone is not inbox delivery.
8. Test an authorised small campaign end to end, including personalisation, click, education and reports. Verify persistence after restart, role separation, AI and export.

## Deployment acceptance record

Record the frontend build hash, backend commit/deploy ID, database schema, HTTPS URLs, test recipient confirmation and time, browser checks, and rollback location. Do not label this record complete until the deployed system passes the checks.

## Rollback

Restore the backed-up frontend and the previous backend deployment together. Do not delete the new schema during emergency rollback. Preserve records for investigation and restore data only from a verified backup under an agreed recovery plan.

## Availability limit

A free instance can sleep, delaying the in-process scheduler, and its local filesystem is ephemeral. Continuous availability and real concurrent SMTP capacity are not established by local tests. No 100% uptime or delivery claim is made.

Sources: https://render.com/docs/free ; https://render.com/docs/deploy-node-express-app ; https://resend.com/docs/api-reference/emails/send-email ; https://resend.com/docs/dashboard/emails/embed-inline-images .
