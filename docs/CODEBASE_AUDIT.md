# Naija Corper — Codebase Audit

**Audit Date:** 2026-12-24  
**Scope:** Complete inspection of the existing workspace prior to security hardening, bug fixes, and Voicebip telephony integration.

## Repository Architecture Reality Check

The task brief referenced a Python/FastAPI/LangGraph/pytest stack and a `dev-admin-token-change-me` placeholder. Inspection of the actual workspace confirmed:

- **Actual Stack:** React 19 + Vite 8 + Tailwind CSS v4 frontend, Node.js + Express 4 + WebSocket (`ws`) + TypeScript (`server.ts`) backend.
- **No Python/FastAPI/LangGraph code exists** in this repository.
- **`dev-admin-token-change-me` does not exist** anywhere in this repository (verified via recursive `grep`). Admin auth uses salted `scrypt` password hashing with `crypto.timingSafeEqual` and server-verified in-memory Bearer tokens.
- Automated tests are therefore written using the native Node.js test runner via `tsx --test` rather than `pytest`.

---

## Audit Findings

| ID | Issue Description | Affected File(s) | Severity | Confirmed via Inspection/Test | Why It Matters | Fix Implemented |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| AUD-01 | Raw HTTP request body was not captured before `express.json()` / `express.urlencoded()`. | `server.ts` | **High** | Confirmed by inspection & test design | Voicebip's official HMAC-SHA256 webhook signature signs `{timestamp}.{raw_body}`. Re-serializing parsed JSON breaks verification. | Added `verify` callback to `express.json` and `express.urlencoded` capturing `req.rawBody`. |
| AUD-02 | Twilio webhooks (`/twilio/voice`, `/twilio/gather`) skipped signature verification whenever `TWILIO_AUTH_TOKEN` was unset, even in production. | `server.ts` | **High** | Confirmed by inspection | An attacker could forge inbound call webhooks in a misconfigured production deployment. | `TwilioAdapter.verifyWebhook()` now fails closed whenever `NODE_ENV === 'production'` and `TWILIO_AUTH_TOKEN` is missing. |
| AUD-03 | `POST /api/v1/telephony/twilio/status` did not verify `X-Twilio-Signature` at all. | `server.ts` | **High** | Confirmed by inspection | Unsigned requests could spoof `CallStatus=completed` to terminate active call sessions. | Enforced `provider.verifyWebhook()` on `/api/v1/telephony/twilio/status` and added integration test coverage. |
| AUD-04 | Evidence delimiter breakout risk in LLM prompt construction (`</evidence>` inside user or document text). | `server/agent.ts` | **High** | Confirmed by inspection | Malicious document text or user input could close `<evidence>` tags and inject system-level instructions. | Added `escapeEvidenceDelimiter()` stripping `<evidence>` / `</evidence>` tags across document titles, headings, text, history, and user queries. |
| AUD-05 | Browser voice WebSocket was opened by the client but never used to send utterances or handle replies/errors, and had no reconnect logic. | `src/components/AssistantView.tsx`, `server.ts` | **High** | Confirmed by inspection | Feature appeared connected (`WebSocket live`) while silently falling back to REST and risking stale cross-session state. | Bound unique server-side `conversationId` + scoped history per WebSocket connection; wired `utterance`/`reply`/`error`/`reset` frames and exponential backoff reconnect in `AssistantView.tsx`. |
| AUD-06 | No duplicate webhook event deduplication (idempotency). | `server/telephony.ts` | **Medium** | Confirmed by inspection | Retried Voicebip or Twilio webhooks would double-execute agent turns and inflate telemetry. | Added `CallManager.checkAndMarkEvent(provider, eventId)` with TTL eviction and bounded cache size. |
| AUD-07 | Monolithic Twilio-only telephony module instead of `TelephonyProvider` abstraction. | `server/telephony.ts` | **Medium** | Confirmed by inspection | Switching between Mock, Voicebip, and Twilio was impossible without rewriting routes. | Replaced with `server/telephony/{interfaces,callManager,mockAdapter,twilioAdapter,voicebipAdapter,index}.ts`, selectable via `TELEPHONY_PROVIDER`. |
| AUD-08 | Missing explicit CORS allowlist and missing production fail-safe when no admin secret or claimed hash exists. | `server.ts` | **Medium** | Confirmed by inspection | Production deployments require strict cross-origin boundaries and explicit admin secret readiness checks. | Added CORS allowlist matching `APP_URL`/host/localhost and returned HTTP `503` on admin routes in production when neither `ADMIN_PASSCODE` nor a claimed hash exists. |
| AUD-09 | Unbounded `rateBuckets` Map in rate limiter. | `server.ts` | **Medium** | Confirmed by inspection | Under sustained traffic from many IPs/paths, expired buckets would accumulate in memory. | Added automatic TTL pruning when map exceeds 2,000 entries. |
| AUD-10 | Browser `speechSynthesis` fallback ran silently without disclosing it was not server-side TTS. | `src/components/AssistantView.tsx` | **Medium** | Confirmed by inspection | Violated transparency rule separating browser speech synthesis from production server TTS. | Added explicit `ttsSourceNote` UI disclosure when browser fallback runs, plus explicit `muted` state in waveform & controls. |
| AUD-11 | Admin document delete executed immediately on single click with no confirmation guard. | `src/components/AdminView.tsx` | **Low** | Confirmed by inspection | Risk of accidental deletion of active knowledge documents. | Added two-click inline confirmation guard (`pendingDeleteId`). |
| AUD-12 | No automated test suite existed. | `package.json`, `tests/` | **High** | Confirmed by inspection | Changes lacked repeatable regression checks for auth, RAG, abstention, prompt injection, and webhook signatures. | Added `tests/naija-corper.test.ts` and `"test": "tsx --test tests/*.test.ts"` script. |
| AUD-13 | Visual typography/palette differed from Phase 6 spec, and AI-generated images lacked an Asset Register disclosure. | `index.html`, `src/index.css`, `src/components/*` | **Low** | Confirmed by inspection | Phase 6 requires `Plus Jakarta Sans` headings, `Inter` body, exact hex tokens, and honest generated-image disclosure. | Aligned theme tokens and typography, updated captions, and created `docs/ASSET_REGISTER.md`. |

## Potential Risks (Not Confirmed Defects)

- **File-backed persistence (`data/store.json`):** Suitable for single-instance local and demo deployments; concurrent multi-instance scaling would require migrating to PostgreSQL/pgvector or Firestore.
- **In-memory admin tokens and call sessions:** Sessions reset on server restart. Appropriate for single-node local/prototype deployment; distributed deployment should move sessions to Redis or a database.
- **Voice quality & Nigerian English STT WER:** Real-world transcription accuracy on Nigerian accents and NYSC acronyms has not yet been benchmarked against consented audio recordings.
- **Local RAG synthesizer vs hosted LLM:** `local_rag` mode is intentionally deterministic and retrieval-only (stitches top active passages with citations); fluency is lower than `gemini-helium`.
