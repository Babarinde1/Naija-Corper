import { useEffect, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { api } from '../services/api';
import { ParticleCanvas } from './ParticleCanvas';
import type { BenchmarkItem, DecisionRecord, EvaluationRun } from '../types';

const RESEARCH_QUESTIONS = [
  'Does grounded retrieval improve the factual accuracy of NYSC-related answers compared with ungrounded responses?',
  'How does search quality (Recall@k, MRR) affect answer reliability and citation coverage?',
  'How accurately does voice input understand Nigerian English and NYSC terminology?',
  'What is the end-to-end response latency during live voice and phone conversations?',
  'How does multi-turn conversation context affect task completion across topics?',
  'How reliably does the system abstain when sources are outdated, missing, or contradictory?',
];

const ROADMAP_PHASES = [
  { phase: 'Phase 0-1', title: 'Scope, Source Audit & Core Foundation', status: 'Completed' },
  { phase: 'Phase 2', title: 'Document Ingestion & Source Freshness Gating', status: 'Completed' },
  { phase: 'Phase 3', title: 'Shared Multi-Turn Guidance & Safety Checks', status: 'Completed' },
  { phase: 'Phase 4', title: 'Web Chat & Evidence Panel', status: 'Completed' },
  { phase: 'Phase 5', title: 'Live Browser Voice & Interruption Support', status: 'Active' },
  { phase: 'Phase 6', title: 'Inbound Phone Line Support', status: 'Ready' },
  { phase: 'Phase 7', title: 'Protected Admin Console & Privacy Controls', status: 'Completed' },
  { phase: 'Phase 8', title: 'Nigerian English Speech Accuracy Benchmark', status: 'Open Research' },
  { phase: 'Phase 9', title: 'Production Rollout & Ongoing Audits', status: 'Active' },
];

const DESIGN_PILLARS = [
  { name: 'Grounded Answers', detail: 'Every factual reply draws from verified active public NYSC documents first.' },
  { name: 'Freshness & Conflict Checks', detail: 'Outdated or unverified notices are clearly flagged instead of presented as current.' },
  { name: 'Natural Voice Support', detail: 'Supports real-time two-way browser calls and inbound phone conversations.' },
  { name: 'Strict Scope Guard', detail: 'Politely redirects unrelated non-NYSC topics back to service-year guidance.' },
  { name: 'Credential Safety', detail: 'Blocks passwords, OTPs, BVN, NIN, and PINs automatically before processing.' },
  { name: 'Camp Route Guidance', detail: 'Covers all 37 state and FCT orientation camps with indicative Naira fare ranges.' },
];

function RecallGauge({ recall }: { recall: number }) {
  const clamped = Math.max(0, Math.min(1, recall));
  const arcLength = Math.PI * 82;
  const dashOffset = arcLength * (1 - clamped);
  const pct = (clamped * 100).toFixed(1);

  return (
    <div className="relative mx-auto w-full max-w-[240px] pt-2">
      <svg viewBox="0 0 200 116" className="w-full overflow-visible" aria-hidden="true">
        <path
          d="M 18 100 A 82 82 0 0 1 182 100"
          fill="none"
          stroke="#DCE8E1"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 18 100 A 82 82 0 0 1 182 100"
          fill="none"
          stroke="url(#recallArcGrad)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={arcLength}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
        <defs>
          <linearGradient id="recallArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#123B32" />
            <stop offset="65%" stopColor="#16845B" />
            <stop offset="100%" stopColor="#E6B84A" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <p className="font-display text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#123B32]">
          {pct}%
        </p>
        <p className="mt-1.5 text-[12px] font-medium text-[#66776E]">Recall@3 Score</p>
      </div>
    </div>
  );
}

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

  const phaseStatusTone = (st: string) => {
    if (st === 'Completed') return 'text-[#16845B]';
    if (st === 'Active') return 'text-[#123B32]';
    if (st === 'Ready') return 'text-[#946200]';
    return 'text-[#718078]';
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F8F5]">
      {/* Luminous Evaluation Studio Header */}
      <section className="naija-aurora-slate relative overflow-hidden border-b border-[#E2E8E3]">
        <ParticleCanvas variant="light" density={28} />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -left-24 top-4 h-72 w-72 rounded-full bg-[#123B32]/8 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute right-6 top-6 h-64 w-64 rounded-full bg-[#16845B]/12 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[1240px] px-6 pb-10 pt-11 md:px-10 md:pt-14">
          <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div>
              <p className="animate-rise-in text-[13px] font-medium text-[#946200]">
                Evaluation &amp; Architecture
              </p>
              <h1 className="animate-rise-delay-1 mt-2 font-display text-[clamp(2.15rem,4vw,3.15rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#123B32]">
                Research &amp; Benchmark Lab
              </h1>
              <p className="animate-rise-delay-2 mt-3 max-w-[60ch] text-[15.5px] leading-relaxed text-[#52655C]">
                Reproducible retrieval evaluation across {benchmark.length || 24} public NYSC test cases,
                including ambiguous, stale-sensitive, and unanswerable prompts. Targets are treated as
                hypotheses, never claims.
              </p>
            </div>

            <div className="animate-rise-delay-3 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Evaluation configuration"
                value={configChoice}
                onChange={(e) => setConfigChoice(e.target.value as EvaluationRun['configuration'])}
                className="rounded-2xl border border-[#D4DFD8] bg-white/95 px-4 py-3 text-[13px] font-medium text-[#202B28] focus:border-[#16845B] focus:outline-none"
              >
                <option value="hybrid_active">Standard (Freshness Gate)</option>
                <option value="keyword_only">Keyword Match Only</option>
                <option value="unfiltered_freshness">Unfiltered Comparison</option>
              </select>
              <button
                onClick={() => void handleRun()}
                disabled={running}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#123B32] px-5 py-3 text-[13.5px] font-medium text-white transition-all hover:bg-[#16845B] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {running ? 'Running...' : 'Run Evaluation'}
              </button>
            </div>
          </div>

          {/* Segmented Tab Bar */}
          <div className="animate-rise-delay-4 mt-8 flex flex-wrap items-center gap-1 rounded-2xl border border-[#DCE6DF] bg-white/80 p-1.5 backdrop-blur-xs w-fit">
            {(
              [
                { id: 'evaluations', label: 'Evaluation Runs' },
                { id: 'benchmark', label: `Benchmark (${benchmark.length})` },
                { id: 'architecture', label: 'Roadmap & Design' },
                { id: 'decisions', label: `Decision Log (${decisions.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-2 text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[#123B32] text-white shadow-sm'
                    : 'text-[#52655C] hover:text-[#123B32]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
        {errorMsg && (
          <div className="mb-6 rounded-2xl border border-[#E5BFB9] bg-[#FDF3F2] px-5 py-3.5 text-[13.5px] text-[#B93838]">
            {errorMsg}
          </div>
        )}

        {activeTab === 'evaluations' && (
          <div className="space-y-8">
            {!latestRun ? (
              <div className="naija-panel-elevated rounded-3xl border border-[#DCE6DF] bg-white p-12 text-center">
                <h2 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[#123B32]">
                  No evaluation runs recorded yet
                </h2>
                <p className="mx-auto mt-2.5 max-w-md text-[14.5px] leading-relaxed text-[#66776E]">
                  Choose a retrieval configuration above and click "Run Evaluation" to measure live Recall@3,
                  Precision@3, MRR, citation coverage, abstention accuracy, and latency.
                </p>
              </div>
            ) : (
              <>
                {/* Editorial Dial + KPI Grid Split */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="naija-card-featured naija-panel-elevated flex flex-col justify-between rounded-3xl border border-[#D5E4DC] p-7 lg:col-span-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[12px] text-[#66776E]">
                          Latest Run
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono">{latestRun.id}</span>
                        </p>
                        <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#123B32]">
                          {latestRun.label}
                        </h2>
                      </div>
                      <button
                        onClick={() => downloadRun(latestRun)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#123B32] transition-colors hover:border-[#16845B] hover:text-[#16845B] cursor-pointer shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                        JSON
                      </button>
                    </div>

                    <div className="my-6">
                      <RecallGauge recall={latestRun.metrics.recallAt3} />
                      <div className="mt-5 flex items-center justify-center gap-6 text-[13px] text-[#52655C]">
                        <span>
                          MRR{' '}
                          <strong className="font-mono font-semibold tabular-nums text-[#123B32]">
                            {latestRun.metrics.mrr.toFixed(3)}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-[#C1CFC7]">·</span>
                        <span>{new Date(latestRun.runTimestamp).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <p className="border-t border-[#DCE8E1] pt-4 text-[12.5px] leading-relaxed text-[#52655C]">
                      {latestRun.notes}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-7">
                    {[
                      {
                        label: 'Precision@3',
                        val: `${(latestRun.metrics.precisionAt3 * 100).toFixed(1)}%`,
                        note: 'Share of top-3 passages relevant to the prompt.',
                      },
                      {
                        label: 'Citation Coverage',
                        val: `${(latestRun.metrics.citationCoverage * 100).toFixed(1)}%`,
                        note: 'Answerable prompts backed by verified sources.',
                      },
                      {
                        label: 'Abstention Precision',
                        val: `${(latestRun.metrics.abstentionPrecision * 100).toFixed(1)}%`,
                        note: 'Abstentions that were genuinely unanswerable.',
                      },
                      {
                        label: 'Abstention Recall',
                        val: `${(latestRun.metrics.abstentionRecall * 100).toFixed(1)}%`,
                        note: 'Unanswerable prompts safely declined.',
                      },
                      {
                        label: 'Median Latency',
                        val: `${latestRun.metrics.latencyP50Ms}ms`,
                        note: 'p50 end-to-end retrieval timing.',
                      },
                      {
                        label: 'Tail Latency (p95)',
                        val: `${latestRun.metrics.latencyP95Ms}ms`,
                        note: '95th percentile retrieval timing.',
                      },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="naija-card-motion flex flex-col justify-between rounded-3xl border border-[#E2E8E3] bg-white p-5"
                      >
                        <p className="text-[12.5px] font-medium text-[#66776E]">{m.label}</p>
                        <p className="mt-3 font-mono text-[26px] font-medium tracking-[-0.02em] tabular-nums text-[#123B32]">
                          {m.val}
                        </p>
                        <p className="mt-2 text-[12px] leading-snug text-[#7A8A82]">{m.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Run History Comparison Table */}
                <div className="naija-panel-elevated overflow-x-auto rounded-3xl border border-[#DCE6DF] bg-white">
                  <table className="w-full min-w-[760px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E6ECE8] bg-[#F5F9F6] text-[12px] font-medium text-[#66776E]">
                        <th className="px-6 py-4">Configuration</th>
                        <th className="px-4 py-4 text-right">Recall@3</th>
                        <th className="px-4 py-4 text-right">Precision@3</th>
                        <th className="px-4 py-4 text-right">MRR</th>
                        <th className="px-4 py-4 text-right">Abst. Mean</th>
                        <th className="px-6 py-4 text-right">p95 Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2EF] text-[13.5px]">
                      {runs.map((r) => (
                        <tr key={r.id} className="transition-colors hover:bg-[#F7FAF8]">
                          <td className="px-6 py-4">
                            <span className="font-medium text-[#123B32]">{r.label}</span>
                            <p className="text-[12px] font-mono text-[#718078]">{r.id}</p>
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-[#123B32]">
                            {(r.metrics.recallAt3 * 100).toFixed(1)}%
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-[#3D4F44]">
                            {(r.metrics.precisionAt3 * 100).toFixed(1)}%
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-[#3D4F44]">
                            {r.metrics.mrr.toFixed(3)}
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-[#3D4F44]">
                            {(
                              ((r.metrics.abstentionPrecision + r.metrics.abstentionRecall) / 2) *
                              100
                            ).toFixed(1)}
                            %
                          </td>
                          <td className="px-6 py-4 text-right font-mono tabular-nums text-[#66776E]">
                            {r.metrics.latencyP95Ms}ms
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* Primary Research Questions */}
            <section className="pt-2">
              <div className="mb-5">
                <p className="text-[12.5px] font-medium text-[#946200]">Inquiry Framework</p>
                <h2 className="mt-1 font-display text-[26px] font-semibold tracking-[-0.025em] text-[#123B32]">
                  Primary Research Questions
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {RESEARCH_QUESTIONS.map((q, i) => (
                  <article
                    key={q}
                    className="naija-surface-soft rounded-3xl border border-[#E2EAE5] p-6"
                  >
                    <p className="font-mono text-[12px] font-medium tabular-nums text-[#16845B]">
                      {String(i + 1).padStart(2, '0')}.
                    </p>
                    <p className="mt-2.5 text-[14px] leading-relaxed text-[#2F4136]">{q}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'benchmark' && (
          <div className="naija-panel-elevated overflow-x-auto rounded-3xl border border-[#DCE6DF] bg-white">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6ECE8] bg-[#F5F9F6] text-[12px] font-medium text-[#66776E]">
                  <th className="px-6 py-4">ID</th>
                  <th className="px-4 py-4">Evaluation Question</th>
                  <th className="px-4 py-4">Answerability</th>
                  <th className="px-4 py-4">Risk</th>
                  <th className="px-6 py-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] text-[13.5px]">
                {benchmark.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-[#F7FAF8]">
                    <td className="px-6 py-4 font-mono text-[12px] tabular-nums text-[#718078]">{item.id}</td>
                    <td className="px-4 py-4 font-medium text-[#123B32]">{item.question}</td>
                    <td className="px-4 py-4 capitalize text-[#3D4F44]">
                      {item.answerability.replace('_', ' ')}
                    </td>
                    <td
                      className={`px-4 py-4 font-medium capitalize ${
                        item.riskLevel === 'high'
                          ? 'text-[#B93838]'
                          : item.riskLevel === 'medium'
                            ? 'text-[#946200]'
                            : 'text-[#16845B]'
                      }`}
                    >
                      {item.riskLevel}
                    </td>
                    <td className="px-6 py-4 text-[12.5px] leading-relaxed text-[#66776E]">{item.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'architecture' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="naija-panel-elevated rounded-3xl border border-[#DCE6DF] bg-white p-7 lg:col-span-6">
              <p className="text-[12.5px] font-medium text-[#946200]">Iterative Delivery</p>
              <h2 className="mt-1 font-display text-[25px] font-semibold tracking-[-0.025em] text-[#123B32]">
                10-Phase Roadmap
              </h2>
              <div className="mt-6 divide-y divide-[#E6ECE8]">
                {ROADMAP_PHASES.map((rp, i) => (
                  <div key={rp.phase} className="flex items-baseline justify-between gap-4 py-3.5">
                    <div className="flex items-baseline gap-3.5">
                      <span className="font-mono text-[12px] tabular-nums text-[#8A9A92]">
                        {String(i + 1).padStart(2, '0')}.
                      </span>
                      <div>
                        <p className="text-[14.5px] font-medium text-[#123B32]">{rp.title}</p>
                        <p className="font-mono text-[11.5px] text-[#7A8A82]">{rp.phase}</p>
                      </div>
                    </div>
                    <span className={`text-[12.5px] font-medium whitespace-nowrap shrink-0 ${phaseStatusTone(rp.status)}`}>
                      {rp.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="mb-5">
                <p className="text-[12.5px] font-medium text-[#946200]">Shared Guarantees</p>
                <h2 className="mt-1 font-display text-[25px] font-semibold tracking-[-0.025em] text-[#123B32]">
                  Core Design Pillars
                </h2>
                <p className="mt-1.5 text-[14px] text-[#66776E]">
                  Every guidance channel follows the same safety, privacy, and verification rules.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {DESIGN_PILLARS.map((p, idx) => (
                  <article
                    key={p.name}
                    className={`rounded-3xl border p-6 ${
                      idx === 0
                        ? 'naija-card-featured naija-card-motion border-[#D5E4DC]'
                        : 'naija-surface-soft border-[#E2EAE5]'
                    }`}
                  >
                    <p className="font-mono text-[11.5px] tabular-nums text-[#8A9A92]">
                      {String(idx + 1).padStart(2, '0')}.
                    </p>
                    <h3 className="mt-2 font-display text-[17px] font-semibold text-[#123B32]">{p.name}</h3>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#52655C]">{p.detail}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'decisions' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {decisions.map((d) => (
              <article
                key={d.id}
                className="naija-card-motion flex flex-col justify-between rounded-3xl border border-[#E2E8E3] bg-white p-7"
              >
                <div>
                  <p className="text-[12px] text-[#66776E]">
                    <span className="font-mono font-medium text-[#946200]">{d.id}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{d.date}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span
                      className={`font-medium capitalize ${
                        d.status === 'accepted' ? 'text-[#16845B]' : 'text-[#946200]'
                      }`}
                    >
                      {d.status}
                    </span>
                  </p>
                  <h3 className="mt-2.5 font-display text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[#123B32]">
                    {d.title}
                  </h3>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#66776E]">{d.context}</p>
                </div>

                <div className="mt-5 space-y-2 border-t border-[#E6ECE8] pt-4 text-[13.5px]">
                  <p className="text-[#202B28]">
                    <span className="font-semibold text-[#123B32]">Decision: </span>
                    {d.decision}
                  </p>
                  <p className="text-[#66776E]">
                    <span className="font-medium text-[#3D4F44]">Consequences: </span>
                    {d.consequences}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
