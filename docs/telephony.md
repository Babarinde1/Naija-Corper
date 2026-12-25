# Naija Corper — Telephony Integration Guide

## 1. Provider Abstraction

All telephone channels route through one shared interface (`server/telephony/interfaces.ts`):

```text
TelephonyProvider
 ├── MockTelephonyAdapter      (default: TELEPHONY_PROVIDER=mock)
 ├── VoicebipAdapter           (TELEPHONY_PROVIDER=voicebip)
 └── TwilioAdapter             (TELEPHONY_PROVIDER=twilio)
```

Every adapter normalises inbound lifecycle events into `NormalizedCallEvent` and connects to the **exact same** `runSharedAgent({ channel: 'telephone' })` pipeline and `CallManager` session/idempotency store. Outbound calling is **disabled by design** (`outboundCallsEnabled: false`).

## 2. Switching Providers

Set one environment variable in `.env` or **Settings > Secrets**:

```bash
TELEPHONY_PROVIDER=mock      # local sandbox simulator (NGN 0)
TELEPHONY_PROVIDER=voicebip  # Nigerian +234 BYOM telephony
TELEPHONY_PROVIDER=twilio    # Twilio inbound TwiML webhooks
```

Check active provider and capabilities at `GET /api/v1/telephony/providers`.

## 3. Verified Voicebip Capabilities (`docs.voicebip.com`)

Facts verified directly from official Voicebip documentation:

- **API Auth:** Bearer token (`Authorization: Bearer <VOICEBIP_API_KEY>`). Sandbox keys begin with `pk_test_`; live keys begin with `pk_live_`.
- **Sandbox:** Provides virtual test numbers (e.g. `+234800000xxxx`), simulates call lifecycles with HMAC-signed webhooks, **₦0 billing**, and places **no real SIP/RTP calls**.
- **Nigerian Numbers:** Supports local `+234` DIDs (`POST /v1/numbers/auto`) with MNO prefix routing (MTN, Glo, Airtel, 9mobile) and carrier failover.
- **BYOM (Bring Your Own Model):** Setting `ai_provider: "byom"` and `webhook_url` lets Voicebip handle telephony, STT, TTS, and call control while sending lifecycle and transcript events to Naija Corper's webhook.
- **Verified Webhook Headers & Signing Format:**
  - `X-Voicebip-Signature`: `sha256=<hex_digest>` computed with HMAC-SHA256 over **`{timestamp}.{raw_body}`** using `VOICEBIP_WEBHOOK_SECRET`.
  - `X-Voicebip-Signature-Previous`: Supported for 24-hour secret rotation when `VOICEBIP_WEBHOOK_SECRET_PREVIOUS` is set.
  - `X-Voicebip-Timestamp`: Unix seconds; requests outside ±300s (5 minutes) are rejected to prevent replay attacks.
  - `X-Voicebip-Event-ID`: Stable event ID across retries; deduplicated via `CallManager.checkAndMarkEvent()`.
- **Verified BYOM Webhook Events Implemented:**
  - `call.initiated` — initializes isolated call session and returns AI disclosure greeting.
  - `call.transcription` — forwards caller text and conversation context to the shared agent and returns `{ received: true, call_id, response, end_call }`.
  - `call.barge_in` — records caller interruption count.
  - `call.completed` — ends call session and clears in-memory conversation history.
  - `tool.invocation` — executes **only** allowlisted Naija Corper read-only tools (`search_nysc_knowledge`, `get_official_source_links`, `get_published_schedule`, `create_escalation_guidance`, `request_human_handoff`) and rejects unknown tool names.
- **WebSocket Streaming Limitation (Important):** Official Voicebip documentation exposes `wss://api.voicebip.com/v1/calls/{callId}/stream?token={apiKey}` for **live event/transcript JSON streaming**, *not* raw bidirectional PCM audio streaming. Naija Corper therefore uses webhook-based BYOM turn handling rather than claiming unsupported raw audio streaming.
- **Illustrative Pricing (verify live via `/v1/workspace/subscription`):** Billed natively in Nigerian Naira (kobo). Docs show illustrative rates of ~₦50–₦70/min (BYOM voice), ~₦80–₦100/min (hosted AI voice), and ~₦5,000–₦6,000/month per DID number. Actual live rates require checking an active Voicebip account.

### Configuring Voicebip

```bash
TELEPHONY_PROVIDER=voicebip
VOICEBIP_API_KEY=pk_test_...
VOICEBIP_WEBHOOK_SECRET=whsec_...
VOICEBIP_WEBHOOK_SECRET_PREVIOUS=    # optional during 24h secret rotation
VOICEBIP_PHONE_NUMBER=+234...
```

Point your Voicebip agent `webhook_url` to:

```text
https://<your-https-host>/api/v1/telephony/voicebip/webhook
```

## 4. Configuring Twilio

```bash
TELEPHONY_PROVIDER=twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1...
```

Configure Twilio webhooks:
- Voice webhook (`POST`): `https://<your-https-host>/api/v1/telephony/twilio/voice`
- Status callback (`POST`): `https://<your-https-host>/api/v1/telephony/twilio/status`

All Twilio routes verify `X-Twilio-Signature` using HMAC-SHA1 and constant-time comparison. In production (`NODE_ENV=production`), missing `TWILIO_AUTH_TOKEN` fails closed.

## 5. Testing Without Paid Calls

1. Keep `TELEPHONY_PROVIDER=mock` and open **Assistant → Inbound Call** to run the full inbound simulator.
2. Call `POST /api/v1/telephony/mock/webhook` locally with `{ "call_id": "test-1", "event_type": "call.transcription", "transcript": "How does monthly clearance work?" }`.
3. Run `npm test` to verify Voicebip HMAC-SHA256 signing, replay rejection, secret rotation, duplicate event idempotency, `tool.invocation` allowlisting, and Twilio signature checks automatically.

## 6. Telephone Camp Directions

When a caller asks for camp directions over `channel: 'telephone'` (Voicebip, Twilio, or Mock), Naija Corper never claims to open a map screen. Instead, it extracts any spoken origin (`extractOriginFromQuery`), computes the driving route and estimated Nigerian Naira fares via `calculateDrivingRoute`, and speaks the verified camp address, approximate distance, and fare range aloud. On browser live calls (`WS /api/v1/voice/live`), the `open_camp_directions` tool both speaks the route summary and navigates the user's screen to `/directions`.

## 7. Supported vs Incomplete Features

- **Supported:** Real-time browser live calls (Gemini Live with dual-tone ringback), inbound mock simulator, Twilio inbound TwiML (`voice`, `gather`, `status`), Voicebip BYOM webhook (`initiated`, `transcription`, `barge_in`, `completed`, `tool.invocation`), spoken telephone camp directions & Naira fare estimates, HMAC verification, replay protection, idempotency, AI disclosure, strict off-topic guardrail, post-call transcript cleanup.
- **Not Implemented / Requires Paid Setup:** Live PSTN/+234 phone number purchase, outbound calls (intentionally disallowed), raw bidirectional PCM audio streaming over Voicebip, live call recording (disabled by default for privacy), live Voicebip WebSocket monitoring client connection.
