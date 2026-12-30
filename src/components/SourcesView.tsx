import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, ExternalLink, LayoutGrid, List, Search, X } from 'lucide-react';
import { TOPIC_LABELS } from '../constants/assets';
import { api } from '../services/api';
import { ParticleCanvas } from './ParticleCanvas';
import type { DocumentChunk, KnowledgeDocument, RetrievedChunk } from '../types';

export function SourcesView() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [topicFilter, setTopicFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Retrieval Sandbox
  const [searchQuery, setSearchQuery] = useState('');
  const searchMode = 'hybrid' as const;
  const [searchResults, setSearchResults] = useState<RetrievedChunk[] | null>(null);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  // Document Chunk Drawer
  const [activeDoc, setActiveDoc] = useState<KnowledgeDocument | null>(null);
  const [activeChunks, setActiveChunks] = useState<DocumentChunk[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .listDocuments({ topic: topicFilter, status: statusFilter })
      .then((res) => {
        setDocuments(res.documents);
        setErrorMsg(null);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Could not load documents.'))
      .finally(() => setLoading(false));
  }, [topicFilter, statusFilter]);

  const totals = useMemo(() => {
    const passages = documents.reduce((acc, d) => acc + d.chunkCount, 0);
    const activeCount = documents.filter((d) => d.status === 'active').length;
    return { docs: documents.length, passages, activeCount };
  }, [documents]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await api.searchKnowledge({
        query: searchQuery.trim(),
        topK: 6,
        mode: searchMode,
        includeSuperseded: true,
        includeUnverified: true,
      });
      setSearchResults(res.chunks);
      setSearchNote(res.freshnessNote);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Retrieval test failed.');
    } finally {
      setSearching(false);
    }
  };

  const openDocument = async (doc: KnowledgeDocument) => {
    setActiveDoc(doc);
    setLoadingChunks(true);
    try {
      const res = await api.getDocumentChunks(doc.id);
      setActiveChunks(res.chunks);
    } catch {
      setActiveChunks([]);
    } finally {
      setLoadingChunks(false);
    }
  };

  const statusTone = (st: KnowledgeDocument['status']) => {
    if (st === 'active') return 'text-[#16845B]';
    if (st === 'superseded') return 'text-[#946200]';
    if (st === 'withdrawn') return 'text-[#B93838]';
    return 'text-[#718078]';
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F8F5]">
      {/* Search-First Luminous Library Header */}
      <section className="naija-aurora-warm relative overflow-hidden border-b border-[#E2E8E3]">
        <ParticleCanvas variant="light" density={30} />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -right-24 top-8 h-72 w-72 rounded-full bg-[#E6B84A]/14 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-[#16845B]/12 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[1240px] px-6 pb-11 pt-11 md:px-10 md:pt-14">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-[680px]">
              <p className="animate-rise-in text-[13px] font-medium tracking-[0.01em] text-[#946200]">
                Approved Public Corpus
              </p>
              <h1 className="animate-rise-delay-1 mt-2 font-display text-[clamp(2.15rem,4vw,3.15rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#123B32]">
                Knowledge Sources
              </h1>
              <p className="animate-rise-delay-2 mt-3 max-w-[60ch] text-[15.5px] leading-relaxed text-[#52655C]">
                Every indexed document records its issuing source and verification status. Test a live
                retrieval query below to inspect active, superseded, and unverified passages.
              </p>
            </div>

            <div className="animate-rise-delay-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] text-[#52655C]">
              <span>
                <strong className="font-mono font-semibold tabular-nums text-[#123B32]">{totals.docs}</strong>{' '}
                documents
              </span>
              <span aria-hidden="true" className="text-[#C1CFC7]">·</span>
              <span>
                <strong className="font-mono font-semibold tabular-nums text-[#123B32]">{totals.passages}</strong>{' '}
                passages
              </span>
              <span aria-hidden="true" className="text-[#C1CFC7]">·</span>
              <span>
                <strong className="font-mono font-semibold tabular-nums text-[#16845B]">{totals.activeCount}</strong>{' '}
                active verified
              </span>
            </div>
          </div>

          {/* Embedded Elevated Search Console */}
          <div className="naija-panel-elevated animate-rise-delay-3 mt-8 rounded-3xl border border-[#DCE6DF] bg-white/95 p-3 backdrop-blur-sm md:p-4">
            <form onSubmit={handleSearch} className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C7E73]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Test a retrieval query (e.g., paper register monthly clearance, redeployment grounds, PPA rejection)..."
                  className="w-full rounded-2xl border border-[#DCE6DF] bg-[#F7FAF8] py-3 pl-11 pr-4 text-[14px] text-[#202B28] placeholder:text-[#7A8A82] transition-colors focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={searching || !searchQuery.trim()}
                  className="rounded-2xl bg-[#123B32] px-6 py-3 text-[13.5px] font-medium text-white transition-all hover:bg-[#16845B] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {searching ? 'Searching...' : 'Search Corpus'}
                </button>
                {searchResults && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchResults(null);
                      setSearchQuery('');
                      setSearchNote(null);
                    }}
                    className="rounded-2xl border border-[#D4DFD8] bg-white px-4 py-3 text-[13px] font-medium text-[#52655C] transition-colors hover:border-[#123B32] hover:text-[#123B32] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>

            {searchNote && (
              <p className="mt-3 rounded-2xl border border-[#E6D0A7] bg-[#FBF6EB] px-4 py-2.5 text-[13px] text-[#946200]">
                {searchNote}
              </p>
            )}

            {searchResults && (
              <div className="mt-4 border-t border-[#E6ECE8] pt-4">
                {searchResults.length === 0 ? (
                  <p className="px-2 py-6 text-center text-[14px] text-[#718078]">
                    No matching passages exceeded the retrieval threshold.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {searchResults.map((rc) => (
                      <article
                        key={rc.chunk.id}
                        className="naija-surface-soft rounded-2xl border border-[#E2EAE5] p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-[14.5px] font-semibold leading-snug text-[#123B32]">
                              {rc.chunk.documentTitle}
                            </h3>
                            <p className="mt-1 text-[12px] text-[#66776E]">
                              {rc.chunk.sectionHeading}
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className={`font-medium capitalize ${statusTone(rc.chunk.status)}`}>
                                {rc.chunk.status}
                              </span>
                              {rc.freshnessNote ? (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span className="text-[#946200]">{rc.freshnessNote}</span>
                                </>
                              ) : null}
                            </p>
                          </div>
                          <span className="font-mono text-[12.5px] font-medium tabular-nums text-[#16845B] shrink-0">
                            {Math.min(99, Math.max(10, Math.round(rc.score * 100)))}%
                          </span>
                        </div>
                        <p className="mt-3 text-[13.5px] leading-relaxed text-[#35463C]">{rc.chunk.text}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Catalogue Controls & Results */}
      <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#DCE6DF] bg-[#EAF3EE]/80 p-1">
            {(['all', 'active', 'superseded', 'unverified', 'withdrawn'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3.5 py-2 text-[12.5px] font-medium capitalize transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-[#123B32] text-white shadow-sm'
                    : 'text-[#52655C] hover:text-[#123B32]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by topic"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="rounded-2xl border border-[#D4DFD8] bg-white px-4 py-2 text-[13px] font-medium text-[#202B28] focus:border-[#16845B] focus:outline-none"
            >
              <option value="all">All Topics</option>
              {Object.entries(TOPIC_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Display layout"
              className="flex items-center gap-1 rounded-2xl border border-[#DCE6DF] bg-white p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                aria-pressed={viewMode === 'cards'}
                className={`rounded-xl p-2 transition-colors cursor-pointer ${
                  viewMode === 'cards' ? 'bg-[#123B32] text-white' : 'text-[#66776E] hover:text-[#123B32]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                className={`rounded-xl p-2 transition-colors cursor-pointer ${
                  viewMode === 'table' ? 'bg-[#123B32] text-white' : 'text-[#66776E] hover:text-[#123B32]'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-6 rounded-2xl border border-[#E5BFB9] bg-[#FDF3F2] px-5 py-3.5 text-[13.5px] text-[#B93838]">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-3xl border border-[#E2E8E3] bg-white/80 p-6 animate-pulse"
              />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="naija-panel-elevated mt-8 rounded-3xl border border-[#E2E8E3] bg-white p-12 text-center">
            <p className="font-display text-[20px] font-semibold text-[#123B32]">No matching documents</p>
            <p className="mt-1.5 text-[14px] text-[#718078]">
              Try adjusting the status or topic filters to view indexed sources.
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
            {documents.map((doc, idx) => (
              <article
                key={doc.id}
                className={`naija-card-motion flex flex-col justify-between rounded-3xl border p-6 md:p-7 ${
                  doc.status === 'active'
                    ? 'naija-card-featured border-[#D5E4DC]'
                    : 'border-[#E2E8E3] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <span className="font-mono text-[12px] font-medium tabular-nums text-[#8A9A92]">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className={`text-[12.5px] font-medium capitalize ${statusTone(doc.status)}`}>
                      {doc.status}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void openDocument(doc)}
                    className="mt-3 text-left font-display text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[#123B32] transition-colors hover:text-[#16845B] cursor-pointer"
                  >
                    {doc.title}
                  </button>

                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#52655C] line-clamp-2">
                    {doc.summary}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECE8] pt-4">
                  <p className="text-[12px] text-[#66776E]">
                    <span>{doc.issuingOrganisation}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">v{doc.version}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{TOPIC_LABELS[doc.topic] ?? doc.topic}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{doc.chunkCount} chunks</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{doc.lastVerifiedAt}</span>
                  </p>

                  <div className="flex items-center gap-4 text-[12.5px] font-medium">
                    <button
                      type="button"
                      onClick={() => void openDocument(doc)}
                      className="inline-flex items-center gap-1 text-[#123B32] transition-colors hover:text-[#16845B] cursor-pointer"
                    >
                      Inspect
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={doc.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#16845B] hover:underline"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="naija-panel-elevated mt-7 overflow-x-auto rounded-3xl border border-[#DCE6DF] bg-white">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6ECE8] bg-[#F5F9F6] text-[12px] font-medium text-[#66776E]">
                  <th className="px-6 py-4">Document Title</th>
                  <th className="px-4 py-4">Topic</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4 text-right">Passages</th>
                  <th className="px-4 py-4">Verified</th>
                  <th className="px-6 py-4 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] text-[13.5px]">
                {documents.map((doc) => (
                  <tr key={doc.id} className="transition-colors hover:bg-[#F7FAF8]">
                    <td className="px-6 py-4">
                      <button
                        onClick={() => void openDocument(doc)}
                        className="text-left font-medium text-[#123B32] transition-colors hover:text-[#16845B] hover:underline cursor-pointer"
                      >
                        {doc.title}
                      </button>
                      <p className="mt-0.5 text-[12px] text-[#718078]">
                        {doc.issuingOrganisation}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">v{doc.version}</span>
                      </p>
                    </td>
                    <td className="px-4 py-4 text-[#3D4F44]">{TOPIC_LABELS[doc.topic] ?? doc.topic}</td>
                    <td className="px-4 py-4">
                      <span className={`font-medium capitalize ${statusTone(doc.status)}`}>
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-mono tabular-nums text-[#202B28]">{doc.chunkCount}</td>
                    <td className="px-4 py-4 font-mono text-[12.5px] tabular-nums text-[#718078]">
                      {doc.lastVerifiedAt}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <a
                        href={doc.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#16845B] hover:underline"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Indexed Chunks Detail Modal */}
      {activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B32]/50 p-4 backdrop-blur-xs"
          onClick={() => setActiveDoc(null)}
        >
          <div
            className="animate-modal-pop max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#DCE6DF] bg-white p-6 shadow-2xl md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6ECE8] pb-5">
              <div>
                <p className="text-[12.5px] text-[#66776E]">
                  {TOPIC_LABELS[activeDoc.topic]}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className={`font-medium capitalize ${statusTone(activeDoc.status)}`}>
                    {activeDoc.status}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeDoc.lastVerifiedAt}</span>
                </p>
                <h2 className="mt-1.5 font-display text-[24px] font-semibold leading-snug tracking-[-0.02em] text-[#123B32]">
                  {activeDoc.title}
                </h2>
              </div>
              <button
                onClick={() => setActiveDoc(null)}
                aria-label="Close document preview"
                className="rounded-xl p-2 text-[#66776E] transition-colors hover:bg-[#EAF3EE] hover:text-[#123B32] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-[14.5px] leading-relaxed text-[#3D4F44]">{activeDoc.summary}</p>

            <div className="mt-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-[#123B32]">
                  <BookOpen className="h-4 w-4 text-[#16845B]" />
                  Indexed passages ({activeChunks.length})
                </h3>
                <a
                  href={activeDoc.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#16845B] hover:underline"
                >
                  Open original source
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {loadingChunks ? (
                <p className="py-4 text-[13.5px] text-[#718078]">Loading passages...</p>
              ) : (
                activeChunks.map((ch) => (
                  <div key={ch.id} className="naija-surface-soft rounded-2xl border border-[#E2EAE5] p-4">
                    <div className="flex items-center justify-between gap-3 text-[12px] text-[#66776E]">
                      <span className="font-semibold text-[#123B32]">{ch.sectionHeading}</span>
                      <span className="font-mono tabular-nums shrink-0">{ch.tokenCount} words</span>
                    </div>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[#2C3E33]">{ch.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
