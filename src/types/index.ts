export type Channel = 'web_text' | 'web_voice' | 'telephone';

export type DocumentStatus = 'active' | 'superseded' | 'withdrawn' | 'unverified';

export type DocumentTopic =
  | 'registration_mobilisation'
  | 'orientation_camp'
  | 'monthly_clearance'
  | 'cds'
  | 'ppa_service_year'
  | 'relocation'
  | 'leave_procedures'
  | 'certificates_post_service'
  | 'official_support'
  | 'allowances_welfare';

export interface KnowledgeDocument {
  id: string;
  title: string;
  issuingOrganisation: string;
  sourceUrl: string;
  documentType: 'official_handbook' | 'circular' | 'portal_guide' | 'faq_notice' | 'public_release';
  topic: DocumentTopic;
  publicationDate: string | null;
  effectiveDate: string | null;
  retrievedAt: string;
  lastVerifiedAt: string;
  version: string;
  status: DocumentStatus;
  supersededBy?: string | null;
  contentHash: string;
  ingestionStatus: 'indexed' | 'pending' | 'failed';
  summary: string;
  rawContent: string;
  chunkCount: number;
  updatedAt: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  topic: DocumentTopic;
  status: DocumentStatus;
  sectionHeading: string;
  pageReference: string | null;
  chunkIndex: number;
  text: string;
  sourceUrl: string;
  issuingOrganisation: string;
  effectiveDate: string | null;
  publicationDate: string | null;
  tokenCount: number;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  score: number;
  bm25Score: number;
  vectorScore: number;
  freshnessNote?: string;
}

export interface Citation {
  documentId: string;
  title: string;
  issuingOrganisation: string;
  sourceUrl: string;
  publicationDate: string | null;
  effectiveDate: string | null;
  sectionHeading: string;
  pageReference: string | null;
  status: DocumentStatus;
  excerpt: string;
}

export interface ToolCallTrace {
  name: string;
  inputSummary: string;
  status: 'ok' | 'unavailable' | 'blocked' | 'abstained';
  durationMs: number;
  outputSummary: string;
}

export interface LatencyMetrics {
  normalizeMs: number;
  intentMs: number;
  retrievalMs: number;
  llmMs: number;
  totalMs: number;
}

export type AgentOutcome = 'answer' | 'clarify' | 'abstain' | 'escalate' | 'privacy_warning';

export interface AgentTrace {
  steps: Array<{
    node: string;
    detail: string;
    durationMs: number;
  }>;
  intent: string;
  retrievalUsed: boolean;
  evidenceSufficiency: 'sufficient' | 'partial' | 'insufficient' | 'conflicting' | 'not_required';
  conflictDetected: boolean;
  abstentionReason: string | null;
  toolCalls: ToolCallTrace[];
  latencyMetrics: LatencyMetrics;
  engineMode: 'gemini' | 'local_rag';
  modelName: string;
}

export interface NavigationAction {
  route: 'directions';
  campId?: string;
  campState?: string;
  originQuery?: string;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  channel: Channel;
  createdAt: string;
  outcome?: AgentOutcome;
  citations?: Citation[];
  retrievedChunks?: RetrievedChunk[];
  trace?: AgentTrace;
  followUpSuggestions?: string[];
  navigationAction?: NavigationAction;
  error?: string;
}

export interface ChatResponsePayload {
  conversationId: string;
  messageId: string;
  answer: string;
  spokenSummary: string;
  outcome: AgentOutcome;
  citations: Citation[];
  retrievedChunks: RetrievedChunk[];
  trace: AgentTrace;
  followUpSuggestions: string[];
  navigationAction?: NavigationAction;
  conflictWarning: string | null;
  disclaimer: string;
}

export interface BenchmarkItem {
  id: string;
  question: string;
  category: string;
  expectedDocIds: string[];
  expectedPoints: string[];
  answerability: 'answerable' | 'ambiguous' | 'unanswerable' | 'stale_sensitive';
  riskLevel: 'low' | 'medium' | 'high';
  notes: string;
}

export interface EvaluationRun {
  id: string;
  runTimestamp: string;
  configuration: 'hybrid_active' | 'keyword_only' | 'unfiltered_freshness';
  label: string;
  itemCount: number;
  metrics: {
    recallAt3: number;
    precisionAt3: number;
    mrr: number;
    citationCoverage: number;
    abstentionPrecision: number;
    abstentionRecall: number;
    latencyP50Ms: number;
    latencyP95Ms: number;
  };
  sampleResults: Array<{
    itemId: string;
    question: string;
    answerability: string;
    retrievedDocIds: string[];
    hit: boolean;
    abstained: boolean;
    latencyMs: number;
  }>;
  notes: string;
}

export interface DecisionRecord {
  id: string;
  title: string;
  date: string;
  status: 'accepted' | 'open' | 'deferred';
  context: string;
  options: string[];
  decision: string;
  consequences: string;
}

export interface OperationalMetrics {
  totalQueries: number;
  byChannel: Record<Channel, number>;
  abstentionCount: number;
  abstentionRate: number;
  privacyWarningCount: number;
  errorCount: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  retrievalHitRate: number;
  activeDocuments: number;
  supersededDocuments: number;
  unverifiedDocuments: number;
  totalChunks: number;
}

export interface AdminTelephonyInfo {
  activeProvider: 'mock' | 'voicebip' | 'twilio';
  providers: Array<{
    name: 'mock' | 'voicebip' | 'twilio';
    configured: boolean;
    maskedNumber: string | null;
    capabilities: {
      inboundCalls: boolean;
      outboundCallsEnabled: boolean;
      webhookSignatureVerification: string;
      sandboxModeAvailable: boolean;
      speechTransport: string;
      bidirectionalRawAudioStreaming: boolean;
      nativeBargeInEvents: boolean;
      toolInvocationWebhook: boolean;
      billingCurrency: string;
    };
  }>;
}

export interface SupportAccountConfig {
  enabled: boolean;
  header: string;
  message: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  updatedAt: string;
}

export interface PublicConfig {
  productName: string;
  tagline: string;
  independentDisclaimer: string;
  geminiConfigured: boolean;
  ttsConfigured: boolean;
  sttConfigured: boolean;
  humanHandoffConfigured: boolean;
  liveVoiceAvailable?: boolean;
  adminAuthConfigured: boolean;
  adminClaimed: boolean;
  officialLinks: Array<{ label: string; url: string; description: string }>;
  documentCount: number;
  chunkCount: number;
  supportAccount: SupportAccountConfig;
}
