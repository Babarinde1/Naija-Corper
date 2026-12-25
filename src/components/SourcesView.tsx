import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Search, X } from 'lucide-react';
import { TOPIC_LABELS } from '../constants/assets';
import { api } from '../services/api';
import type { DocumentChunk, KnowledgeDocument, RetrievedChunk } from '../types';

export function SourcesView() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [topicFilter, setTopicFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Hybrid Retrieval Sandbox
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'hybrid' | 'keyword'>('hybrid');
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

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
      <div className="border-b border-[#E2E8E3] pb-7">
        <p className="text-[13px] font-medium text-[#946200]">Approved Public Corpus</p>
        <h1 className="mt-1.5 font-display text-[clamp(2rem,3.4vw,2.75rem)] font-medium tracking-[-0.02em] text-[#123B32]">
          Knowledge Sources &amp; Retrieval Inspector
        </h1>
        <p className="mt-2 max-w-[66ch] text-[15px] leading-relaxed text-[#718078]">
          Every document carries explicit verification status, issuing source, and content hash. Test the
          hybrid BM25 + TF-IDF retriever directly below to see how active, superseded, and unverified
          sources are ranked.
        </p>
      </div>

      {/* Live Retrieval Explorer */}
      <section className="mt-8 rounded-xl border border-[#E2E8E3] bg-white p-6">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C7E73]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Test a retrieval query (e.g., paper register monthly clearance, redeployment grounds, PPA rejection)…"
              className="w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] py-2.5 pl-10 pr-4 text-[14px] text-[#202B28] focus:border-[#16845B] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Retrieval ranking mode"
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value as 'hybrid' | 'keyword')}
              className="rounded-lg border border-[#C8D1C4] bg-white px-3 py-2.5 text-[13px] font-medium text-[#202B28]"
            >
              <option value="hybrid">Hybrid (BM25 + Vector)</option>
              <option value="keyword">Keyword (BM25 Only)</option>
            </select>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="rounded-lg bg-[#16845B] px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#123B32] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              {searching ? 'Searching…' : 'Search Corpus'}
            </button>
            {searchResults && (
              <button
                type="button"
                onClick={() => {
                  setSearchResults(null);
                  setSearchQuery('');
                  setSearchNote(null);
                }}
                className="rounded-lg border border-[#C8D1C4] px-3 py-2.5 text-[13px] text-[#718078] hover:text-[#202B28] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {searchNote && (
          <p className="mt-4 rounded-lg border border-[#E6D0A7] bg-[#FBF6EB] px-4 py-2.5 text-[13px] text-[#946200]">
            {searchNote}
          </p>
        )}

        {searchResults && (
          <div className="mt-5 divide-y divide-[#E2E8E3] border-t border-[#E2E8E3]">
            {searchResults.length === 0 ? (
              <p className="py-6 text-[14px] text-[#718078]">No matching passages exceeded the retrieval threshold.</p>
            ) : (
              searchResults.map((rc) => (
                <div key={rc.chunk.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h3 className="text-[14.5px] font-semibold text-[#123B32]">{rc.chunk.documentTitle}</h3>
                      <p className="mt-0.5 text-[12.5px] text-[#718078]">
                        {rc.chunk.sectionHeading}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        Status: {rc.chunk.status}
                        {rc.freshnessNote ? (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="text-[#946200]">{rc.freshnessNote}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <p className="font-mono text-[12px] tabular-nums text-[#16845B]">
                      score {rc.score.toFixed(3)} · bm25 {rc.bm25Score.toFixed(2)} · vec {rc.vectorScore.toFixed(2)}
                    </p>
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#35463C]">{rc.chunk.text}</p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EAF3EE] p-1">
          {(['all', 'active', 'superseded', 'unverified', 'withdrawn'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st ? 'bg-white text-[#123B32]' : 'text-[#718078] hover:text-[#202B28]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by topic"
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="rounded-lg border border-[#C8D1C4] bg-white px-3.5 py-2 text-[13px] font-medium text-[#202B28]"
        >
          <option value="all">All Topics</option>
          {Object.entries(TOPIC_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {errorMsg && (
        <div className="mt-6 rounded-lg border border-[#E5BFB9] bg-[#FDF3F2] px-4 py-3 text-[13.5px] text-[#B93838]">
          {errorMsg}
        </div>
      )}

      {/* Document Catalogue Table */}
      <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8E3] bg-white">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E2E8E3] bg-[#F8F9F6] text-[12px] font-medium text-[#718078]">
              <th className="px-5 py-3.5">Document Title</th>
              <th className="px-4 py-3.5">Topic</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Chunks</th>
              <th className="px-4 py-3.5">Verified</th>
              <th className="px-4 py-3.5 text-right">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8E3] text-[13.5px]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-[#718078]">
                  Loading indexed documents…
                </td>
              </tr>
            ) : documents.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-[#718078]">
                  No documents match the selected filters.
                </td>
              </tr>
            ) : (
              documents.map((doc) => (
                <tr key={doc.id} className="transition-colors hover:bg-[#F9FAF8]">
                  <td className="px-5 py-4">
                    <button
                      onClick={() => void openDocument(doc)}
                      className="text-left font-medium text-[#123B32] hover:text-[#16845B] hover:underline cursor-pointer"
                    >
                      {doc.title}
                    </button>
                    <p className="mt-0.5 text-[12px] text-[#718078]">
                      {doc.issuingOrganisation}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      v{doc.version}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{doc.contentHash.slice(0, 8)}</span>
                    </p>
                  </td>
                  <td className="px-4 py-4 text-[#3D4F44]">{TOPIC_LABELS[doc.topic] ?? doc.topic}</td>
                  <td className="px-4 py-4">
                    <span
                      className={`font-medium capitalize ${
                        doc.status === 'active'
                          ? 'text-[#16845B]'
                          : doc.status === 'superseded'
                            ? 'text-[#946200]'
                            : doc.status === 'withdrawn'
                              ? 'text-[#B93838]'
                              : 'text-[#718078]'
                      }`}
                    >
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right font-mono tabular-nums text-[#202B28]">{doc.chunkCount}</td>
                  <td className="px-4 py-4 font-mono text-[12.5px] tabular-nums text-[#718078]">
                    {doc.lastVerifiedAt}
                  </td>
                  <td className="px-4 py-4 text-right">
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
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Indexed Chunks Detail Modal */}
      {activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B32]/55 p-4" onClick={() => setActiveDoc(null)}>
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E2E8E3] bg-white p-6 md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8E3] pb-4">
              <div>
                <p className="text-[12px] text-[#718078]">
                  {TOPIC_LABELS[activeDoc.topic]} · Status: {activeDoc.status} · SHA-256:{' '}
                  <span className="font-mono">{activeDoc.contentHash}</span>
                </p>
                <h2 className="mt-1 font-display text-[23px] font-medium text-[#123B32]">{activeDoc.title}</h2>
              </div>
              <button
                onClick={() => setActiveDoc(null)}
                aria-label="Close document preview"
                className="rounded-lg p-1.5 text-[#718078] hover:bg-[#EAF3EE] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-[14px] leading-relaxed text-[#3D4F44]">{activeDoc.summary}</p>

            <div className="mt-6 space-y-4">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[#202B28]">
                <BookOpen className="h-4 w-4 text-[#16845B]" />
                Indexed passages ({activeChunks.length})
              </h3>
              {loadingChunks ? (
                <p className="text-[13px] text-[#718078]">Loading chunks…</p>
              ) : (
                activeChunks.map((ch) => (
                  <div key={ch.id} className="rounded-lg border border-[#E2E8E3] bg-[#F9FAF8] p-4">
                    <div className="flex items-center justify-between text-[12px] text-[#718078]">
                      <span className="font-medium text-[#123B32]">{ch.sectionHeading}</span>
                      <span className="font-mono tabular-nums">{ch.tokenCount} words</span>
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
