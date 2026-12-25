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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export class TwilioAdapter implements TelephonyProvider {
  public readonly name = 'twilio' as const;

  private getAuthToken(): string {
    return process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  }

  private getPhoneNumber(): string {
    return process.env.TWILIO_PHONE_NUMBER?.trim() || process.env.TWILIO_SERVICE_NUMBER?.trim() || '';
  }

  isConfigured(): boolean {
    return Boolean(this.getAuthToken() && this.getPhoneNumber());
  }

  getMaskedNumber(): string | null {
    const num = this.getPhoneNumber();
    if (!num) return null;
    if (num.length <= 6) return num;
    return `${num.slice(0, 4)} ••• ${num.slice(-4)}`;
  }

  getCapabilities(): TelephonyCapabilities {
    return {
      inboundCalls: true,
      outboundCallsEnabled: false,
      webhookSignatureVerification: 'HMAC-SHA1 (X-Twilio-Signature)',
      sandboxModeAvailable: true,
      speechTransport: 'webhook_turn_based',
      bidirectionalRawAudioStreaming: false,
      nativeBargeInEvents: false,
      toolInvocationWebhook: false,
      billingCurrency: 'USD',
    };
  }

  verifyWebhook(ctx: TelephonyWebhookContext): SignatureVerificationResult {
    const authToken = this.getAuthToken();
    const isProd = process.env.NODE_ENV === 'production';

    if (!authToken) {
      if (isProd) {
        return { valid: false, reason: 'TWILIO_AUTH_TOKEN is required in production.' };
      }
      // Allow unsigned test payloads only in non-production local dev when token is absent
      return { valid: true };
    }

    const signatureHeader = ctx.headers['x-twilio-signature'] || ctx.headers['X-Twilio-Signature'];
    if (!signatureHeader) {
      return { valid: false, reason: 'Missing X-Twilio-Signature header.' };
    }

    const postParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(ctx.parsedBody)) {
      postParams[k] = String(v ?? '');
    }

    const sortedKeys = Object.keys(postParams).sort();
    let data = ctx.fullUrl;
    for (const key of sortedKeys) {
      data += key + postParams[key];
    }

    const computed = crypto.createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
    const a = Buffer.from(computed);
    const b = Buffer.from(signatureHeader);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'Invalid X-Twilio-Signature.' };
    }
    return { valid: true };
  }

  parseEvent(ctx: TelephonyWebhookContext): NormalizedCallEvent {
    const body = ctx.parsedBody;
    const callId = String(body.CallSid || '').trim();
    const callStatus = typeof body.CallStatus === 'string' ? body.CallStatus.toLowerCase() : undefined;
    const speech = typeof body.SpeechResult === 'string' ? body.SpeechResult.trim() : undefined;
    const sid = String(body.MessageSid || body.CallSid || '');
    const seq = String(body.SequenceNumber || '');

    let eventType: NormalizedCallEvent['eventType'] = 'call.initiated';
    if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || callStatus === 'no-answer') {
      eventType = 'call.completed';
    } else if (speech !== undefined) {
      eventType = 'call.transcription';
    }

    const eventId = `${sid}:${eventType}:${seq || speech?.slice(0, 24) || callStatus || 'init'}`;
    return {
      provider: 'twilio',
      eventId,
      eventType,
      callId,
      transcript: speech,
      callStatus,
      direction: 'inbound',
    };
  }

  formatResponse(payload: ProviderDeliveryPayload): ProviderHttpResponse {
    const actionUrl = payload.actionUrl || '/api/v1/telephony/twilio/gather';
    if (payload.endCall) {
      return {
        status: 200,
        contentType: 'text/xml',
        body: `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">${escapeXml(payload.replyText)}</Say>
  <Hangup/>
</Response>`,
      };
    }

    const promptSuffix = payload.isDisclosure
      ? ''
      : ' You can ask another follow-up question now, or hang up to end the call.';
    const fallbackSay = payload.isDisclosure
      ? 'We did not hear a question. Please visit nysc.gov.ng or call back whenever you are ready. Goodbye.'
      : 'Thank you for calling Naija Corper. Goodbye.';

    return {
      status: 200,
      contentType: 'text/xml',
      body: `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" language="en-NG" speechTimeout="auto" action="${escapeXml(actionUrl)}" method="POST">
    <Say voice="Polly.Joanna">${escapeXml(payload.replyText + promptSuffix)}</Say>
  </Gather>
  <Say voice="Polly.Joanna">${escapeXml(fallbackSay)}</Say>
  <Hangup/>
</Response>`,
    };
  }

  formatError(message: string, actionUrl = '/api/v1/telephony/twilio/gather'): ProviderHttpResponse {
    return this.formatResponse({
      callId: 'error',
      replyText: message,
      actionUrl,
      endCall: false,
    });
  }

  getDisclosureText(): string {
    return SHARED_CALL_DISCLOSURE;
  }
}
