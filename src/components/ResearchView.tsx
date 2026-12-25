import { useEffect, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { api } from '../services/api';
import type { BenchmarkItem, DecisionRecord, EvaluationRun } from '../types';

const RESEARCH_QUESTIONS = [
  '1. Does RAG improve the factual accuracy of NYSC-related answers compared with a standalone LLM?',
  '2. How does retrieval quality (Recall@k, MRR) affect grounded answer quality and citation coverage?',
  '3. How accurately does the selected STT provider transcribe Nigerian English and NYSC terminology?',
  '4. What is the end-to-end latency of the chained voice architecture (STT → Agent → TTS)?',
  '5. How does conversation-scoped multi-turn context affect task completion?',
  '6. How reliably does the system abstain when sources are outdated, missing, or contradictory?',
];

const ROADMAP_PHASES = [
  { phase: 'Phase 0–1', title: 'Scope, Source Audit & Backend Foundation', status: 'Completed' },
  { phase: 'Phase 2', title: 'Knowledge Ingestion, Chunking & Hybrid RAG', status: 'Completed' },
  { phase: 'Phase 3', title: 'Shared Multi-Turn Agent & Allowlisted Tools', status: 'Completed' },
  { phase: 'Phase 4', title: 'Editorial Web Chat & Evidence UI', status: 'Completed' },
  { phase: 'Phase 5', title: 'Browser Voice (WebSocket, STT, TTS & Interrupt)', status: 'Active' },
  { phase: 'Phase 6', title: 'Inbound Telephony (Twilio Webhook + Simulator)', status: 'Adapter Ready' },
  { phase: 'Phase 7', title: 'Protected Admin Console & Security Controls', status: 'Completed' },
  { phase: 'Phase 8', title: 'Nigerian English Audio WER & Full Benchmark', status: 'Open Research' },
  { phase: 'Phase 9', title: 'Production Deployment & Live Number Audit', status: 'Pending Approval' },
];

const PROVIDER_INTERFACES = [
  { name: 'TelephonyProvider', current: 'Mock / Voicebip (NGN BYOM) / Twilio', localAlt: 'TELEPHONY_PROVIDER env switch' },
  { name: 'SpeechToTextProvider', current: 'gemini-3.5-transcribe (cloud)', localAlt: 'faster-whisper candidate' },
  { name: 'TextToSpeechProvider', current: 'gemini-3.8-flash-lite-tts (WAV)', localAlt: 'Piper TTS candidate' },
  { name: 'LanguageModelProvider', current: 'gemini-helium (Interactions API)', localAlt: 'Local RAG synthesizer' },
  { name: 'VectorStore', current: 'In-process Hybrid BM25 + TF-IDF', localAlt: 'FAISS / Chroma / pgvector' },
  { name: 'EmbeddingProvider', current: 'Term-frequency semantic vectors', localAlt: 'gemini-embedding-2' },
];

export function ResearchView() {
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [benchmark, setBenchmark] = useState<BenchmarkItem[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [configChoice, setConfigChoice] = useState<EvaluationRun['configuration']>('hybrid_active');
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<'evaluations' | 'benchmark' | 'architecture' | 'decisions'>('evaluations');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getEvaluations(), api.getBenchmark(), api.getDecisions()])
      .then(([ev, bm, dec]) => {
        setRuns(ev.runs);
        setBenchmark(bm.items);
        setDecisions(dec.decisions);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to load research data.'));
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await api.runEvaluation(configChoice);
      setRuns((prev) => [res.run, ...prev].slice(0, 20));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation run failed.');
    } finally {
      setRunning(false);
    }
  };

  const downloadRun = (run: EvaluationRun) => {
    const blob = new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `naija-corper-${run.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestRun = runs[0] ?? null;

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E2E8E3] pb-7 md:flex-row md:items-end">
        <div>
          <p className="text-[13px] font-medium text-[#946200]">Evaluation &amp; Architecture</p>
          <h1 className="mt-1.5 font-display text-[clamp(2rem,3.4vw,2.75rem)] font-medium tracking-[-0.02em] text-[#123B32]">
            Research &amp; Benchmark Lab
          </h1>
          <p className="mt-2 max-w-[64ch] text-[15px] leading-relaxed text-[#718078]">
            Reproducible retrieval evaluation across 24 public NYSC test cases—including ambiguous,
            stale-sensitive, and unanswerable prompts. Targets are treated as hypotheses, never claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Evaluation configuration"
            value={configChoice}
            onChange={(e) => setConfigChoice(e.target.value as EvaluationRun['configuration'])}
            className="rounded-lg border border-[#C8D1C4] bg-white px-3.5 py-2.5 text-[13px] font-medium text-[#202B28]"
          >
            <option value="hybrid_active">Hybrid + Freshness Gate</option>
            <option value="keyword_only">Keyword BM25 Only</option>
            <option value="unfiltered_freshness">Unfiltered Ablation</option>
          </select>
          <button
            onClick={() => void handleRun()}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg bg-[#16845B] px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#123B32] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {running ? 'Running…' : 'Run Evaluation'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-6 rounded-lg border border-[#E5BFB9] bg-[#FDF3F2] px-4 py-3 text-[13.5px] text-[#B93838]">
          {errorMsg}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="mt-7 flex flex-wrap items-center gap-1 rounded-lg bg-[#EAF3EE] p-1 w-fit">
        {(
          [
            { id: 'evaluations', label: 'Evaluation Runs' },
            { id: 'benchmark', label: `Benchmark (${benchmark.length})` },
            { id: 'architecture', label: 'Roadmap & Adapters' },
            { id: 'decisions', label: `Decision Log (${decisions.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === tab.id ? 'bg-white text-[#123B32]' : 'text-[#718078] hover:text-[#202B28]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'evaluations' && (
        <div className="mt-8 space-y-8">
          {!latestRun ? (
            <div className="rounded-xl border border-[#E2E8E3] bg-white p-10 text-center">
              <h2 className="font-display text-[22px] font-medium text-[#123B32]">No evaluation runs recorded yet</h2>
              <p className="mx-auto mt-2 max-w-md text-[14px] text-[#718078]">
                Choose a retrieval configuration above and click “Run Evaluation” to measure live Recall@3,
                Precision@3, MRR, citation coverage, abstention accuracy, and latency.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-[#E2E8E3] bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8E3] pb-4">
                  <div>
                    <p className="text-[12.5px] text-[#718078]">
                      Latest Run · <span className="font-mono">{latestRun.id}</span> ·{' '}
                      {new Date(latestRun.runTimestamp).toLocaleString()}
                    </p>
                    <h2 className="mt-1 font-display text-[22px] font-medium text-[#123B32]">{latestRun.label}</h2>
                  </div>
                  <button
                    onClick={() => downloadRun(latestRun)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8D1C4] px-3.5 py-2 text-[12.5px] font-medium text-[#202B28] hover:border-[#16845B] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON
                  </button>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-8">
                  {[
                    { label: 'Recall@3', val: `${(latestRun.metrics.recallAt3 * 100).toFixed(1)}%` },
                    { label: 'Precision@3', val: `${(latestRun.metrics.precisionAt3 * 100).toFixed(1)}%` },
                    { label: 'MRR', val: latestRun.metrics.mrr.toFixed(3) },
                    { label: 'Citations', val: `${(latestRun.metrics.citationCoverage * 100).toFixed(1)}%` },
                    { label: 'Abst. Prec', val: `${(latestRun.metrics.abstentionPrecision * 100).toFixed(1)}%` },
                    { label: 'Abst. Rec', val: `${(latestRun.metrics.abstentionRecall * 100).toFixed(1)}%` },
                    { label: 'p50 Lat.', val: `${latestRun.metrics.latencyP50Ms}ms` },
                    { label: 'p95 Lat.', val: `${latestRun.metrics.latencyP95Ms}ms` },
                  ].map((m) => (
                    <div key={m.label}>
                      <p className="font-mono text-[20px] font-medium tabular-nums text-[#123B32]">{m.val}</p>
                      <p className="mt-0.5 text-[12px] text-[#718078]">{m.label}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-5 text-[12.5px] text-[#718078]">{latestRun.notes}</p>
              </div>

              {/* Run History Comparison Table */}
              <div className="overflow-x-auto rounded-xl border border-[#E2E8E3] bg-white">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2E8E3] bg-[#F8F9F6] text-[12px] font-medium text-[#718078]">
                      <th className="px-5 py-3.5">Configuration</th>
                      <th className="px-4 py-3.5 text-right">Recall@3</th>
                      <th className="px-4 py-3.5 text-right">Precision@3</th>
                      <th className="px-4 py-3.5 text-right">MRR</th>
                      <th className="px-4 py-3.5 text-right">Abst. F1-like</th>
                      <th className="px-4 py-3.5 text-right">p95 Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E3] text-[13.5px]">
                    {runs.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3.5">
                          <span className="font-medium text-[#123B32]">{r.label}</span>
                          <p className="text-[12px] font-mono text-[#718078]">{r.id}</p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {(r.metrics.recallAt3 * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {(r.metrics.precisionAt3 * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">{r.metrics.mrr.toFixed(3)}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {(
                            ((r.metrics.abstentionPrecision + r.metrics.abstentionRecall) / 2) *
                            100
                          ).toFixed(1)}
                          %
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {r.metrics.latencyP95Ms}ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Core Research Questions */}
          <section className="rounded-xl border border-[#E2E8E3] bg-white p-6">
            <h2 className="font-display text-[21px] font-medium text-[#123B32]">Primary Research Questions</h2>
            <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 text-[14px] leading-relaxed text-[#35463C]">
              {RESEARCH_QUESTIONS.map((q) => (
                <li key={q} className="border-b border-[#EAF3EE] pb-3">
                  {q}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {activeTab === 'benchmark' && (
        <div className="mt-8 overflow-x-auto rounded-xl border border-[#E2E8E3] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8E3] bg-[#F8F9F6] text-[12px] font-medium text-[#718078]">
                <th className="px-5 py-3.5">ID</th>
                <th className="px-4 py-3.5">Evaluation Question</th>
                <th className="px-4 py-3.5">Answerability</th>
                <th className="px-4 py-3.5">Risk</th>
                <th className="px-4 py-3.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8E3] text-[13.5px]">
              {benchmark.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3.5 font-mono text-[12px] text-[#718078]">{item.id}</td>
                  <td className="px-4 py-3.5 font-medium text-[#123B32]">{item.question}</td>
                  <td className="px-4 py-3.5 capitalize text-[#3D4F44]">{item.answerability.replace('_', ' ')}</td>
                  <td className="px-4 py-3.5 capitalize text-[#3D4F44]">{item.riskLevel}</td>
                  <td className="px-4 py-3.5 text-[12.5px] text-[#718078]">{item.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'architecture' && (
        <div className="mt-8 grid grid-cols-1 gap-7 lg:grid-cols-12">
          <div className="rounded-xl border border-[#E2E8E3] bg-white p-6 lg:col-span-6">
            <h2 className="font-display text-[22px] font-medium text-[#123B32]">10-Phase Delivery Roadmap</h2>
            <div className="mt-5 divide-y divide-[#E2E8E3]">
              {ROADMAP_PHASES.map((rp) => (
                <div key={rp.phase} className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <span className="font-mono text-[12px] text-[#946200]">{rp.phase}</span>
                    <p className="text-[14px] font-medium text-[#123B32]">{rp.title}</p>
                  </div>
                  <span className="text-[12.5px] text-[#718078] whitespace-nowrap shrink-0">{rp.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8E3] bg-white p-6 lg:col-span-6">
            <h2 className="font-display text-[22px] font-medium text-[#123B32]">Provider Abstraction Interfaces</h2>
            <p className="mt-1.5 text-[13.5px] text-[#718078]">
              Every external model or telephony service sits behind a swappable contract.
            </p>
            <div className="mt-5 divide-y divide-[#E2E8E3]">
              {PROVIDER_INTERFACES.map((p) => (
                <div key={p.name} className="py-3">
                  <p className="font-mono text-[13px] font-medium text-[#16845B]">{p.name}</p>
                  <p className="mt-0.5 text-[13px] text-[#35463C]">
                    Active: {p.current}
                    <span className="mx-2 text-[#B6C2B8]" aria-hidden="true">·</span>
                    Swap option: {p.localAlt}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'decisions' && (
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {decisions.map((d) => (
            <div key={d.id} className="rounded-xl border border-[#E2E8E3] bg-white p-6">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-[12px] text-[#946200]">
                  {d.id} · {d.date}
                </span>
                <span
                  className={`text-[12px] font-medium capitalize ${
                    d.status === 'accepted' ? 'text-[#16845B]' : 'text-[#946200]'
                  }`}
                >
                  {d.status}
                </span>
              </div>
              <h3 className="mt-2 font-display text-[19px] font-medium text-[#123B32]">{d.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#718078]">{d.context}</p>
              <p className="mt-3 text-[13.5px] text-[#202B28]">
                <span className="font-semibold">Decision: </span>
                {d.decision}
              </p>
              <p className="mt-1.5 text-[13px] text-[#718078]">
                <span className="font-medium">Consequences: </span>
                {d.consequences}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
