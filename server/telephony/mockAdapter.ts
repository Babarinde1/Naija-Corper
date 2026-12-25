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

export const SHARED_CALL_DISCLOSURE =
  'Hello! Thank you for calling Naija Corper, your independent NYSC guide. How can I help you today?';

export class MockTelephonyAdapter implements TelephonyProvider {
  public readonly name = 'mock' as const;

  isConfigured(): boolean {
    return true;
  }

  getMaskedNumber(): string | null {
    return 'Local Sandbox Simulator';
  }

  getCapabilities(): TelephonyCapabilities {
    return {
      inboundCalls: true,
      outboundCallsEnabled: false,
      webhookSignatureVerification: 'None required (local mock mode only)',
      sandboxModeAvailable: true,
      speechTransport: 'simulated_local',
      bidirectionalRawAudioStreaming: false,
      nativeBargeInEvents: true,
      toolInvocationWebhook: true,
      billingCurrency: 'NGN 0 (local)',
    };
  }

  verifyWebhook(): SignatureVerificationResult {
    // Mock adapter is strictly for local/sandbox development without live carrier secrets.
    if (process.env.NODE_ENV === 'production') {
      return { valid: false, reason: 'Mock telephony webhook is disabled in production mode.' };
    }
    return { valid: true };
  }

  parseEvent(ctx: TelephonyWebhookContext): NormalizedCallEvent {
    const body = ctx.parsedBody;
    const callId = String(body.call_id || body.callSid || `MOCK-${crypto.randomBytes(4).toString('hex')}`).slice(0, 100);
    const eventId = String(body.event_id || `${callId}-${Date.now()}`).slice(0, 120);
    const rawType = String(body.event_type || 'call.transcription');
    const eventType =
      rawType === 'call.initiated' ||
      rawType === 'call.transcription' ||
      rawType === 'call.barge_in' ||
      rawType === 'call.completed' ||
      rawType === 'tool.invocation'
        ? rawType
        : 'call.transcription';

    return {
      provider: 'mock',
      eventId,
      eventType,
      callId,
      transcript: typeof body.transcript === 'string' ? body.transcript.trim() : undefined,
      direction: 'inbound',
    };
  }

  formatResponse(payload: ProviderDeliveryPayload): ProviderHttpResponse {
    return {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        provider: 'mock',
        call_id: payload.callId,
        response_text: payload.replyText,
        end_call: Boolean(payload.endCall),
        tool_result: payload.toolResult ?? null,
      }),
    };
  }

  formatError(message: string): ProviderHttpResponse {
    return {
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ provider: 'mock', error: message }),
    };
  }

  getDisclosureText(): string {
    return SHARED_CALL_DISCLOSURE;
  }
}
