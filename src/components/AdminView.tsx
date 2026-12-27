import { useCallback, useEffect, useState } from 'react';
import { HeartHandshake, Lock, LogOut, PhoneCall, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { TOPIC_LABELS } from '../constants/assets';
import { api } from '../services/api';
import type {
  AdminTelephonyInfo,
  DocumentStatus,
  DocumentTopic,
  KnowledgeDocument,
  OperationalMetrics,
  SupportAccountConfig,
} from '../types';

interface AdminViewProps {
  onSupportAccountUpdated?: (account: SupportAccountConfig) => void;
}

export function AdminView({ onSupportAccountUpdated }: AdminViewProps) {
  // Bearer token held strictly in React state memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{ envConfigured: boolean; claimed: boolean; authenticated: boolean } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [metrics, setMetrics] = useState<OperationalMetrics | null>(null);
  const [telephony, setTelephony] = useState<AdminTelephonyInfo | null>(null);
  const [callStats, setCallStats] = useState<{ activeCount: number; recentEnded: number } | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable support modal & bank account state
  const [supportEnabled, setSupportEnabled] = useState(true);
  const [supportHeader, setSupportHeader] = useState('Guide a corper');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportBankName, setSupportBankName] = useState('OPAY');
  const [supportAccountNumber, setSupportAccountNumber] = useState('7013578083');
  const [supportAccountName, setSupportAccountName] = useState('Babarinde Johnson');
  const [supportUpdatedAt, setSupportUpdatedAt] = useState<string | null>(null);
  const [savingSupport, setSavingSupport] = useState(false);

  // Ingest new document form
  const [showIngest, setShowIngest] = useState(false);
  const [title, setTitle] = useState('');
  const [issuingOrg, setIssuingOrg] = useState('NYSC Public Information Summary');
  const [sourceUrl, setSourceUrl] = useState('https://www.nysc.gov.ng/');
  const [topic, setTopic] = useState<DocumentTopic>('monthly_clearance');
  const [docType, setDocType] = useState<KnowledgeDocument['documentType']>('circular');
  const [status, setStatus] = useState<DocumentStatus>('unverified');
  const [summary, setSummary] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [ingesting, setIngesting] = useState(false);

  useEffect(() => {
    api
      .getAdminStatus(token)
      .then(setAuthStatus)
      .catch(() => {});
  }, [token]);

  const loadAdminData = useCallback(async (activeToken: string) => {
    try {
      const [m, d] = await Promise.all([api.getAdminMetrics(activeToken), api.getAdminDocuments(activeToken)]);
      setMetrics(m.metrics);
      setTelephony(m.telephony);
      setCallStats(m.callStats);
      setDocuments(d.documents);
      if (m.supportAccount) {
        setSupportEnabled(m.supportAccount.enabled);
        setSupportHeader(m.supportAccount.header);
        setSupportMessage(m.supportAccount.message);
        setSupportBankName(m.supportAccount.bankName);
        setSupportAccountNumber(m.supportAccount.accountNumber);
        setSupportAccountName(m.supportAccount.accountName);
        setSupportUpdatedAt(m.supportAccount.updatedAt);
      }
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadAdminData(token);
    }
  }, [token, loadAdminData]);

  const needsBootstrap = authStatus && !authStatus.envConfigured && !authStatus.claimed;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (needsBootstrap) {
        if (passwordInput !== confirmInput) {
          setAuthError('Passwords do not match.');
          setAuthLoading(false);
          return;
        }
        const res = await api.bootstrapAdmin(passwordInput);
        setToken(res.token);
      } else {
        const res = await api.loginAdmin(passwordInput);
        setToken(res.token);
      }
      setPasswordInput('');
      setConfirmInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await api.logoutAdmin(token).catch(() => {});
    }
    setToken(null);
    setMetrics(null);
    setTelephony(null);
    setCallStats(null);
    setDocuments([]);
  };

  const handleSaveSupportAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingSupport(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.updateSupportAccount(token, {
        enabled: supportEnabled,
        header: supportHeader.trim(),
        message: supportMessage.trim(),
        bankName: supportBankName.trim(),
        accountNumber: supportAccountNumber.trim().replace(/\s+/g, ''),
        accountName: supportAccountName.trim(),
      });
      setSupportEnabled(res.supportAccount.enabled);
      setSupportHeader(res.supportAccount.header);
      setSupportMessage(res.supportAccount.message);
      setSupportBankName(res.supportAccount.bankName);
      setSupportAccountNumber(res.supportAccount.accountNumber);
      setSupportAccountName(res.supportAccount.accountName);
      setSupportUpdatedAt(res.supportAccount.updatedAt);
      onSupportAccountUpdated?.(res.supportAccount);
      setFeedback('Support modal and bank account details saved and published live.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save support account details.');
    } finally {
      setSavingSupport(false);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setIngesting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.ingestDocument(token, {
        title,
        issuingOrganisation: issuingOrg,
        sourceUrl,
        documentType: docType,
        topic,
        status,
        summary,
        rawContent,
      });
      setDocuments((prev) => [res.document, ...prev]);
      setTitle('');
      setSummary('');
      setRawContent('');
      setShowIngest(false);
      setFeedback(`Indexed "${res.document.title}" into ${res.document.chunkCount} searchable chunks.`);
      void loadAdminData(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document ingestion failed.');
    } finally {
      setIngesting(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: DocumentStatus) => {
    if (!token) return;
    setFeedback(null);
    try {
      await api.updateDocument(token, id, {
        status: nextStatus,
        lastVerifiedAt: new Date().toISOString().slice(0, 10),
      });
      setFeedback(`Updated document status to "${nextStatus}".`);
      void loadAdminData(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleReindex = async (id: string) => {
    if (!token) return;
    try {
      const res = await api.reindexDocument(token, id);
      setFeedback(`Reindexed "${res.document.title}" (${res.document.chunkCount} chunks).`);
      void loadAdminData(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reindex failed.');
    }
  };

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const handleDelete = async (id: string, docTitle: string) => {
    if (!token) return;
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      setFeedback(`Click delete again to confirm removing "${docTitle}".`);
      return;
    }
    setPendingDeleteId(null);
    try {
      await api.deleteDocument(token, id);
      setFeedback(`Removed "${docTitle}".`);
      void loadAdminData(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <div className="rounded-xl border border-[#E2E8E3] bg-white p-8">
          <Lock className="h-6 w-6 text-[#16845B]" />
          <h1 className="mt-4 font-display text-[26px] font-medium text-[#123B32]">
            {needsBootstrap ? 'Set Up Admin Access' : 'Knowledge Admin Sign In'}
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[#718078]">
            {needsBootstrap
              ? 'First-run setup: create a secure admin password to lock and manage knowledge ingestion, telephony configuration, source freshness, and metrics.'
              : 'Sign in to view active telephony status, review ingested documents, mark outdated sources superseded, and inspect operational metrics.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[#202B28]">
                {needsBootstrap ? 'Choose Admin Password (8+ chars)' : 'Admin Password / Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={needsBootstrap ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2.5 text-[14px] focus:border-[#16845B] focus:bg-white focus:outline-none"
              />
            </div>

            {needsBootstrap && (
              <div>
                <label className="block text-[13px] font-medium text-[#202B28]">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2.5 text-[14px] focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {authError && <p className="text-[13px] text-[#B93838]">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-[#16845B] py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#123B32] disabled:opacity-50 cursor-pointer"
            >
              {authLoading ? 'Verifying…' : needsBootstrap ? 'Claim Admin Access' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8E3] pb-6">
        <div>
          <p className="text-[13px] font-medium text-[#946200]">Protected Console</p>
          <h1 className="mt-1 font-display text-[32px] font-medium tracking-[-0.02em] text-[#123B32]">
            Knowledge Administration
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowIngest((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16845B] px-4 py-2.5 text-[13px] font-medium text-white hover:bg-[#123B32] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Ingest Document
          </button>
          <button
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8D1C4] bg-white px-4 py-2.5 text-[13px] font-medium text-[#202B28] hover:border-[#B93838] hover:text-[#B93838] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mt-5 rounded-lg border border-[#B5D3C2] bg-[#EFF6F2] px-4 py-3 text-[13.5px] text-[#0F492E]">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="mt-5 rounded-lg border border-[#E5BFB9] bg-[#FDF3F2] px-4 py-3 text-[13.5px] text-[#B93838]">
          {errorMsg}
        </div>
      )}

      {/* Privacy-Conscious Operational Metrics */}
      {metrics && (
        <section className="mt-8 grid grid-cols-2 gap-6 rounded-xl border border-[#E2E8E3] bg-white p-6 md:grid-cols-4 lg:grid-cols-6">
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.totalQueries}</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Session Queries</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.retrievalHitRate}%</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Retrieval Hit Rate</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.abstentionRate}%</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Abstention Rate</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.avgLatencyMs}ms</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Avg Latency</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.privacyWarningCount}</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Credentials Blocked</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-medium tabular-nums text-[#123B32]">{metrics.totalChunks}</p>
            <p className="mt-0.5 text-[12px] text-[#718078]">Indexed Chunks</p>
          </div>
        </section>
      )}

      {/* Active Telephony Status (Admin-Only Visibility) */}
      {telephony && (() => {
        const activeAdapter = telephony.providers.find((p) => p.name === telephony.activeProvider);
        return (
          <section className="mt-6 rounded-xl border border-[#E2E8E3] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8E3] pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF3EE] text-[#16845B]">
                  <PhoneCall className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#718078]">
                    Active Telephony (Hidden from Public)
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-[20px] font-semibold uppercase text-[#123B32]">
                      {telephony.activeProvider}
                    </h2>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11.5px] font-medium ${
                        activeAdapter?.configured
                          ? 'bg-[#EAF3EE] text-[#16845B]'
                          : 'bg-[#FCF7EC] text-[#946200]'
                      }`}
                    >
                      {activeAdapter?.configured ? 'Configured' : 'Sandbox / Needs Setup'}
                    </span>
                    {activeAdapter?.maskedNumber && (
                      <span className="font-mono text-[12px] text-[#52655C]">
                        {activeAdapter.maskedNumber}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {callStats && (
                <div className="flex items-center gap-6 text-right">
                  <div>
                    <p className="font-mono text-[18px] font-medium tabular-nums text-[#123B32]">
                      {callStats.activeCount}
                    </p>
                    <p className="text-[11.5px] text-[#718078]">Active Calls</p>
                  </div>
                  <div>
                    <p className="font-mono text-[18px] font-medium tabular-nums text-[#123B32]">
                      {callStats.recentEnded}
                    </p>
                    <p className="text-[11.5px] text-[#718078]">Recent Ended</p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {telephony.providers.map((p) => {
                const isActive = p.name === telephony.activeProvider;
                return (
                  <div
                    key={p.name}
                    className={`rounded-lg border p-3.5 ${
                      isActive ? 'border-[#16845B] bg-[#F4FAF6]' : 'border-[#E2E8E3] bg-[#F9FAF8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[13px] font-semibold uppercase text-[#123B32]">
                        {p.name}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isActive
                            ? 'text-[#16845B]'
                            : p.configured
                              ? 'text-[#52655C]'
                              : 'text-[#946200]'
                        }`}
                      >
                        {isActive ? 'Active' : p.configured ? 'Ready' : 'Not configured'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-[#52655C]">
                      {p.capabilities.speechTransport}
                    </p>
                    <p className="mt-1 text-[11px] text-[#718078]">
                      Security: {p.capabilities.webhookSignatureVerification}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Support Modal & Bank Account Details (Admin Editable) */}
      <section className="mt-6 rounded-xl border border-[#E2E8E3] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8E3] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF3EE] text-[#16845B]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#718078]">
                Support Modal &amp; Donation Account
              </p>
              <h2 className="font-display text-[20px] font-semibold text-[#123B32]">
                Guide a corper Settings
              </h2>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-[13.5px] font-medium text-[#123B32] cursor-pointer">
            <input
              type="checkbox"
              checked={supportEnabled}
              onChange={(e) => setSupportEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#C8D1C4] accent-[#16845B]"
            />
            Show modal when app loads
          </label>
        </div>

        <form onSubmit={(e) => void handleSaveSupportAccount(e)} className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Modal Header</label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={supportHeader}
                  onChange={(e) => setSupportHeader(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2 text-[14px] focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Bank / Wallet Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={supportBankName}
                  onChange={(e) => setSupportBankName(e.target.value)}
                  placeholder="OPAY"
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2 text-[14px] focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Account Number</label>
                <input
                  required
                  inputMode="numeric"
                  pattern="\d{6,20}"
                  title="Enter 6 to 20 digits only"
                  maxLength={20}
                  value={supportAccountNumber}
                  onChange={(e) => setSupportAccountNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="7013578083"
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2 font-mono text-[14px] tabular-nums focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Account Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={supportAccountName}
                  onChange={(e) => setSupportAccountName(e.target.value)}
                  placeholder="Babarinde Johnson"
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2 text-[14px] focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#202B28]">Modal Message</label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={800}
                value={supportMessage}
                onChange={(e) => setSupportMessage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-[#FBFBF9] px-3.5 py-2.5 text-[14px] leading-relaxed focus:border-[#16845B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Live Preview & Save */}
          <div className="flex flex-col justify-between rounded-xl border border-[#C8DBD0] bg-[#EAF3EE]/60 p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#52655C]">
                Live Modal Preview
              </p>
              <h3 className="mt-2 font-display text-[19px] font-bold text-[#123B32]">
                {supportHeader || 'Guide a corper'}
              </h3>
              <div className="mt-3 rounded-lg border border-[#D4E2DA] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#718078]">Bank</span>
                  <span className="rounded bg-[#123B32] px-2 py-0.5 text-[11px] font-semibold text-[#E6B84A]">
                    {supportBankName || 'OPAY'}
                  </span>
                </div>
                <p className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-[#123B32]">
                  {supportAccountNumber || '7013578083'}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#35463C]">
                  {supportAccountName || 'Babarinde Johnson'}
                </p>
              </div>
              {supportUpdatedAt && (
                <p className="mt-2.5 text-[11.5px] text-[#718078]">
                  Last updated {new Date(supportUpdatedAt).toLocaleString()}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={savingSupport}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#16845B] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#123B32] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingSupport ? 'Saving…' : 'Save Support Details'}
            </button>
          </div>
        </form>
      </section>

      {/* Document Ingestion Form */}
      {showIngest && (
        <form onSubmit={handleIngest} className="mt-8 rounded-xl border border-[#E2E8E3] bg-white p-6 space-y-4">
          <h2 className="font-display text-[21px] font-medium text-[#123B32]">Ingest Public Guidance Document</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-[12.5px] font-medium text-[#202B28]">Document Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., NYSC Batch Relocation Circular Summary"
                className="mt-1 w-full rounded-lg border border-[#C8D1C4] px-3 py-2 text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-[#202B28]">Issuing Organisation</label>
              <input
                required
                value={issuingOrg}
                onChange={(e) => setIssuingOrg(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C8D1C4] px-3 py-2 text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-[#202B28]">Verified Public Source URL</label>
              <input
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C8D1C4] px-3 py-2 text-[14px]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Topic</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as DocumentTopic)}
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-white px-2 py-2 text-[13px]"
                >
                  {Object.entries(TOPIC_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Type</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as KnowledgeDocument['documentType'])}
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-white px-2 py-2 text-[13px]"
                >
                  <option value="circular">Circular</option>
                  <option value="official_handbook">Handbook</option>
                  <option value="portal_guide">Portal Guide</option>
                  <option value="faq_notice">FAQ Notice</option>
                  <option value="public_release">Public Release</option>
                </select>
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DocumentStatus)}
                  className="mt-1 w-full rounded-lg border border-[#C8D1C4] bg-white px-2 py-2 text-[13px]"
                >
                  <option value="unverified">Unverified</option>
                  <option value="active">Active</option>
                  <option value="superseded">Superseded</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium text-[#202B28]">Short Summary</label>
            <input
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise summary describing the scope of this guidance."
              className="mt-1 w-full rounded-lg border border-[#C8D1C4] px-3 py-2 text-[14px]"
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium text-[#202B28]">
              Document Content (use “## Section Heading” for heading-aware chunking)
            </label>
            <textarea
              rows={6}
              required
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder={'## Overview\nEnter verified public guidance text here...\n\n## Next Steps\nExplain safe official procedures...'}
              className="mt-1 w-full rounded-lg border border-[#C8D1C4] p-3 font-mono text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowIngest(false)}
              className="rounded-lg border border-[#C8D1C4] px-4 py-2 text-[13px] font-medium text-[#718078] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={ingesting}
              className="rounded-lg bg-[#16845B] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#123B32] disabled:opacity-50 cursor-pointer"
            >
              {ingesting ? 'Indexing…' : 'Chunk & Index Document'}
            </button>
          </div>
        </form>
      )}

      {/* Document Management Table */}
      <div className="mt-8 overflow-x-auto rounded-xl border border-[#E2E8E3] bg-white">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E2E8E3] bg-[#F8F9F6] text-[12px] font-medium text-[#718078]">
              <th className="px-5 py-3.5">Document</th>
              <th className="px-4 py-3.5">Hash</th>
              <th className="px-4 py-3.5 text-right">Chunks</th>
              <th className="px-4 py-3.5">Lifecycle Status</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8E3] text-[13.5px]">
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td className="px-5 py-4">
                  <p className="font-medium text-[#123B32]">{doc.title}</p>
                  <p className="mt-0.5 text-[12px] text-[#718078]">
                    {TOPIC_LABELS[doc.topic]} · verified {doc.lastVerifiedAt}
                  </p>
                </td>
                <td className="px-4 py-4 font-mono text-[12px] text-[#718078]">{doc.contentHash.slice(0, 10)}</td>
                <td className="px-4 py-4 text-right font-mono tabular-nums">{doc.chunkCount}</td>
                <td className="px-4 py-4">
                  <select
                    aria-label={`Status for ${doc.title}`}
                    value={doc.status}
                    onChange={(e) => void handleStatusChange(doc.id, e.target.value as DocumentStatus)}
                    className="rounded-md border border-[#C8D1C4] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#202B28]"
                  >
                    <option value="active">Active</option>
                    <option value="superseded">Superseded</option>
                    <option value="unverified">Unverified</option>
                    <option value="withdrawn">Withdrawn</option>
                  </select>
                </td>
                <td className="px-4 py-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      onClick={() => void handleReindex(doc.id)}
                      title="Reindex chunks"
                      className="rounded-md border border-[#C8D1C4] p-1.5 text-[#35463C] hover:border-[#16845B] hover:text-[#16845B] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void handleDelete(doc.id, doc.title)}
                      title="Delete document"
                      className="rounded-md border border-[#C8D1C4] p-1.5 text-[#35463C] hover:border-[#B93838] hover:text-[#B93838] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
