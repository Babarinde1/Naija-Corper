# Naija Corper — API Reference

## Public Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health and active `TELEPHONY_PROVIDER` |
| `GET` | `/api/v1/config/public` | Non-secret capability status, provider list, corpus counts, disclaimer |
| `POST` | `/api/v1/chat` | Shared multi-turn agent (`web_text`, `web_voice`, `telephone`) |
| `GET` | `/api/v1/documents` | Browse public corpus filtered by `topic` and `status` |
| `GET` | `/api/v1/documents/:id/chunks` | View heading-aware indexed chunks for a document |
| `POST` | `/api/v1/search` | Live hybrid BM25 + TF-IDF retrieval test |
| `POST` | `/api/v1/voice/session` | Create ephemeral voice metadata session |
| `DELETE` | `/api/v1/voice/session/:sessionId` | End voice session |
| `POST` | `/api/v1/voice/transcribe` | Server-side STT (`gemini-3.5-transcribe`) |
| `POST` | `/api/v1/voice/speak` | Server-side WAV TTS (`gemini-3.8-flash-lite-tts`) |
| `WS` | `/api/v1/voice/ws` | Scoped WebSocket transport for browser voice utterances |
| `WS` | `/api/v1/voice/live` | Real-time bidirectional voice stream via Gemini Live (`gemini-4-live`) with camp directions tool lookup |
| `GET` | `/api/v1/directions/camps` | Full dataset of all 37 verified Nigerian NYSC orientation camps |
| `GET` | `/api/v1/directions/geocode` | Free Nigerian address geocoding (Nominatim / Photon) |
| `GET` | `/api/v1/directions/reverse` | Reverse geocoding for browser GPS origin coordinates |
| `POST` | `/api/v1/directions/route` | Free OSRM driving route polyline, distance/duration, and Naira transport fare estimates |
| `GET` | `/api/v1/research/benchmark` | 24-item evaluation benchmark dataset |
| `GET` | `/api/v1/research/evaluations` | Saved evaluation run history |
| `POST` | `/api/v1/evaluation/run` | Execute retrieval benchmark (`hybrid_active`, `keyword_only`, `unfiltered_freshness`) |
| `GET` | `/api/v1/decisions` | Architecture Decision Records |

## Telephony Endpoints

| Method | Path | Security / Notes |
| :--- | :--- | :--- |
| `GET` | `/api/v1/telephony/providers` | Registry of `mock`, `voicebip`, `twilio` capabilities |
| `POST` | `/api/v1/telephony/mock/webhook` | Local dev only (disabled when `NODE_ENV=production`) |
| `POST` | `/api/v1/telephony/voicebip/webhook` | Verifies `X-Voicebip-Signature` (HMAC-SHA256 over `timestamp.raw_body`), ±300s replay window, secret rotation, `X-Voicebip-Event-ID` idempotency |
| `POST` | `/api/v1/telephony/twilio/voice` | Verifies `X-Twilio-Signature` (HMAC-SHA1); returns disclosure TwiML |
| `POST` | `/api/v1/telephony/twilio/gather` | Verifies `X-Twilio-Signature`; routes speech to shared agent |
| `POST` | `/api/v1/telephony/twilio/status` | Verifies `X-Twilio-Signature`; closes session and wipes transcript |
| `POST` | `/api/v1/telephony/simulate/start` | Safe inbound call simulator (no real calls) |
| `POST` | `/api/v1/telephony/simulate/end` | Ends simulated inbound session |

## Admin Endpoints (`Authorization: Bearer <token>`)

| Method | Path | Notes |
| :--- | :--- | :--- |
| `GET` | `/api/v1/admin/status` | Check setup/auth status |
| `POST` | `/api/v1/admin/bootstrap` | One-time first-run setup when `ADMIN_PASSCODE` env is unset |
| `POST` | `/api/v1/admin/login` | Exchange passcode/password for in-memory Bearer token |
| `POST` | `/api/v1/admin/logout` | Revoke active Bearer token |
| `GET` | `/api/v1/admin/metrics` | Anonymised operational metrics & call stats |
| `GET` | `/api/v1/admin/documents` | Full corpus admin list |
| `POST` | `/api/v1/admin/documents/ingest` | Validate, chunk, hash, and index a public document |
| `PATCH` | `/api/v1/admin/documents/:id` | Update lifecycle status / verification date |
| `POST` | `/api/v1/admin/documents/:id/reindex` | Recompute SHA-256 hash & heading chunks |
| `DELETE` | `/api/v1/admin/documents/:id` | Delete document |
| `PATCH` | `/api/v1/admin/decisions/:id` | Update ADR status/decision |
