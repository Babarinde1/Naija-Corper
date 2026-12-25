export type TelephonyProviderName = 'mock' | 'voicebip' | 'twilio';

export type NormalizedCallEventType =
  | 'call.initiated'
  | 'call.transcription'
  | 'call.barge_in'
  | 'call.completed'
  | 'tool.invocation'
  | 'unknown';

export interface TelephonyWebhookContext {
  fullUrl: string;
  rawBody: string;
  headers: Record<string, string | undefined>;
  parsedBody: Record<string, unknown>;
}

export interface SignatureVerificationResult {
  valid: boolean;
  reason?: string;
  usedPreviousSecret?: boolean;
}

export interface NormalizedCallEvent {
  provider: TelephonyProviderName;
  eventId: string;
  eventType: NormalizedCallEventType;
  callId: string;
  transcript?: string;
  callStatus?: string;
  direction?: 'inbound' | 'outbound';
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  rawTimestamp?: number;
}

export interface ProviderDeliveryPayload {
  callId: string;
  replyText: string;
  actionUrl?: string;
  endCall?: boolean;
  toolResult?: Record<string, unknown>;
  isDisclosure?: boolean;
}

export interface ProviderHttpResponse {
  status: number;
  contentType: string;
  body: string;
}

export interface TelephonyCapabilities {
  inboundCalls: boolean;
  outboundCallsEnabled: false; // MVP safety rule: strictly inbound-only
  webhookSignatureVerification: string;
  sandboxModeAvailable: boolean;
  speechTransport: 'webhook_turn_based' | 'event_websocket_plus_webhook' | 'simulated_local';
  bidirectionalRawAudioStreaming: boolean;
  nativeBargeInEvents: boolean;
  toolInvocationWebhook: boolean;
  billingCurrency: string;
}

export interface TelephonyProvider {
  readonly name: TelephonyProviderName;
  isConfigured(): boolean;
  getMaskedNumber(): string | null;
  getCapabilities(): TelephonyCapabilities;
  verifyWebhook(ctx: TelephonyWebhookContext): SignatureVerificationResult;
  parseEvent(ctx: TelephonyWebhookContext): NormalizedCallEvent;
  formatResponse(payload: ProviderDeliveryPayload): ProviderHttpResponse;
  formatError(message: string, actionUrl?: string): ProviderHttpResponse;
  getDisclosureText(): string;
}
