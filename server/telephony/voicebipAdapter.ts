import crypto from 'node:crypto';
import type {
  NormalizedCallEvent,
  ProviderDeliveryPayload,
  ProviderHttpResponse,
  SignatureVerificationResult,
  TelephonyCapabilities,
  TelephonyProvider,
  TelephonyWebhookContext,
} from './interfaces.js';
import { SHARED_CALL_DISCLOSURE } from './mockAdapter.js';

const REPLAY_WINDOW_SECONDS = 300; // Official Voicebip docs recommend rejecting webhooks > 5 min old

function computeVoicebipHmac(secret: string, timestamp: string, rawBody: string): string {
  const signedPayload = `${timestamp}.${rawBody}`;
  return crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
}

function safeHexEqual(receivedHex: string, expectedHex: string): boolean {
  const cleanReceived = receivedHex.trim().toLowerCase();
  const cleanExpected = expectedHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanReceived) || cleanReceived.length !== cleanExpected.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(cleanReceived, 'hex'), Buffer.from(cleanExpected, 'hex'));
}

/**
 * VoicebipAdapter — Built strictly against verified official documentation (docs.voicebip.com):
 * - Auth: Bearer token (pk_test_ for sandbox at NGN 0 / pk_live_ for production)
 * - Webhook Verification: HMAC-SHA256 over "{X-Voicebip-Timestamp}.{raw_body}"
 *   Headers: X-Voicebip-Signature ("sha256=<hex>"), X-Voicebip-Signature-Previous (rotation grace),
 *            X-Voicebip-Timestamp (Unix seconds), X-Voicebip-Event-ID (stable retry ID).
 * - BYOM events handled: call.initiated, call.transcription, call.barge_in, call.completed, tool.invocation
 * - Streaming reality: Voicebip WebSocket (`wss://api.voicebip.com/v1/calls/{callId}/stream`) emits
 *   real-time event/transcript JSON payloads; it does NOT expose raw bidirectional PCM media streaming.
 */
export class VoicebipAdapter implements TelephonyProvider {
  public readonly name = 'voicebip' as const;

  private getApiKey(): string {
    return process.env.VOICEBIP_API_KEY?.trim() || '';
  }

  private getWebhookSecret(): string {
    return process.env.VOICEBIP_WEBHOOK_SECRET?.trim() || process.env.VOICEBIP_SIGNING_SECRET?.trim() || '';
  }

  private getPreviousWebhookSecret(): string {
    return process.env.VOICEBIP_WEBHOOK_SECRET_PREVIOUS?.trim() || '';
  }

  private getPhoneNumber(): string {
    return process.env.VOICEBIP_PHONE_NUMBER?.trim() || '';
  }

  isSandboxKey(): boolean {
    return this.getApiKey().startsWith('pk_test_');
  }

  isConfigured(): boolean {
    return Boolean(this.getWebhookSecret() && this.getApiKey());
  }

  getMaskedNumber(): string | null {
    const num = this.getPhoneNumber();
    if (!num) return this.isSandboxKey() ? '+234800000•••• (sandbox)' : null;
    if (num.length <= 6) return num;
    return `${num.slice(0, 6)} ••• ${num.slice(-4)}`;
  }

  getCapabilities(): TelephonyCapabilities {
    return {
      inboundCalls: true,
      outboundCallsEnabled: false,
      webhookSignatureVerification: 'HMAC-SHA256 (X-Voicebip-Signature over timestamp.raw_body)',
      sandboxModeAvailable: true,
      speechTransport: 'event_websocket_plus_webhook',
      bidirectionalRawAudioStreaming: false, // Official docs show transcript/event WS, not raw PCM stream
      nativeBargeInEvents: true,
      toolInvocationWebhook: true,
      billingCurrency: 'NGN (kobo)',
    };
  }

  verifyWebhook(ctx: TelephonyWebhookContext): SignatureVerificationResult {
    const secret = this.getWebhookSecret();
    if (!secret) {
      return {
        valid: false,
        reason: 'VOICEBIP_WEBHOOK_SECRET is not configured. Refusing unsigned Voicebip webhook.',
      };
    }

    const signatureHeader =
      ctx.headers['x-voicebip-signature'] || ctx.headers['X-Voicebip-Signature'] || '';
    const previousSigHeader =
      ctx.headers['x-voicebip-signature-previous'] || ctx.headers['X-Voicebip-Signature-Previous'] || '';
    const timestamp =
      ctx.headers['x-voicebip-timestamp'] || ctx.headers['X-Voicebip-Timestamp'] || '';

    if (!signatureHeader || !timestamp) {
      return { valid: false, reason: 'Missing X-Voicebip-Signature or X-Voicebip-Timestamp header.' };
    }

    // Validate Unix seconds timestamp to guard against replay attacks (> 5 minutes)
    const tsSeconds = Number(timestamp);
    if (!Number.isFinite(tsSeconds) || tsSeconds <= 0) {
      return { valid: false, reason: 'Invalid X-Voicebip-Timestamp value.' };
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - tsSeconds) > REPLAY_WINDOW_SECONDS) {
      return { valid: false, reason: 'Webhook timestamp outside 5-minute replay protection window.' };
    }

    const receivedHex = signatureHeader.startsWith('sha256=')
      ? signatureHeader.slice('sha256='.length)
      : signatureHeader;

    const expectedHex = computeVoicebipHmac(secret, timestamp, ctx.rawBody);
    if (safeHexEqual(receivedHex, expectedHex)) {
      return { valid: true };
    }

    // Support Voicebip 24-hour secret rotation grace window if configured
    const previousSecret = this.getPreviousWebhookSecret();
    if (previousSecret) {
      const prevCandidate = previousSigHeader.startsWith('sha256=')
        ? previousSigHeader.slice('sha256='.length)
        : previousSigHeader || receivedHex;
      const expectedPrevHex = computeVoicebipHmac(previousSecret, timestamp, ctx.rawBody);
      if (safeHexEqual(prevCandidate, expectedPrevHex)) {
        return { valid: true, usedPreviousSecret: true };
      }
    }

    return { valid: false, reason: 'Invalid X-Voicebip-Signature digest.' };
  }

  parseEvent(ctx: TelephonyWebhookContext): NormalizedCallEvent {
    const body = ctx.parsedBody;
    const rawEventId =
      ctx.headers['x-voicebip-event-id'] ||
      ctx.headers['X-Voicebip-Event-ID'] ||
      (typeof body.event_id === 'string' ? body.event_id : '') ||
      crypto.createHash('sha256').update(ctx.rawBody).digest('hex').slice(0, 24);

    const rawType = String(body.event_type || body.event || '').trim();
    const dataObj =
      body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;

    const callId = String(body.call_id || dataObj.call_id || '').trim();
    const transcriptCandidate =
      dataObj.transcript ?? dataObj.text ?? body.transcript ?? body.text;
    const transcript = typeof transcriptCandidate === 'string' ? transcriptCandidate.trim() : undefined;

    let eventType: NormalizedCallEvent['eventType'] = 'unknown';
    if (rawType === 'call.initiated') eventType = 'call.initiated';
    else if (rawType === 'call.transcription') eventType = 'call.transcription';
    else if (rawType === 'call.barge_in') eventType = 'call.barge_in';
    else if (rawType === 'call.completed') eventType = 'call.completed';
    else if (rawType === 'tool.invocation') eventType = 'tool.invocation';

    const toolObj =
      dataObj.tool && typeof dataObj.tool === 'object' && !Array.isArray(dataObj.tool)
        ? (dataObj.tool as Record<string, unknown>)
        : null;

    const rawHistory = dataObj.conversation_history ?? body.conversation_history;
    const conversationHistory = Array.isArray(rawHistory)
      ? rawHistory
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(m) &&
              typeof m === 'object' &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-20)
      : undefined;

    const direction = dataObj.direction === 'outbound' ? 'outbound' : 'inbound';
    const rawTs = Number(ctx.headers['x-voicebip-timestamp'] || ctx.headers['X-Voicebip-Timestamp']);

    return {
      provider: 'voicebip',
      eventId: String(rawEventId),
      eventType,
      callId,
      transcript,
      direction,
      toolName: toolObj && typeof toolObj.name === 'string' ? toolObj.name : undefined,
      toolArgs:
        toolObj && toolObj.arguments && typeof toolObj.arguments === 'object'
          ? (toolObj.arguments as Record<string, unknown>)
          : undefined,
      conversationHistory,
      rawTimestamp: Number.isFinite(rawTs) ? rawTs : undefined,
    };
  }

  formatResponse(payload: ProviderDeliveryPayload): ProviderHttpResponse {
    if (payload.toolResult) {
      return {
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          received: true,
          call_id: payload.callId,
          result: payload.toolResult,
        }),
      };
    }

    return {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        received: true,
        call_id: payload.callId,
        response: payload.replyText,
        end_call: Boolean(payload.endCall),
      }),
    };
  }

  formatError(message: string): ProviderHttpResponse {
    return {
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        received: false,
        error: message,
      }),
    };
  }

  getDisclosureText(): string {
    return SHARED_CALL_DISCLOSURE;
  }
}
