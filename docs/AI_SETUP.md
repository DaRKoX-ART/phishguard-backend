# Connect PhishGuard AI

The current installation uses Google Gemini. Credentials stay on the server.

## Google Gemini

In `server/.env`:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your-key-here
AI_MODEL=gemini-3.5-flash-lite
```

Restart the API with `npm start`. Sign in and open `/assistant`. “Provider configured” means a key is present, not proof that validity or quota has been verified. A short request confirms the full integration. Model access and limits depend on the provider account.

## OpenAI alternative

Set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `AI_MODEL` to a model available to your account. This uses the Responses API. Do not mix a Gemini key with an OpenAI endpoint. The current Gemini installation has been live-tested; no successful OpenAI completion is claimed.

## Data and failure handling

Aggregate results, conversation, selected template text and optional screenshots are sent to the selected provider. Employee names, emails and recipient tokens are excluded from automatic context. Remove personal data from attachments and free-form text. Generated templates and campaign drafts require review and explicit save; the assistant never launches campaigns.

Never paste keys into chat, commit `.env`, put keys in web/public/config.js or include them in screenshots. A rejected key, exhausted quota, unavailable model, refusal, timeout or invalid output must produce a visible error. Server-side transient 5xx responses receive one bounded retry. AI use is subject to your provider account's usage and billing terms.

## Verification

The local Gemini key was accepted by the Gemini endpoint. Synthetic-data live checks covered Arabic analysis, template generation, screenshot-to-template generation, campaign proposals and template review. One review request initially failed at the provider; a separate retry succeeded. Evidence is recorded in `verification/live-ai-evaluation.json`. This is functional acceptance evidence, not a guarantee of response quality or availability.

References: https://ai.google.dev/api/generate-content and https://ai.google.dev/gemini-api/docs/structured-output. OpenAI alternative: https://developers.openai.com/api/docs/guides/structured-outputs.
