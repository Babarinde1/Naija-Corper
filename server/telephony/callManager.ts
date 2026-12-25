import type { TelephonyProviderName } from './interfaces.js';

export interface ManagedCallSession {
  callId: string;
  provider: TelephonyProviderName;
  direction: 'inbound';
  status: 'ringing' | 'disclosure' | 'active' | 'ended';
  startedAt: string;
  updatedAt: number;
  endedAt?: string;
  turns: number;
  bargeInCount: number;
  recordingEnabled: false; // Privacy default: never record raw audio
  conversationId: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours
const DEDUP_TTL_MS = 1000 * 60 * 15; // 15 minutes
const MAX_EVENTS = 5000;
const MAX_SESSIONS = 1000;

export class CallManager {
  private sessions = new Map<string, ManagedCallSession>();
  private processedEventIds = new Map<string, number>();

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, ts] of this.processedEventIds.entries()) {
      if (now - ts > DEDUP_TTL_MS) this.processedEventIds.delete(id);
    }
    if (this.processedEventIds.size > MAX_EVENTS) {
      const oldest = Array.from(this.processedEventIds.entries()).sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < oldest.length - MAX_EVENTS; i++) {
        this.processedEventIds.delete(oldest[i][0]);
      }
    }
    for (const [cid, s] of this.sessions.entries()) {
      if (now - s.updatedAt > SESSION_TTL_MS) this.sessions.delete(cid);
    }
    if (this.sessions.size > MAX_SESSIONS) {
      const oldest = Array.from(this.sessions.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
      for (let i = 0; i < oldest.length - MAX_SESSIONS; i++) {
        this.sessions.delete(oldest[i][0]);
      }
    }
  }

  /**
   * Returns true if this eventId has already been processed (idempotency guard).
   * Marks it processed if new.
   */
  public checkAndMarkEvent(provider: TelephonyProviderName, eventId: string): boolean {
    this.pruneExpired();
    const key = `${provider}:${eventId}`;
    if (this.processedEventIds.has(key)) {
      return true;
    }
    this.processedEventIds.set(key, Date.now());
    return false;
  }

  public getOrCreateSession(callId: string, provider: TelephonyProviderName): ManagedCallSession {
    this.pruneExpired();
    const key = `${provider}:${callId}`;
    const existing = this.sessions.get(key);
    if (existing) {
      existing.updatedAt = Date.now();
      return existing;
    }
    const created: ManagedCallSession = {
      callId,
      provider,
      direction: 'inbound',
      status: 'disclosure',
      startedAt: new Date().toISOString(),
      updatedAt: Date.now(),
      turns: 0,
      bargeInCount: 0,
      recordingEnabled: false,
      conversationId: `tel-${provider}-${callId}`,
      history: [],
    };
    this.sessions.set(key, created);
    return created;
  }

  public recordTurn(
    callId: string,
    provider: TelephonyProviderName,
    userText: string,
    assistantText: string
  ): ManagedCallSession {
    const s = this.getOrCreateSession(callId, provider);
    s.status = 'active';
    s.turns += 1;
    s.updatedAt = Date.now();
    // Keep strictly bounded in-memory session context (max 12 messages)
    s.history.push(
      { role: 'user', content: userText.slice(0, 600) },
      { role: 'assistant', content: assistantText.slice(0, 800) }
    );
    if (s.history.length > 12) {
      s.history = s.history.slice(-12);
    }
    return s;
  }

  public recordBargeIn(callId: string, provider: TelephonyProviderName): void {
    const s = this.getOrCreateSession(callId, provider);
    s.bargeInCount += 1;
    s.updatedAt = Date.now();
  }

  public endSession(callId: string, provider: TelephonyProviderName): boolean {
    const key = `${provider}:${callId}`;
    const s = this.sessions.get(key);
    if (!s) return false;
    s.status = 'ended';
    s.endedAt = new Date().toISOString();
    s.updatedAt = Date.now();
    // Clear in-memory conversation transcript promptly once call finishes
    s.history = [];
    return true;
  }

  public getStats(): { activeCount: number; recentEnded: number; dedupCacheSize: number } {
    this.pruneExpired();
    let activeCount = 0;
    let recentEnded = 0;
    for (const s of this.sessions.values()) {
      if (s.status === 'ended') recentEnded += 1;
      else activeCount += 1;
    }
    return {
      activeCount,
      recentEnded,
      dedupCacheSize: this.processedEventIds.size,
    };
  }

  public clearForTests(): void {
    this.sessions.clear();
    this.processedEventIds.clear();
  }
}

export const callManager = new CallManager();
