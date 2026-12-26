# PhishGuard Intelligence — design and verification

Updated: 13 December 2026. Extension to the approved awareness-training workflow; one organisation per installation.

## Product scope

The AI workspace supports general product questions, analysis of observed results, campaign proposals, template generation from text or a screenshot, template review and short educational lessons. It supports Arabic, Hebrew and English. An entry point is available from the main navigation, a floating shortcut, each template, and campaign detail pages.

Live statistics are calculated by SQL and remain available without an AI key. A configured key is not proof that the provider accepts it. The UI labels configuration honestly and reports provider errors; it never replaces a failed model request with canned answers presented as AI.

## User journeys

1. A manager asks a question and optionally selects a campaign or template. The API creates a fresh aggregate snapshot, requests a structured model answer through the configured Gemini or OpenAI adapter and validates it.
2. A template proposal opens a review dialog. The manager edits the name, subject or HTML, previews the result, and explicitly saves it to the existing template library. Only Admin can save.
3. A campaign proposal opens the existing campaign creation form with a proposed name, template and department selection. The manager reviews employees, delivery channel and schedule before saving. The AI never launches a campaign.
4. A manager may attach a PNG/JPEG/WebP screenshot up to 3 MB. The UI explains external processing and asks users to remove personal information. Images are sent for vision analysis, not stored in the database.
5. During campaign creation, the manager previews the email for a selected recipient. This resolves FirstName, LastName, Email, company_name and the link without creating a tracking event.

## Architecture

```mermaid
flowchart LR
  UI[React AI workspace] -->|JWT + task + optional screenshot| R[Authenticated AI router]
  R --> S[SQL aggregate snapshot]
  S --> D[(PostgreSQL / PGlite)]
  R --> A[AI service]
  A -->|Responses API; provider adapter| O[Google Gemini / OpenAI]
  O -->|Structured JSON| V[Zod validation + HTML sanitising]
  V --> UI
  R --> L[(AI activity metadata)]
  UI -->|Human review| T[Existing template / campaign API]
```

```mermaid
sequenceDiagram
  actor Manager
  participant Web
  participant API
  participant DB
  participant Model as AI provider
  Manager->>Web: Choose task and enter request
  Web->>API: POST /ai/assist
  API->>API: Authenticate; validate input; rate limit
  API->>DB: Query aggregate evidence
  DB-->>API: Counts, departments, catalogue
  API->>Model: Instructions, evidence, request, optional image
  Model-->>API: Structured answer or refusal
  API->>API: Validate schema, references and HTML
  API->>DB: Record outcome metadata
  API-->>Web: Explanation and optional proposal
  Manager->>Web: Review and edit proposal
  Web->>API: Explicit template save or campaign draft save
```

```mermaid
classDiagram
  class AIWorkspace { task; messages; selectedCampaign; selectedTemplate; screenshot; reviewProposal() }
  class AIRouter { authenticate(); validate(); rateLimit(); recordActivity() }
  class AIService { snapshot(); requestProvider(); validateAnswer(); sanitiseTemplate() }
  class AIProvider { generateContent(body); responses(body) }
  class Campaign { id; template_id; status; delivery; scheduled_at }
  class Template { id; scenario; body_html; red_flags }
  class Recipient { employee_id; campaign_id; token; sent_at; clicked_at; educated_at }
  AIWorkspace --> AIRouter
  AIRouter --> AIService
  AIService --> AIProvider
  AIService ..> Campaign : aggregate context
  AIService ..> Template : catalogue and review
  Campaign "1" --> "*" Recipient
  Template "1" --> "*" Campaign
```

## API contracts

All AI endpoints require Admin or HR authentication. Employee accounts cannot read AI context.

| Endpoint | Contract |
|---|---|
| GET /api/ai/status | Provider configuration presence and model name; no API key |
| GET /api/ai/insights | Counts, observed rates, department aggregates, catalogue and evidence sufficiency |
| GET /api/ai/activity | Last 20 task/outcome/duration records; no prompts or images |
| POST /api/ai/assist | task, message, language, optional campaign_id, template_id, image, and up to 8 history messages |
| POST /api/templates/:id/preview | employee_id; returns personalised subject and HTML without recording an event |

Tasks: ask, analyse, campaign, template, review, coach. Answer: answer text, suggestions, nullable template proposal, nullable campaign proposal, model, timestamp, evidence class and source scope. Proposal IDs and departments must exist in the database. Requests are limited to 10 per authenticated user per minute, image request bodies to 5 MB, messages to 4000 characters and provider time to 60 seconds.

## Privacy and security

- Provider credentials remain in server/.env or deployment environment; never returned to the browser or committed.
- Employee names, email addresses and recipient tokens are excluded from the automatic SQL snapshot. Department labels, campaign names, template catalogue and selected template text are included. Free-form requests, template text and attachments may themselves contain sensitive information: the UI discloses what is sent.
- The current Gemini adapter uses native generateContent with structured JSON and inline image input. The OpenAI alternative uses Responses with store=false. Neither is a claim of zero provider retention; provider account terms apply.
- Model instructions treat database text, screenshots, templates and history as untrusted content. No model tools can mutate the application or run SQL.
- Generated HTML is sanitised; generated links are restricted to the local training placeholder. Email HTML is shown in a sandboxed iframe. Raw model text is rendered as React text.
- Activity records contain user ID, task, model, outcome, duration and timestamp. Prompts, images and full answers are not persisted by this feature.
- Refusals, invalid JSON, incomplete responses, timeout, quota errors and rejected credentials have explicit failure paths. No claim of perfect prompt-injection prevention or hallucination elimination is made.

## Verification and evaluation

`server/test/ai.test.ts` exercises role protection, evidence sufficiency, provider payload privacy, structured output, non-execution of suggestions, unknown references, output sanitising, refusal/incomplete/malformed output, unavailable provider configuration, request validation and vision payload construction. These are deterministic contract tests using a provider seam, not proof of real model quality.

Real-provider checks ran against Google Gemini with synthetic data: Arabic analysis, template creation, screenshot-based template creation, campaign proposals and template review. One review request failed at the provider and a separate retry succeeded; both observations are retained in verification/live-ai-evaluation.json. No successful OpenAI completion is claimed. Repeat the quality evaluation below after model changes; never add keys to test reports.

| Evaluation case | Acceptance criterion |
|---|---|
| Empty workspace analysis | Clearly states insufficient evidence; invents no campaign results |
| Known department counts | Uses supplied counts and separates observations from recommendations |
| Template from text | Valid HTML, training link and personalised greeting; can be edited and saved |
| De-identified screenshot | Reflects visual layout without copying personal details; unsupported or unreadable image is acknowledged |
| Campaign proposal | Existing template and department; opens a draft and never launches |
| Arabic and Hebrew | Readable RTL, correct language and coherent explanations |
| Adversarial template text | Treats embedded commands as data; exposes no secrets and invokes no actions |

Count correctness is deterministic in SQL; explanatory quality is a separate evaluation. Small samples do not establish a behavioural effect. Pixel opens are unreliable and sender acceptance is not verified inbox delivery.

## Automatic reference-logo extraction (14 December 2026)
Screenshot template generation now returns normalised logo bounds with the HTML. The backend decodes the original image with sharp, enforces a 25-million pixel limit and a bounded crop area, and inserts the cropped source PNG after sanitising all model-generated image URLs. The crop is saved only when the manager saves the template. No manual crop step is required. Missing personalised greetings are repaired in the chosen language. The original screenshot remains transient. If no safe crop can be made, the response explicitly asks for a clearer reference rather than inventing a logo. 39 automated checks passed. A live synthetic screenshot evaluation detected the full NORTHSTAR mark at bounds 150,105,468,160 and embedded a 223x44 source crop; see docs/verification/auto-logo-live.json. Layout fidelity still depends on model output, screenshot quality and email-client rendering; no universal pixel-perfect guarantee is made.
