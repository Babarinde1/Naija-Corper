# Naija Corper — System Architecture

## Overview

**Naija Corper** uses a single modular TypeScript full-stack runtime (React 19 + Vite 8 + Tailwind CSS v4 frontend, Express 4 + WebSocket backend) implementing a shared multi-channel agent, real-time Gemini Live voice, free-map NYSC camp directions, and grounded RAG architecture.

```text
Browser Text UI ─────────────┐
Browser Live Call (WS Live) ─┼──► Express + WebSocket Server (server.ts)
Browser Voice (WS/REST) ─────┤         │
Camp Directions (/directions)┤         ├──► Gemini Live Voice (server/liveVoice.ts)
Voicebip BYOM Webhook ───────┤         │     ├── Real-time bidirectional audio (gemini-4-live)
Twilio TwiML Webhook ────────┘         │     ├── Strict off-topic non-NYSC guardrail
                                       │     └── open_camp_directions async route lookup
                                       │
                                       ├──► Directions Engine (server/directions.ts)
                                       │     ├── All 37 verified NYSC camps (src/data/nyscCamps.ts)
                                       │     ├── Free geocoding (Nominatim / Photon)
                                       │     ├── Free road routing (OSRM polyline)
                                       │     └── Naira transport fare estimator (4 modes)
                                       │
                                       ▼
                               Shared Agent Core (server/agent.ts)
                                ├── Privacy Credential Shield
                                ├── Strict Off-Topic Non-NYSC Guardrail
                                ├── Prompt-Injection Delimiter Escaping
                                ├── Clean Plain-Text Output Formatter
                                ├── Allowlisted Backend Tools (6 tools)
                                ├── Telephone Camp Directions & Fare Summary
                                ├── Hybrid BM25 + TF-IDF Retriever (server/retrieval.ts)
                                └── Gemini Interactions API | Local RAG Mode
                                        │
                                        ▼
                               Persistent Store (server/store.ts -> data/store.json)
                                ├── Status-gated Public Corpus (active / superseded / unverified / withdrawn)
                                ├── 24-item Research Benchmark & Evaluation Runs
                                ├── Architecture Decision Records (ADRs)
                                ├── Salted scrypt Admin Auth (hidden /admin route)
                                └── Anonymised Operational Telemetry
```

## Channel Isolation & Privacy

- **Live Voice (`WS /api/v1/voice/live`):** Real-time bidirectional audio session with Gemini Live (`gemini-4-live`), Web Audio dual-tone ringback sound on the client while connecting, and async camp route lookups that navigate web callers to `/directions` while speaking camp details aloud.
- **WebSocket Voice (`WS /api/v1/voice/ws`):** Each connection receives a server-generated `conversationId` (`ws-<hex>`) and strictly scoped in-memory turn history.
- **Telephony (`CallManager`):** Each call session is keyed by `${provider}:${callId}`, deduplicated by `${provider}:${eventId}`, automatically pruned by TTL, and has its transcript wiped when the call finishes. Telephone callers receive spoken camp addresses and estimated Naira fares directly (never claiming to open a map screen).
- **Voice Audio:** Zero raw audio blobs are persisted on disk. Audio uploaded to `/api/v1/voice/transcribe` is passed transiently to `gemini-3.5-transcribe`.
- **Voice Fallback Transparency:** When server-side TTS (`gemini-3.8-flash-lite-tts`) is unavailable, the UI explicitly discloses when browser `speechSynthesis` is used instead.
- **Free Map Stack:** Interactive maps render via Leaflet + OpenStreetMap tiles with OSRM road geometry and Nominatim/Photon geocoding — requiring zero paid map API keys.
