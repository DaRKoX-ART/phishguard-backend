# Release status — 15 December 2026

## Verified

- Hostinger serves https://phish-guard.tech; Render serves https://phishguard-api-n793.onrender.com.
- The backend uses Neon PostgreSQL and the isolated phishguard_v2 schema. Health and production login passed.
- Gemini is connected. Screenshot templates use editable HTML and cropped logo/icon assets.
- Resend domain phish-guard.tech was verified. A real email from the local backend was accepted and the recipient confirmed inbox receipt. This does not establish hosted sending.
- 46 backend tests pass; backend TypeScript validation and the frontend production build pass.
- New controls support honest sending-only key diagnostics and admin-only SMS verification with stored employee consent. Automated SMS tests capture messages; they do not contact Twilio.
- Hebrew Sprint Planning, architecture, operations and backend progress PDFs are included.

## Remaining acceptance gates

- Save the prepared Resend configuration in the existing Render service and redeploy. Hosted mail configuration was missing at the latest check. Send a hosted verification and confirm receipt.
- Complete Twilio activation, sender setup and permitted test-recipient verification. Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER in Render. No live SMS has been sent.
- Upload the latest frontend release to Hostinger to expose the new delivery controls.
- Complete an authorised small live campaign walkthrough and final academic video/signatures.
- Arrange appropriate hosting before promising uninterrupted scheduling. A free sleeping instance does not establish continuous availability.

See verification/delivery-readiness.json for observed hosted configuration. Release archives contain no runtime credentials. The private Render import file is outside the project and must never be uploaded to Hostinger or GitHub.
