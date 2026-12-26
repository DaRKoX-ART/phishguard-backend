# Backend, specification, design and testing — completion review

Review date: 13 December 2026. Sources: the supplied college milestone document, project initiation text, inspected current source code, and local checks. The first semester's graded work remains the baseline. This review does not claim compliance with an unseen detailed college template.

## Delivered in this iteration

- Tri-language AI workspace: conversation, aggregate analysis, template creation/review, educational content and campaign proposals.
- Optional screenshot-to-template vision input and explicit review before saving.
- Server-side provider integration, structured output validation, permissions, rate limiting, timeout handling and activity metadata.
- Personalisation for each selected recipient: FirstName is the first whitespace-separated name component; LastName is the remaining components, not a verified legal surname. Email comes from the employee record. company_name currently uses the employee email domain unless an explicit company value is passed.
- Campaign preview for a selected employee, without tracking an interaction.
- Validation rejects selections containing employees that no longer exist; template editing accepts an empty SMS value consistently.
- Dedicated AI integration tests and an isolated 1000-recipient inbox capacity baseline.
- Lazy-loaded AI and report pages; the main build bundle decreased from approximately 808 KB to 311 KB before gzip on this implementation's local build.
- Updated design, AI architecture, sequence/class diagrams, evaluation plan and handover instructions.

## Requirement traceability

| Requirement | Implementation evidence | Verification / limit |
|---|---|---|
| Campaign lifecycle and scheduling | routes/campaigns.ts, delivery.ts | Integration tests; not a durable external job queue |
| Employee import | routes/employees.ts | Valid and invalid CSV rows; 1000-record isolated baseline |
| Visual template editor | pages/Templates.tsx, render.ts | Save/sanitise tests; imported templates retain inline style and embedded raster logos |
| Email / SMS | mailer.ts, sms.ts | Captured senders in tests; real delivery requires configured providers |
| Open/click/submit/report | routes/tracking.ts | Full-flow integration test; open pixels are an imperfect signal |
| Education and reminders | pages/Recipient.tsx, delivery.ts | Education event and one-time reminder tests |
| Dashboard / reports | routes/reports.ts, pages/Reports.tsx | Aggregate and trend tests; trend is observational |
| Roles | auth.ts | Admin/HR/Employee route tests; single organisation per installation |
| Export | reports.ts and browser print | CSV tested; PDF is browser print and requires manual final-page review |
| AI extension | ai.ts, routes/ai.ts, pages/Assistant.tsx | Isolated contract tests; live Gemini acceptance checks recorded, including one failed request and a successful retry |

## Remaining evidence and external steps

These cannot truthfully be marked complete by local code changes alone:

1. Complete the quality evaluation in AI_DESIGN.md with the team and supervisor. Basic live Gemini acceptance is recorded; model quality and external availability are separate concerns.
2. Verify real authorised email delivery and SMS, including provider acceptance, inbox rendering and bounced messages. Local mocks do not prove delivery.
3. Capture the required walkthrough video, with a functioning provider if demonstrating AI.
4. Publish to the project's intended GitHub repository. No repository publication or remote URL is claimed by this review.
5. Transfer/review the technical content in the college's required submission format, add the students' and supervisor's details, obtain signatures and print required copies.
6. Test deployed HTTPS and actual browser/provider compatibility. The implementation does not establish 99% availability or concurrent throughput for thousands of real emails.

## Suggested defence walkthrough

Sign in as the organisation administrator; import employees; open the template library; show recipient-specific preview; ask the AI to review the template; create and review a draft; launch an authorised campaign; show the recipient interaction and education page; display measured results; explain architecture, access control, test evidence and known limits.

## Commands

```powershell
cd server
npm run typecheck
npm test
npm run test:capacity
```

```powershell
cd web
npm run build
```

Capacity results cover one local batch in an in-memory database. They are a reproducible baseline, not a claim of concurrent email throughput. Unit/integration results must be regenerated after further changes; the evidence files in docs/verification record this review's actual execution.

## Recorded verification results

The recorded server run passed 35/35 tests. The production web build passed, with separate AI/report bundles. The isolated 1000-recipient inbox baseline passed; timings are in verification/capacity.txt. Live provider and browser observations are in verification/live-ai-evaluation.json and verification/browser-checks.md. One useful AI-generated template was saved through the UI; no campaign was launched during UI acceptance.

## Deployment preparation

Added a Resend HTTPS mail adapter alongside SMTP, CID logo attachments, provider verification, explicit email-test controls, database-aware health checks and an admin readiness screen. The hosted PostgreSQL schema defaults to phishguard_v2 to avoid table collisions with the legacy backend. Actual hosting release and real email acceptance remain pending account access and provider setup; preparing code is not a deployment.
