import type { DocumentChunk, DocumentStatus, DocumentTopic, RetrievedChunk } from '../src/types/index.js';
import { getAllChunks } from './store.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about',
  'what', 'how', 'when', 'where', 'who', 'why', 'which', 'can', 'could',
  'should', 'would', 'will', 'do', 'does', 'did', 'my', 'your', 'our',
  'i', 'me', 'we', 'you', 'it', 'this', 'that', 'these', 'those', 'and',
  'or', 'if', 'as', 'into', 'has', 'have', 'had', 'please', 'tell', 'give',
]);

// Domain-specific NYSC synonym expansion for Nigerian English queries
const NYSC_SYNONYMS: Record<string, string[]> = {
  redeployment: ['relocation', 'redeploy', 'transfer'],
  relocation: ['redeployment', 'redeploy', 'transfer'],
  redeploy: ['relocation', 'redeployment'],
  allawee: ['allowance', 'stipend', 'payment'],
  allowance: ['allawee', 'stipend', 'payment'],
  pop: ['passing', 'certificate', 'cns'],
  cns: ['certificate', 'discharge', 'passing'],
  discharge: ['certificate', 'cns', 'passing'],
  lgi: ['inspector', 'clearance', 'local'],
  zio: ['zonal', 'inspector', 'escalation'],
  ppa: ['assignment', 'employer', 'primary', 'rejection'],
  cds: ['community', 'development', 'weekly', 'project'],
  pcm: ['prospective', 'registration', 'mobilisation'],
  mobilization: ['mobilisation', 'senate', 'registration'],
  biometric: ['thumbprint', 'clearance', 'verification'],
  thumbprint: ['biometric', 'clearance', 'verification'],
  camp: ['orientation', 'platoon', 'saed'],
  saed: ['skill', 'entrepreneurship', 'orientation'],
  exemption: ['exclusion', 'certificate', 'statutory'],
  leave: ['permission', 'travel', 'absence'],
  history: ['established', '1973', 'decree', 'gowon', 'purpose', 'mission', 'unity'],
  founded: ['established', '1973', 'decree', 'gowon', 'history'],
  established: ['history', '1973', 'decree', 'purpose', 'mission'],
  purpose: ['mission', 'objectives', 'unity', 'history', 'established'],
  mission: ['purpose', 'objectives', 'unity', 'established'],
  objectives: ['purpose', 'mission', 'unity', 'cardinal'],
  meaning: ['national', 'youth', 'service', 'corps', 'overview'],
  overview: ['national', 'youth', 'service', 'corps', 'cardinal'],
  eligible: ['eligibility', 'under', '30', 'graduates', 'exemption'],
  eligibility: ['eligible', 'under', '30', 'graduates', 'exemption', 'mandatory'],
  age: ['30', 'eligibility', 'exemption', 'graduation'],
  duration: ['months', 'year', 'stages', 'weeks'],
  acronym: ['acronyms', 'terms', 'pcm', 'ppa', 'cds', 'lgi', 'saed', 'pop', 'cns'],
  acronyms: ['terms', 'pcm', 'ppa', 'cds', 'lgi', 'saed', 'pop', 'cns'],
  stand: ['national', 'youth', 'service', 'corps', 'meaning'],
  stands: ['national', 'youth', 'service', 'corps', 'meaning'],
  corps: ['nysc', 'national', 'youth', 'service'],
  nysc: ['national', 'youth', 'service', 'corps', 'overview'],
};

export function tokenize(text: string): string[] {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

  return base;
}

function expandQueryTokens(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const token of tokens) {
    const syns = NYSC_SYNONYMS[token];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

export interface RetrievalOptions {
  topK?: number;
  topic?: DocumentTopic;
  includeSuperseded?: boolean;
  includeUnverified?: boolean;
  mode?: 'hybrid' | 'keyword';
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  conflictDetected: boolean;
  freshnessNote: string | null;
}

export function retrieveKnowledge(query: string, options: RetrievalOptions = {}): RetrievalResult {
  const topK = options.topK ?? 4;
  const mode = options.mode ?? 'hybrid';
  const includeSuperseded = options.includeSuperseded ?? false;
  const includeUnverified = options.includeUnverified ?? false;

  const allChunks = getAllChunks().filter((chunk) => {
    if (options.topic && chunk.topic !== options.topic) return false;
    if (!includeSuperseded && chunk.status === 'withdrawn') return false;
    return true;
  });

  if (allChunks.length === 0) {
    return { chunks: [], conflictDetected: false, freshnessNote: null };
  }

  const rawQueryTokens = tokenize(query);
  const queryTokens = expandQueryTokens(rawQueryTokens);
  if (queryTokens.length === 0) {
    return { chunks: [], conflictDetected: false, freshnessNote: null };
  }

  // Build corpus statistics
  const docTokensList = allChunks.map((c) => tokenize(`${c.documentTitle} ${c.sectionHeading} ${c.text}`));
  const docFreq = new Map<string, number>();
  let totalLen = 0;

  for (const dTokens of docTokensList) {
    totalLen += dTokens.length;
    const seen = new Set(dTokens);
    for (const t of seen) {
      docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }
  }

  const avgDl = totalLen / Math.max(1, allChunks.length);
  const N = allChunks.length;
  const k1 = 1.4;
  const b = 0.72;

  const idf = (term: string): number => {
    const df = docFreq.get(term) ?? 0;
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  };

  // Query TF-IDF vector norm
  const queryTf = new Map<string, number>();
  for (const t of queryTokens) {
    queryTf.set(t, (queryTf.get(t) ?? 0) + (rawQueryTokens.includes(t) ? 1.0 : 0.65));
  }
  let qNormSq = 0;
  for (const [term, tf] of queryTf.entries()) {
    const w = tf * idf(term);
    qNormSq += w * w;
  }
  const qNorm = Math.sqrt(qNormSq) || 1;

  const isBroadOverviewQuery =
    /\b(what\s+is\s+nysc|what\s+does\s+nysc\s+stand\s+for|tell\s+me\s+about\s+nysc|all\s+about\s+nysc|nysc\s+overview|meaning\s+of\s+nysc|history\s+of\s+nysc|purpose\s+of\s+nysc|why\s+was\s+nysc|who\s+founded\s+nysc|objectives?\s+of\s+nysc|how\s+does\s+nysc\s+work|explain\s+nysc|describe\s+nysc|introduction\s+to\s+nysc|nysc\s+eligibility|nysc\s+age\s+limit|nysc\s+acronyms|national\s+youth\s+service\s+corps)\b/i.test(
      query
    ) || (rawQueryTokens.length === 1 && rawQueryTokens[0] === 'nysc');

  const scored: RetrievedChunk[] = [];
  let sawSupersededMatch = false;
  let sawUnverifiedMatch = false;

  for (let i = 0; i < allChunks.length; i++) {
    const chunk = allChunks[i];
    const dTokens = docTokensList[i];
    const dl = dTokens.length || 1;

    const termCounts = new Map<string, number>();
    for (const t of dTokens) {
      termCounts.set(t, (termCounts.get(t) ?? 0) + 1);
    }

    // BM25 score
    let bm25 = 0;
    // Cosine vector score (TF-IDF weighted)
    let dot = 0;
    let dNormSq = 0;
    for (const [term, count] of termCounts.entries()) {
      const w = (1 + Math.log(count)) * idf(term);
      dNormSq += w * w;
    }
    const dNorm = Math.sqrt(dNormSq) || 1;

    for (const [term, qWeight] of queryTf.entries()) {
      const tf = termCounts.get(term) ?? 0;
      if (tf === 0) continue;
      const termIdf = idf(term);
      bm25 += termIdf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgDl))));
      dot += qWeight * termIdf * ((1 + Math.log(tf)) * termIdf);
    }

    const vectorScore = dot / (qNorm * dNorm);
    const normalizedBm25 = Math.min(1, bm25 / 9.5);
    const titleBoost = rawQueryTokens.some((t) => chunk.documentTitle.toLowerCase().includes(t) || chunk.sectionHeading.toLowerCase().includes(t))
      ? 0.08
      : 0;

    const overviewBoost = isBroadOverviewQuery && chunk.documentId === 'nysc-overview-01' ? 0.36 : 0;

    let combined = mode === 'keyword'
      ? normalizedBm25 + titleBoost * 0.6 + overviewBoost
      : normalizedBm25 * 0.52 + vectorScore * 0.48 + titleBoost + overviewBoost;

    let statusNote: string | undefined;
    if (chunk.status === 'superseded') {
      if (combined > 0.24) sawSupersededMatch = true;
      if (!includeSuperseded) {
        combined *= 0.42;
        statusNote = 'Superseded historical source — prefer current active guidance.';
      } else {
        statusNote = 'Superseded historical source.';
      }
    } else if (chunk.status === 'unverified') {
      if (combined > 0.24) sawUnverifiedMatch = true;
      if (!includeUnverified) {
        combined *= 0.58;
        statusNote = 'Unverified draft — cannot be used as definitive policy.';
      } else {
        statusNote = 'Unverified draft pending admin verification.';
      }
    } else if (chunk.status === 'withdrawn') {
      combined *= 0.2;
      statusNote = 'Withdrawn source.';
    }

    if (combined >= 0.14) {
      scored.push({
        chunk,
        score: Number(Math.min(0.99, combined).toFixed(3)),
        bm25Score: Number(normalizedBm25.toFixed(3)),
        vectorScore: Number(vectorScore.toFixed(3)),
        freshnessNote: statusNote,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  // Deduplicate exact same chunk & limit per-document flooding softly
  const finalChunks: RetrievedChunk[] = [];
  const docCount = new Map<string, number>();

  for (const item of scored) {
    const count = docCount.get(item.chunk.documentId) ?? 0;
    const maxPerDoc = isBroadOverviewQuery && item.chunk.documentId === 'nysc-overview-01' ? 4 : 2;
    if (count >= maxPerDoc && finalChunks.length < topK) continue;
    finalChunks.push(item);
    docCount.set(item.chunk.documentId, count + 1);
    if (finalChunks.length >= topK) break;
  }

  const conflictDetected = sawSupersededMatch || sawUnverifiedMatch;
  let freshnessNote: string | null = null;
  if (sawSupersededMatch) {
    freshnessNote = 'An older superseded notice also matched this topic. Current active guidance has been prioritised.';
  } else if (sawUnverifiedMatch) {
    freshnessNote = 'Part of this topic relies on an unverified draft summary (e.g., exact payment rates). Confirm current circulars on nysc.gov.ng.';
  }

  return {
    chunks: finalChunks,
    conflictDetected,
    freshnessNote,
  };
}

export function getChunksByStatus(status: DocumentStatus): DocumentChunk[] {
  return getAllChunks().filter((c) => c.status === status);
}
