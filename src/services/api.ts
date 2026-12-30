import type {
  AdminTelephonyInfo,
  BenchmarkItem,
  Channel,
  ChatResponsePayload,
  DecisionRecord,
  DocumentChunk,
  DocumentStatus,
  DocumentTopic,
  EvaluationRun,
  KnowledgeDocument,
  OperationalMetrics,
  PublicConfig,
  RetrievedChunk,
  SupportAccountConfig,
} from '../types';

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getPublicConfig: () => requestJson<PublicConfig>('/api/v1/config/public'),

  getSupportAccount: () => requestJson<{ supportAccount: SupportAccountConfig }>('/api/v1/support-account'),

  sendChat: (payload: {
    conversationId?: string;
    channel: Channel;
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    engineMode?: 'gemini' | 'local_rag';
  }) =>
    requestJson<ChatResponsePayload>('/api/v1/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listDocuments: (params?: { topic?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.topic && params.topic !== 'all') qs.set('topic', params.topic);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ documents: KnowledgeDocument[] }>(`/api/v1/documents${suffix}`);
  },

  getDocumentChunks: (id: string) =>
    requestJson<{ document: KnowledgeDocument; chunks: DocumentChunk[] }>(`/api/v1/documents/${encodeURIComponent(id)}/chunks`),

  searchKnowledge: (payload: {
    query: string;
    topK?: number;
    includeSuperseded?: boolean;
    includeUnverified?: boolean;
    mode?: 'hybrid' | 'keyword';
  }) =>
    requestJson<{ chunks: RetrievedChunk[]; conflictDetected: boolean; freshnessNote: string | null }>('/api/v1/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startVoiceSession: () =>
    requestJson<{ sessionId: string; audioRetained: boolean; disclosure: string }>('/api/v1/voice/session', {
      method: 'POST',
      body: JSON.stringify({ consentAcknowledged: true }),
    }),

  endVoiceSession: (sessionId: string) =>
    requestJson<{ deleted: boolean }>(`/api/v1/voice/session/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  transcribeAudio: (audioBase64: string, mimeType: string) =>
    requestJson<{ transcript: string; provider: string; latencyMs: number }>('/api/v1/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),

  speakText: (text: string, voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore') =>
    requestJson<{ audioBase64: string; mimeType: string; provider: string; latencyMs: number }>('/api/v1/voice/speak', {
      method: 'POST',
      body: JSON.stringify({ text, voice }),
    }),

  startSimulatedCall: () =>
    requestJson<{
      session: { callSid: string; startedAt: string; status: string };
      greeting: string;
    }>('/api/v1/telephony/simulate/start', { method: 'POST' }),

  endSimulatedCall: (callSid: string) =>
    requestJson<{ ended: boolean }>('/api/v1/telephony/simulate/end', {
      method: 'POST',
      body: JSON.stringify({ callSid }),
    }),

  getBenchmark: () => requestJson<{ items: BenchmarkItem[] }>('/api/v1/research/benchmark'),

  getEvaluations: () => requestJson<{ runs: EvaluationRun[] }>('/api/v1/research/evaluations'),

  runEvaluation: (configuration: EvaluationRun['configuration']) =>
    requestJson<{ run: EvaluationRun }>('/api/v1/evaluation/run', {
      method: 'POST',
      body: JSON.stringify({ configuration }),
    }),

  getDecisions: () => requestJson<{ decisions: DecisionRecord[] }>('/api/v1/decisions'),

  // Admin auth (Bearer token kept strictly in React state memory)
  getAdminStatus: (token: string | null) =>
    requestJson<{ envConfigured: boolean; claimed: boolean; authenticated: boolean }>('/api/v1/admin/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  bootstrapAdmin: (password: string) =>
    requestJson<{ token: string }>('/api/v1/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  loginAdmin: (password: string) =>
    requestJson<{ token: string }>('/api/v1/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  logoutAdmin: (token: string) =>
    requestJson<{ ok: boolean }>('/api/v1/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  getAdminMetrics: (token: string) =>
    requestJson<{
      metrics: OperationalMetrics;
      callStats: { activeCount: number; recentEnded: number };
      telephony: AdminTelephonyInfo;
      supportAccount: SupportAccountConfig;
    }>('/api/v1/admin/metrics', { headers: { Authorization: `Bearer ${token}` } }),

  updateSupportAccount: (
    token: string,
    updates: Partial<Omit<SupportAccountConfig, 'updatedAt'>>
  ) =>
    requestJson<{ supportAccount: SupportAccountConfig }>('/api/v1/admin/support-account', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(updates),
    }),

  getAdminDocuments: (token: string) =>
    requestJson<{ documents: KnowledgeDocument[] }>('/api/v1/admin/documents', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  ingestDocument: (
    token: string,
    payload: {
      title: string;
      issuingOrganisation: string;
      sourceUrl: string;
      documentType: KnowledgeDocument['documentType'];
      topic: DocumentTopic;
      publicationDate?: string | null;
      effectiveDate?: string | null;
      status: DocumentStatus;
      summary: string;
      rawContent: string;
    }
  ) =>
    requestJson<{ document: KnowledgeDocument }>('/api/v1/admin/documents/ingest', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  updateDocument: (
    token: string,
    id: string,
    updates: { status?: DocumentStatus; supersededBy?: string | null; lastVerifiedAt?: string }
  ) =>
    requestJson<{ document: KnowledgeDocument }>(`/api/v1/admin/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(updates),
    }),

  reindexDocument: (token: string, id: string) =>
    requestJson<{ document: KnowledgeDocument }>(`/api/v1/admin/documents/${encodeURIComponent(id)}/reindex`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  deleteDocument: (token: string, id: string) =>
    requestJson<{ deleted: boolean }>(`/api/v1/admin/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  updateDecision: (
    token: string,
    id: string,
    updates: Partial<Pick<DecisionRecord, 'status' | 'decision' | 'consequences'>>
  ) =>
    requestJson<{ decision: DecisionRecord }>(`/api/v1/admin/decisions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(updates),
    }),

  // --- Directions & Free OpenStreetMap / OSRM Routing ---
  geocodeAddress: (q: string) =>
    requestJson<{
      results: Array<{ label: string; lat: number; lng: number; source: 'nominatim' | 'photon' }>;
    }>(`/api/v1/directions/geocode?q=${encodeURIComponent(q)}`),

  reverseGeocode: (lat: number, lng: number) =>
    requestJson<{ label: string }>(
      `/api/v1/directions/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    ),

  calculateCampRoute: (payload: { originLat: number; originLng: number; campId: string }) =>
    requestJson<{
      camp: { id: string; state: string; shortName: string; address: string; lat: number; lng: number };
      distanceKm: number;
      durationMinutes: number;
      polyline: Array<[number, number]>;
      steps: string[];
      provider: 'osrm' | 'estimated_fallback';
      fareEstimates: Array<{
        id: 'public_bus' | 'private_car' | 'ride_hailing' | 'local_transfer';
        label: string;
        minNgn: number;
        maxNgn: number;
        note: string;
      }>;
      fareDisclaimer: string;
    }>('/api/v1/directions/route', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  parsePostingLetter: (payload: {
    dataBase64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  }) =>
    requestJson<{
      extracted: {
        state: string;
        campId: string | null;
        ppaName: string;
        ppaAddress: string;
        lga: string;
        lgaSecretariatHint: string;
        confidence: 'high' | 'medium' | 'low';
        notes: string;
      };
    }>('/api/v1/directions/parse-posting-letter', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  calculatePpaRoute: (payload: {
    campId: string;
    ppaName?: string;
    ppaAddress?: string;
    lga?: string;
    lgaSecretariatHint?: string;
  }) =>
    requestJson<{
      camp: { id: string; state: string; shortName: string; address: string; lat: number; lng: number };
      destination: {
        resolutionType: 'ppa' | 'lga_secretariat' | 'state_fallback';
        title: string;
        address: string;
        lat: number;
        lng: number;
        queryUsed: string;
        fallbackReason: string | null;
      };
      distanceKm: number;
      durationMinutes: number;
      polyline: Array<[number, number]>;
      steps: string[];
      provider: 'osrm' | 'estimated_fallback';
      fareEstimates: Array<{
        id: 'public_bus' | 'private_car' | 'ride_hailing' | 'local_transfer';
        label: string;
        minNgn: number;
        maxNgn: number;
        note: string;
      }>;
      fareDisclaimer: string;
    }>('/api/v1/directions/ppa-route', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

