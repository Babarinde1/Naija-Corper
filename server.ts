import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer } from 'ws';
import { z } from 'zod';
import { executeAllowlistedTool, INDEPENDENT_DISCLAIMER, runSharedAgent } from './server/agent.js';
import {
  calculateDrivingRoute,
  geocodeNigerianAddress,
  resolvePpaDestinationAndRoute,
  reverseGeocodeNigerianCoords,
} from './server/directions.js';
import { runBenchmarkEvaluation } from './server/evaluation.js';
import {
  extractPostingLetterDetails,
  isGeminiConfigured,
  synthesizeSpeechWithGemini,
  transcribeAudioWithGemini,
} from './server/gemini.js';
import { handleLiveVoiceConnection } from './server/liveVoice.js';
import { retrieveKnowledge } from './server/retrieval.js';
import { findCampById, findCampByMention, NYSC_CAMPS } from './src/data/nyscCamps.js';
import {
  addDocument,
  bootstrapAdminPasscode,
  chunkDocument,
  deleteDocument,
  getDocumentById,
  getDocuments,
  getOperationalMetrics,
  getSupportAccount,
  isAdminClaimed,
  isEnvAdminConfigured,
  loadStore,
  loginAdmin,
  OFFICIAL_LINKS,
  recordTelemetry,
  reindexDocument,
  revokeAdminToken,
  updateDecisionRecord,
  updateDocumentStatus,
  updateSupportAccount,
  verifyAdminToken,
} from './server/store.js';
import {
  callManager,
  getSelectedProviderName,
  getTelephonyProvider,
  listTelephonyProviders,
} from './server/telephony/index.js';
import type { PublicConfig } from './src/types/index.js';

dotenv.config();

interface RawBodyRequest extends Request {
  rawBody?: string;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', true);

  // Capture exact raw bytes for HMAC webhook signature verification (Voicebip & Twilio)
  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(
    express.urlencoded({
      extended: true,
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  // Strict security headers compatible with AI Studio iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    next();
  });

  // Safe CORS allowlist (never wildcard '*' on authenticated endpoints)
  const allowedOrigins = new Set<string>(
    [
      process.env.APP_URL?.trim(),
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ].filter((v): v is string => Boolean(v))
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      let allowed = allowedOrigins.has(origin);
      if (!allowed) {
        try {
          const host = req.get('x-forwarded-host') || req.get('host');
          if (host && new URL(origin).host === host) {
            allowed = true;
          }
        } catch {
          allowed = false;
        }
      }
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Bounded TTL per-IP rate limiter (prevents unbounded memory growth)
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const pruneRateBuckets = () => {
    const now = Date.now();
    if (rateBuckets.size < 2000) return;
    for (const [key, val] of rateBuckets.entries()) {
      if (now > val.resetAt) rateBuckets.delete(key);
    }
  };

  function rateLimit(maxPerMin: number) {
    return (req: Request, res: Response, next: NextFunction) => {
      pruneRateBuckets();
      const key = `${req.ip || 'local'}:${req.path}`;
      const now = Date.now();
      const bucket = rateBuckets.get(key);
      if (!bucket || now > bucket.resetAt) {
        rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
        next();
        return;
      }
      bucket.count += 1;
      if (bucket.count > maxPerMin) {
        res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
        return;
      }
      next();
    };
  }

  function isSafeHttpUrl(urlStr: string): boolean {
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '169.254.169.254' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function requireAdmin(req: Request, res: Response, next: NextFunction) {
    // In production, refuse admin routes completely if no env secret or claimed hash exists
    if (process.env.NODE_ENV === 'production' && !isEnvAdminConfigured() && !isAdminClaimed()) {
      res.status(503).json({ error: 'Admin secret is not configured for production.' });
      return;
    }
    if (!verifyAdminToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    next();
  }

  function buildWebhookContext(req: RawBodyRequest) {
    const headers: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
    }
    const proto = req.get('x-forwarded-proto') || req.protocol;
    const host = req.get('x-forwarded-host') || req.get('host');
    return {
      fullUrl: `${proto}://${host}${req.originalUrl}`,
      rawBody: req.rawBody ?? JSON.stringify(req.body ?? {}),
      headers,
      parsedBody: (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>,
    };
  }

  // Active browser voice sessions (metadata only; zero raw audio retained)
  const voiceSessions = new Map<string, { sessionId: string; createdAt: string; consentAcknowledged: boolean }>();

  // --- Health & Public Config ---
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'naija-corper',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/config/public', (_req, res) => {
    const docs = getDocuments();
    const metrics = getOperationalMetrics();
    const aiAvailable = isGeminiConfigured();
    const config: PublicConfig = {
      productName: 'Naija Corper',
      tagline: 'Your intelligent guide through national service.',
      independentDisclaimer: INDEPENDENT_DISCLAIMER,
      geminiConfigured: aiAvailable,
      ttsConfigured: aiAvailable,
      sttConfigured: aiAvailable,
      liveVoiceAvailable: aiAvailable,
      humanHandoffConfigured: process.env.HUMAN_HANDOFF_CONFIGURED === 'true',
      adminAuthConfigured: isEnvAdminConfigured(),
      adminClaimed: isAdminClaimed(),
      officialLinks: OFFICIAL_LINKS,
      documentCount: docs.length,
      chunkCount: metrics.totalChunks,
      supportAccount: getSupportAccount(),
    };
    res.json(config);
  });

  app.get('/api/v1/support-account', (_req, res) => {
    res.json({ supportAccount: getSupportAccount() });
  });

  // --- Shared Agent Chat Endpoint (with scoped server-side session isolation) ---
  const chatSchema = z.object({
    conversationId: z.string().max(100).optional(),
    channel: z.enum(['web_text', 'web_voice', 'telephone']).default('web_text'),
    message: z.string().min(1).max(2000),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(2500),
        })
      )
      .max(12)
      .optional(),
    engineMode: z.enum(['gemini', 'local_rag']).optional(),
  });

  app.post('/api/v1/chat', rateLimit(40), async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid question (1–2,000 characters).' });
      return;
    }
    try {
      const result = await runSharedAgent(parsed.data);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to process your question right now.';
      recordTelemetry({
        channel: parsed.data.channel,
        abstained: false,
        privacyWarning: false,
        hadError: true,
        retrievalHit: false,
        latencyMs: 0,
      });
      res.status(502).json({ error: message });
    }
  });

  // --- Public Knowledge Sources & Hybrid Retrieval Search ---
  app.get('/api/v1/documents', (req, res) => {
    const topic = typeof req.query.topic === 'string' ? req.query.topic : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const docs = getDocuments().filter((d) => {
      if (topic && topic !== 'all' && d.topic !== topic) return false;
      if (status && status !== 'all' && d.status !== status) return false;
      return true;
    });
    res.json({ documents: docs });
  });

  app.get('/api/v1/documents/:id/chunks', (req, res) => {
    const doc = getDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: doc, chunks: chunkDocument(doc) });
  });

  const searchSchema = z.object({
    query: z.string().min(1).max(400),
    topK: z.number().int().min(1).max(12).optional(),
    includeSuperseded: z.boolean().optional(),
    includeUnverified: z.boolean().optional(),
    mode: z.enum(['hybrid', 'keyword']).optional(),
  });

  app.post('/api/v1/search', rateLimit(60), (req, res) => {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a search query.' });
      return;
    }
    const result = retrieveKnowledge(parsed.data.query, {
      topK: parsed.data.topK ?? 6,
      includeSuperseded: parsed.data.includeSuperseded ?? true,
      includeUnverified: parsed.data.includeUnverified ?? true,
      mode: parsed.data.mode ?? 'hybrid',
    });
    res.json(result);
  });

  // --- Browser Voice Channel (Session + Real Gemini STT & TTS) ---
  app.post('/api/v1/voice/session', (req, res) => {
    const sessionId = `vs-${crypto.randomBytes(6).toString('hex')}`;
    const session = {
      sessionId,
      createdAt: new Date().toISOString(),
      consentAcknowledged: Boolean(req.body?.consentAcknowledged),
    };
    voiceSessions.set(sessionId, session);
    res.status(201).json({
      ...session,
      audioRetained: false,
      disclosure: 'Voice audio is processed transiently to generate your transcript and is not retained.',
    });
  });

  app.delete('/api/v1/voice/session/:sessionId', (req, res) => {
    voiceSessions.delete(req.params.sessionId);
    res.json({ deleted: true });
  });

  const transcribeSchema = z.object({
    audioBase64: z.string().min(16).max(6_000_000),
    mimeType: z.string().min(5).max(80).default('audio/webm'),
  });

  app.post('/api/v1/voice/transcribe', rateLimit(25), async (req, res) => {
    const parsed = transcribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }
    try {
      const start = performance.now();
      const transcript = await transcribeAudioWithGemini(parsed.data.audioBase64, parsed.data.mimeType);
      res.json({
        transcript,
        provider: 'gemini-3.5-transcribe',
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Audio transcription failed.';
      res.status(502).json({ error: message });
    }
  });

  const speakSchema = z.object({
    text: z.string().min(1).max(1200),
    voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).optional(),
  });

  app.post('/api/v1/voice/speak', rateLimit(25), async (req, res) => {
    const parsed = speakSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid speech synthesis request.' });
      return;
    }
    try {
      const start = performance.now();
      const audio = await synthesizeSpeechWithGemini(parsed.data.text, parsed.data.voice ?? 'Kore');
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mimeType,
        provider: 'gemini-3.8-flash-lite-tts',
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
      res.status(502).json({ error: message });
    }
  });

  // --- Unified Telephony Provider Registry & Routes (admin-only inspection) ---
  app.get('/api/v1/telephony/providers', requireAdmin, (_req, res) => {
    res.json({
      ...listTelephonyProviders(),
      callStats: callManager.getStats(),
    });
  });

  // Shared Mock Provider Webhook (local zero-cost development only)
  app.post('/api/v1/telephony/mock/webhook', rateLimit(40), async (req: RawBodyRequest, res) => {
    const provider = getTelephonyProvider('mock');
    const ctx = buildWebhookContext(req);
    const sig = provider.verifyWebhook(ctx);
    if (!sig.valid) {
      res.status(403).json({ error: sig.reason });
      return;
    }
    const event = provider.parseEvent(ctx);
    if (!event.callId) {
      res.status(400).json({ error: 'Missing call_id.' });
      return;
    }
    if (callManager.checkAndMarkEvent('mock', event.eventId)) {
      res.status(200).json({ received: true, duplicate: true, event_id: event.eventId });
      return;
    }
    if (event.eventType === 'call.initiated') {
      callManager.getOrCreateSession(event.callId, 'mock');
      const out = provider.formatResponse({ callId: event.callId, replyText: provider.getDisclosureText(), isDisclosure: true });
      res.status(out.status).type(out.contentType).send(out.body);
      return;
    }
    if (event.eventType === 'call.completed') {
      callManager.endSession(event.callId, 'mock');
      res.status(200).json({ received: true, call_id: event.callId, status: 'ended' });
      return;
    }
    if (event.eventType === 'call.barge_in') {
      callManager.recordBargeIn(event.callId, 'mock');
      res.status(200).json({ received: true, call_id: event.callId, barge_in: true });
      return;
    }
    if (!event.transcript) {
      res.status(400).json({ error: 'Missing transcript for call.transcription event.' });
      return;
    }
    const session = callManager.getOrCreateSession(event.callId, 'mock');
    const reply = await runSharedAgent({
      conversationId: session.conversationId,
      channel: 'telephone',
      message: event.transcript,
      history: session.history,
      engineMode: isGeminiConfigured() ? undefined : 'local_rag',
    });
    callManager.recordTurn(event.callId, 'mock', event.transcript, reply.spokenSummary);
    const out = provider.formatResponse({ callId: event.callId, replyText: reply.spokenSummary });
    res.status(out.status).type(out.contentType).send(out.body);
  });

  // --- Voicebip BYOM Webhook Route (HMAC-SHA256 + replay window + idempotency) ---
  app.post('/api/v1/telephony/voicebip/webhook', rateLimit(60), async (req: RawBodyRequest, res) => {
    const provider = getTelephonyProvider('voicebip');
    const ctx = buildWebhookContext(req);
    const sig = provider.verifyWebhook(ctx);
    if (!sig.valid) {
      res.status(401).json({ received: false, error: sig.reason });
      return;
    }

    const event = provider.parseEvent(ctx);
    if (!event.callId) {
      res.status(400).json({ received: false, error: 'Missing call_id in Voicebip webhook payload.' });
      return;
    }

    // Idempotency guard for Voicebip retries (X-Voicebip-Event-ID)
    if (callManager.checkAndMarkEvent('voicebip', event.eventId)) {
      res.status(200).json({ received: true, duplicate: true, event_id: event.eventId });
      return;
    }

    try {
      if (event.eventType === 'call.initiated') {
        callManager.getOrCreateSession(event.callId, 'voicebip');
        const out = provider.formatResponse({
          callId: event.callId,
          replyText: provider.getDisclosureText(),
          isDisclosure: true,
        });
        res.status(out.status).type(out.contentType).send(out.body);
        return;
      }

      if (event.eventType === 'call.barge_in') {
        callManager.recordBargeIn(event.callId, 'voicebip');
        res.status(200).json({ received: true, call_id: event.callId, barge_in_acknowledged: true });
        return;
      }

      if (event.eventType === 'call.completed') {
        callManager.endSession(event.callId, 'voicebip');
        res.status(200).json({ received: true, call_id: event.callId, status: 'ended' });
        return;
      }

      if (event.eventType === 'tool.invocation') {
        const toolName = event.toolName || '';
        const exec = executeAllowlistedTool(toolName, event.toolArgs ?? {});
        const out = provider.formatResponse({
          callId: event.callId,
          replyText: '',
          toolResult: { ok: exec.ok, ...exec.result },
        });
        res.status(out.status).type(out.contentType).send(out.body);
        return;
      }

      if (event.eventType === 'call.transcription') {
        if (!event.transcript) {
          const out = provider.formatResponse({
            callId: event.callId,
            replyText: 'I did not hear that clearly. Please repeat your NYSC question.',
          });
          res.status(out.status).type(out.contentType).send(out.body);
          return;
        }
        const session = callManager.getOrCreateSession(event.callId, 'voicebip');
        const historyToUse = event.conversationHistory?.length ? event.conversationHistory : session.history;
        const agentReply = await runSharedAgent({
          conversationId: session.conversationId,
          channel: 'telephone',
          message: event.transcript,
          history: historyToUse,
          engineMode: isGeminiConfigured() ? undefined : 'local_rag',
        });
        callManager.recordTurn(event.callId, 'voicebip', event.transcript, agentReply.spokenSummary);
        const out = provider.formatResponse({
          callId: event.callId,
          replyText: agentReply.spokenSummary,
        });
        res.status(out.status).type(out.contentType).send(out.body);
        return;
      }

      // Acknowledge unknown events cleanly so provider does not retry endlessly
      res.status(200).json({ received: true, ignored_event: event.eventType });
    } catch {
      const errResp = provider.formatError(
        'I am temporarily unable to reach the guidance service. Please try again shortly or visit nysc.gov.ng.'
      );
      res.status(errResp.status).type(errResp.contentType).send(errResp.body);
    }
  });

  // --- Twilio Inbound Telephony Webhooks (preserved & hardened) ---
  app.post('/api/v1/telephony/twilio/voice', rateLimit(60), (req: RawBodyRequest, res) => {
    const provider = getTelephonyProvider('twilio');
    const ctx = buildWebhookContext(req);
    const sig = provider.verifyWebhook(ctx);
    if (!sig.valid) {
      res.status(403).send(sig.reason || 'Invalid Twilio signature');
      return;
    }
    const event = provider.parseEvent(ctx);
    const callId = event.callId || `SIM-${crypto.randomBytes(4).toString('hex')}`;
    if (callManager.checkAndMarkEvent('twilio', event.eventId)) {
      res.status(200).type('text/xml').send('<Response/>');
      return;
    }
    callManager.getOrCreateSession(callId, 'twilio');
    const out = provider.formatResponse({
      callId,
      replyText: provider.getDisclosureText(),
      actionUrl: '/api/v1/telephony/twilio/gather',
      isDisclosure: true,
    });
    res.status(out.status).type(out.contentType).send(out.body);
  });

  app.post('/api/v1/telephony/twilio/gather', rateLimit(60), async (req: RawBodyRequest, res) => {
    const provider = getTelephonyProvider('twilio');
    const ctx = buildWebhookContext(req);
    const sig = provider.verifyWebhook(ctx);
    if (!sig.valid) {
      res.status(403).send(sig.reason || 'Invalid Twilio signature');
      return;
    }
    const event = provider.parseEvent(ctx);
    const callId = event.callId || `SIM-${crypto.randomBytes(4).toString('hex')}`;
    if (callManager.checkAndMarkEvent('twilio', event.eventId)) {
      res.status(200).type('text/xml').send('<Response/>');
      return;
    }
    if (!event.transcript) {
      const out = provider.formatResponse({
        callId,
        replyText: 'Sorry, I did not catch that question clearly. Please repeat it once more.',
        actionUrl: '/api/v1/telephony/twilio/gather',
      });
      res.status(out.status).type(out.contentType).send(out.body);
      return;
    }
    const session = callManager.getOrCreateSession(callId, 'twilio');
    try {
      const agentReply = await runSharedAgent({
        conversationId: session.conversationId,
        channel: 'telephone',
        message: event.transcript,
        history: session.history,
        engineMode: isGeminiConfigured() ? undefined : 'local_rag',
      });
      callManager.recordTurn(callId, 'twilio', event.transcript, agentReply.spokenSummary);
      const out = provider.formatResponse({
        callId,
        replyText: agentReply.spokenSummary,
        actionUrl: '/api/v1/telephony/twilio/gather',
      });
      res.status(out.status).type(out.contentType).send(out.body);
    } catch {
      const errOut = provider.formatError(
        'I am temporarily unable to reach the guidance service. Please try again shortly or visit nysc.gov.ng.',
        '/api/v1/telephony/twilio/gather'
      );
      res.status(errOut.status).type(errOut.contentType).send(errOut.body);
    }
  });

  // Hardened Twilio status callback (now enforces webhook signature verification!)
  app.post('/api/v1/telephony/twilio/status', rateLimit(60), (req: RawBodyRequest, res) => {
    const provider = getTelephonyProvider('twilio');
    const ctx = buildWebhookContext(req);
    const sig = provider.verifyWebhook(ctx);
    if (!sig.valid) {
      res.status(403).json({ received: false, error: sig.reason || 'Invalid Twilio signature' });
      return;
    }
    const event = provider.parseEvent(ctx);
    if (event.callId && event.eventType === 'call.completed') {
      callManager.endSession(event.callId, 'twilio');
    }
    res.json({ received: true });
  });

  // Safe Inbound Call Simulator endpoints (strictly inbound-only, uses active provider formatting)
  const simEndSchema = z.object({ callSid: z.string().min(4).max(120) });

  app.post('/api/v1/telephony/simulate/start', (_req, res) => {
    const activeProvider = getTelephonyProvider();
    const callSid = `CALL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const session = callManager.getOrCreateSession(callSid, getSelectedProviderName());
    res.json({
      session: {
        callSid: session.callId,
        startedAt: session.startedAt,
        status: session.status,
      },
      greeting: activeProvider.getDisclosureText(),
    });
  });

  app.post('/api/v1/telephony/simulate/end', (req, res) => {
    const parsed = simEndSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid callSid is required.' });
      return;
    }
    callManager.endSession(parsed.data.callSid, getSelectedProviderName());
    res.json({ ended: true, stats: callManager.getStats() });
  });

  // --- Research & Evaluation Endpoints ---
  app.get('/api/v1/research/benchmark', (_req, res) => {
    res.json({ items: loadStore().benchmark });
  });

  app.get('/api/v1/research/evaluations', (_req, res) => {
    res.json({ runs: loadStore().evaluationRuns });
  });

  const evalSchema = z.object({
    configuration: z.enum(['hybrid_active', 'keyword_only', 'unfiltered_freshness']).default('hybrid_active'),
  });

  app.post('/api/v1/evaluation/run', rateLimit(20), (req, res) => {
    const parsed = evalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid evaluation configuration.' });
      return;
    }
    const run = runBenchmarkEvaluation(parsed.data.configuration);
    res.json({ run });
  });

  app.get('/api/v1/decisions', (_req, res) => {
    const cleanText = (value: string) =>
      value
        .replace(/\bTwilio\b/gi, 'inbound carrier')
        .replace(/\bVoicebip\b/gi, 'inbound carrier')
        .replace(/\bfaster-whisper\/Piper locally or Gemini Audio APIs in cloud\b/gi, 'speech providers seamlessly')
        .replace(/\bGemini Audio APIs?\b/gi, 'cloud voice services')
        .replace(/\bGemini\b/gi, 'voice and text services')
        .replace(/\bfaster-whisper\b/gi, 'speech recognition')
        .replace(/\bPiper\b/gi, 'speech synthesis')
        .replace(/\bSIP\/VoIP\b/gi, 'phone line');
    const decisions = loadStore().decisions.map((d) => ({
      ...d,
      title: cleanText(d.title),
      context: cleanText(d.context),
      decision: cleanText(d.decision),
      consequences: cleanText(d.consequences),
      options: d.options.map(cleanText),
    }));
    res.json({ decisions });
  });

  // --- Directions & Free OpenStreetMap / OSRM Camp Routing ---
  app.get('/api/v1/directions/camps', (_req, res) => {
    res.json({ camps: NYSC_CAMPS });
  });

  app.get('/api/v1/directions/geocode', rateLimit(40), async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    const results = await geocodeNigerianAddress(q);
    res.json({ results });
  });

  app.get('/api/v1/directions/reverse', rateLimit(30), async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Invalid coordinates.' });
      return;
    }
    const label = await reverseGeocodeNigerianCoords(lat, lng);
    res.json({ label });
  });

  const routeSchema = z.object({
    originLat: z.number().min(-90).max(90),
    originLng: z.number().min(-180).max(180),
    campId: z.string().min(2).max(40),
  });

  app.post('/api/v1/directions/route', rateLimit(30), async (req, res) => {
    const parsed = routeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid origin coordinates and campId are required.' });
      return;
    }
    const camp = findCampById(parsed.data.campId);
    if (!camp) {
      res.status(404).json({ error: 'NYSC camp not found.' });
      return;
    }
    const route = await calculateDrivingRoute(
      { lat: parsed.data.originLat, lng: parsed.data.originLng },
      camp
    );
    res.json({ camp, ...route });
  });

  const parseLetterSchema = z.object({
    dataBase64: z
      .string()
      .min(64)
      .max(8_500_000)
      .regex(/^[A-Za-z0-9+/=\s]+$/, 'Invalid file encoding.'),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  });

  app.post('/api/v1/directions/parse-posting-letter', rateLimit(15), async (req, res) => {
    const parsed = parseLetterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please upload or snap a valid JPG, PNG, WEBP image, or PDF posting letter (max 6 MB).',
      });
      return;
    }
    try {
      const cleanedBase64 = parsed.data.dataBase64.replace(/\s+/g, '');
      const extracted = await extractPostingLetterDetails(cleanedBase64, parsed.data.mimeType);
      const matchedCamp = extracted.state
        ? findCampByMention(extracted.state)
        : extracted.ppaAddress
          ? findCampByMention(extracted.ppaAddress)
          : null;
      res.json({
        extracted: {
          ...extracted,
          campId: matchedCamp?.id ?? null,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not read the posting letter right now. Please type the address instead.';
      res.status(502).json({ error: message });
    }
  });

  const ppaRouteSchema = z.object({
    campId: z.string().min(2).max(40),
    ppaName: z.string().max(180).optional(),
    ppaAddress: z.string().max(260).optional(),
    lga: z.string().max(120).optional(),
    lgaSecretariatHint: z.string().max(200).optional(),
  });

  app.post('/api/v1/directions/ppa-route', rateLimit(30), async (req, res) => {
    const parsed = ppaRouteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select a camp and enter your PPA address or LGA.' });
      return;
    }
    const camp = findCampById(parsed.data.campId);
    if (!camp) {
      res.status(404).json({ error: 'Selected NYSC camp was not found.' });
      return;
    }
    const hasLocationDetail =
      (parsed.data.ppaName?.trim().length ?? 0) >= 2 ||
      (parsed.data.ppaAddress?.trim().length ?? 0) >= 2 ||
      (parsed.data.lga?.trim().length ?? 0) >= 2;
    if (!hasLocationDetail) {
      res.status(400).json({
        error: 'Enter a PPA name, street address, or Local Government Area (LGA) from your posting letter.',
      });
      return;
    }
    try {
      const result = await resolvePpaDestinationAndRoute({
        camp,
        ppaName: parsed.data.ppaName,
        ppaAddress: parsed.data.ppaAddress,
        lga: parsed.data.lga,
        lgaSecretariatHint: parsed.data.lgaSecretariatHint,
      });
      res.json(result);
    } catch {
      res.status(502).json({ error: 'Unable to calculate directions from camp right now. Please try again.' });
    }
  });

  // --- Admin Authentication & Knowledge Management Routes ---
  app.get('/api/v1/admin/status', (req, res) => {
    res.json({
      envConfigured: isEnvAdminConfigured(),
      claimed: isAdminClaimed(),
      authenticated: verifyAdminToken(req.headers.authorization),
    });
  });

  app.post('/api/v1/admin/bootstrap', rateLimit(10), (req, res) => {
    const password = String(req.body?.password || '');
    const result = bootstrapAdminPasscode(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.token });
  });

  app.post('/api/v1/admin/login', rateLimit(15), (req, res) => {
    const password = String(req.body?.password || '');
    const result = loginAdmin(password);
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    res.json({ token: result.token });
  });

  app.post('/api/v1/admin/logout', (req, res) => {
    revokeAdminToken(req.headers.authorization);
    res.json({ ok: true });
  });

  app.get('/api/v1/admin/metrics', requireAdmin, (_req, res) => {
    res.json({
      metrics: getOperationalMetrics(),
      callStats: callManager.getStats(),
      telephony: listTelephonyProviders(),
      supportAccount: getSupportAccount(),
    });
  });

  const patchSupportAccountSchema = z.object({
    enabled: z.boolean().optional(),
    header: z.string().trim().min(2, 'Header must be at least 2 characters.').max(80).optional(),
    message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(800).optional(),
    bankName: z.string().trim().min(2, 'Bank name must be at least 2 characters.').max(60).optional(),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{6,20}$/, 'Account number must contain 6 to 20 digits only.')
      .optional(),
    accountName: z.string().trim().min(2, 'Account name must be at least 2 characters.').max(100).optional(),
  });

  app.patch('/api/v1/admin/support-account', requireAdmin, rateLimit(20), (req, res) => {
    const parsed = patchSupportAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid support account details.' });
      return;
    }
    const updated = updateSupportAccount(parsed.data);
    res.json({ supportAccount: updated });
  });

  app.get('/api/v1/admin/documents', requireAdmin, (_req, res) => {
    res.json({ documents: getDocuments() });
  });

  const ingestSchema = z.object({
    title: z.string().min(4).max(160),
    issuingOrganisation: z.string().min(2).max(120),
    sourceUrl: z.string().url().refine(isSafeHttpUrl, 'Source URL must be a safe public HTTP/HTTPS URL.'),
    documentType: z.enum(['official_handbook', 'circular', 'portal_guide', 'faq_notice', 'public_release']),
    topic: z.enum([
      'registration_mobilisation',
      'orientation_camp',
      'monthly_clearance',
      'cds',
      'ppa_service_year',
      'relocation',
      'leave_procedures',
      'certificates_post_service',
      'official_support',
      'allowances_welfare',
    ]),
    publicationDate: z.string().nullable().optional(),
    effectiveDate: z.string().nullable().optional(),
    status: z.enum(['active', 'superseded', 'withdrawn', 'unverified']).default('unverified'),
    summary: z.string().min(10).max(500),
    rawContent: z.string().min(40).max(20000),
  });

  app.post('/api/v1/admin/documents/ingest', requireAdmin, (req, res) => {
    const parsed = ingestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid document fields.' });
      return;
    }
    const doc = addDocument({
      title: parsed.data.title,
      issuingOrganisation: parsed.data.issuingOrganisation,
      sourceUrl: parsed.data.sourceUrl,
      documentType: parsed.data.documentType,
      topic: parsed.data.topic,
      publicationDate: parsed.data.publicationDate || null,
      effectiveDate: parsed.data.effectiveDate || null,
      status: parsed.data.status,
      summary: parsed.data.summary,
      rawContent: parsed.data.rawContent,
    });
    res.status(201).json({ document: doc });
  });

  const patchDocSchema = z.object({
    status: z.enum(['active', 'superseded', 'withdrawn', 'unverified']).optional(),
    supersededBy: z.string().nullable().optional(),
    lastVerifiedAt: z.string().max(32).optional(),
    summary: z.string().min(10).max(500).optional(),
  });

  app.patch('/api/v1/admin/documents/:id', requireAdmin, (req, res) => {
    const parsed = patchDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update fields.' });
      return;
    }
    const updated = updateDocumentStatus(req.params.id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: updated });
  });

  app.post('/api/v1/admin/documents/:id/reindex', requireAdmin, (req, res) => {
    const updated = reindexDocument(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: updated });
  });

  app.delete('/api/v1/admin/documents/:id', requireAdmin, (req, res) => {
    const ok = deleteDocument(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  const patchDecisionSchema = z.object({
    status: z.enum(['accepted', 'open', 'deferred']).optional(),
    decision: z.string().min(4).max(600).optional(),
    consequences: z.string().min(4).max(600).optional(),
  });

  app.patch('/api/v1/admin/decisions/:id', requireAdmin, (req, res) => {
    const parsed = patchDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision update.' });
      return;
    }
    const updated = updateDecisionRecord(req.params.id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Decision record not found.' });
      return;
    }
    res.json({ decision: updated });
  });

  return app;
}

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);

  // WebSocket transports routed cleanly via noServer upgrade handler so paths never conflict
  const wss = new WebSocketServer({ noServer: true });
  const liveWss = new WebSocketServer({ noServer: true });

  liveWss.on('connection', (ws) => {
    handleLiveVoiceConnection(ws);
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(request.url || '/', 'http://localhost').pathname;
      if (pathname === '/api/v1/voice/live') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request);
        });
      } else if (pathname === '/api/v1/voice/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
      // Leave other upgrade paths (e.g., Vite) unhandled here
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    // Bind a unique server-generated sessionId to this socket to prevent cross-session spoofing
    const scopedConversationId = `ws-${crypto.randomBytes(8).toString('hex')}`;
    const socketHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    ws.send(
      JSON.stringify({
        type: 'connected',
        conversationId: scopedConversationId,
        disclosure: 'Connected to Naija Corper shared voice channel. Audio is not retained.',
      })
    );

    ws.on('message', async (raw) => {
      try {
        const data = JSON.parse(raw.toString()) as {
          type?: string;
          message?: string;
          engineMode?: 'gemini' | 'local_rag';
        };
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
          return;
        }
        if (data.type === 'reset') {
          socketHistory.length = 0;
          ws.send(JSON.stringify({ type: 'reset_ok', conversationId: scopedConversationId }));
          return;
        }
        if (data.type === 'utterance' && typeof data.message === 'string' && data.message.trim()) {
          const text = data.message.trim().slice(0, 2000);
          ws.send(JSON.stringify({ type: 'state', state: 'processing' }));
          const reply = await runSharedAgent({
            conversationId: scopedConversationId,
            channel: 'web_voice',
            message: text,
            history: socketHistory.slice(-8),
            engineMode: data.engineMode,
          });
          socketHistory.push(
            { role: 'user', content: text },
            { role: 'assistant', content: reply.spokenSummary }
          );
          if (socketHistory.length > 12) socketHistory.splice(0, socketHistory.length - 12);
          ws.send(JSON.stringify({ type: 'reply', payload: reply }));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Voice message error.';
        ws.send(JSON.stringify({ type: 'error', error: msg }));
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Naija Corper server listening on http://localhost:${PORT} (telephony: ${getSelectedProviderName()})`);
  });
}

// Only bind HTTP listener when executed directly (allows importing createApp in integration tests)
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('server.ts')) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
