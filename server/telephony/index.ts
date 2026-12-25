import type { TelephonyProvider, TelephonyProviderName } from './interfaces.js';
import { MockTelephonyAdapter } from './mockAdapter.js';
import { TwilioAdapter } from './twilioAdapter.js';
import { VoicebipAdapter } from './voicebipAdapter.js';

export type { TelephonyProvider, TelephonyProviderName } from './interfaces.js';
export { callManager, CallManager } from './callManager.js';
export { MockTelephonyAdapter, SHARED_CALL_DISCLOSURE } from './mockAdapter.js';
export { TwilioAdapter } from './twilioAdapter.js';
export { VoicebipAdapter } from './voicebipAdapter.js';

export function getSelectedProviderName(): TelephonyProviderName {
  const raw = (process.env.TELEPHONY_PROVIDER || 'mock').trim().toLowerCase();
  if (raw === 'voicebip') return 'voicebip';
  if (raw === 'twilio') return 'twilio';
  return 'mock';
}

export function getTelephonyProvider(name?: TelephonyProviderName): TelephonyProvider {
  const resolved = name ?? getSelectedProviderName();
  switch (resolved) {
    case 'voicebip':
      return new VoicebipAdapter();
    case 'twilio':
      return new TwilioAdapter();
    default:
      return new MockTelephonyAdapter();
  }
}

export function listTelephonyProviders() {
  const active = getSelectedProviderName();
  const providers: TelephonyProvider[] = [
    new MockTelephonyAdapter(),
    new VoicebipAdapter(),
    new TwilioAdapter(),
  ];
  return {
    activeProvider: active,
    providers: providers.map((p) => ({
      name: p.name,
      configured: p.isConfigured(),
      maskedNumber: p.getMaskedNumber(),
      capabilities: p.getCapabilities(),
    })),
  };
}
