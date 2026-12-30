import { useCallback, useEffect, useState } from 'react';
import { HeartHandshake, Lock, LogOut, PhoneCall, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { TOPIC_LABELS } from '../constants/assets';
import { api } from '../services/api';
import { ParticleCanvas } from './ParticleCanvas';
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

  const inputClass =
    'mt-1.5 w-full rounded-2xl border border-[#DCE6DF] bg-[#F7FAF8] px-4 py-2.5 text-[14px] text-[#202B28] transition-colors focus:border-[#16845B] focus:bg-white focus:outline-none';

  if (!token) {
    return (
      <section className="naija-aurora-mint relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-6 py-16">
        <ParticleCanvas variant="light" density={30} />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-[#16845B]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -right-20 bottom-12 h-72 w-72 rounded-full bg-[#E6B84A]/14 blur-3xl"
        />

        <div className="animate-modal-pop naija-panel-elevated relative z-10 w-full max-w-[440px] rounded-3xl border border-[#DCE6DF] bg-white/95 p-8 backdrop-blur-sm md:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#123B32] text-[#E6B84A]">
            <Lock className="h-5 w-5" />
          </div>
          <p className="mt-5 text-[12.5px] font-medium text-[#946200]">Protected Operations Console</p>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-[-0.025em] text-[#123B32]">
            {needsBootstrap ? 'Set Up Admin Access' : 'Knowledge Admin Sign In'}
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-[#52655C]">
            {needsBootstrap
              ? 'First-run setup: create a secure admin password to manage knowledge ingestion, telephony configuration, source freshness, and metrics.'
              : 'Sign in to inspect active telephony status, update Guide a corper details, review ingested documents, and monitor operational metrics.'}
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
                className={inputClass}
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
                  className={inputClass}
                />
              </div>
            )}

            {authError && (
              <p className="rounded-xl border border-[#E5BFB9] bg-[#FDF3F2] px-3.5 py-2 text-[13px] text-[#B93838]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-2xl bg-[#123B32] py-3 text-[14px] font-medium text-white transition-all hover:bg-[#16845B] disabled:opacity-50 cursor-pointer"
            >
              {authLoading ? 'Verifying...' : needsBootstrap ? 'Claim Admin Access' : 'Sign In'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F8F5]">
      {/* Studio Operations Header */}
      <section className="naija-aurora-slate relative overflow-hidden border-b border-[#E2E8E3]">
        <ParticleCanvas variant="light" density={22} />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute right-8 top-4 h-60 w-60 rounded-full bg-[#16845B]/11 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[1240px] px-6 pb-9 pt-10 md:px-10 md:pt-12">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="animate-rise-in text-[13px] font-medium text-[#946200]">Protected Console</p>
              <h1 className="animate-rise-delay-1 mt-1.5 font-display text-[clamp(2rem,3.6vw,2.85rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#123B32]">
                Knowledge Administration
              </h1>
              <p className="animate-rise-delay-2 mt-2 text-[14.5px] text-[#52655C]">
                Manage indexed guidance, freshness lifecycle, active telephony, and community support details.
              </p>
            </div>
            <div className="animate-rise-delay-2 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setShowIngest((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#123B32] px-5 py-2.5 text-[13.5px] font-medium text-white transition-all hover:bg-[#16845B] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Ingest Document
              </button>
              <button
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D4DFD8] bg-white px-4 py-2.5 text-[13.5px] font-medium text-[#202B28] transition-colors hover:border-[#B93838] hover:text-[#B93838] cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-6 py-9 md:px-10">
        {feedback && (
          <div className="mb-6 rounded-2xl border border-[#B5D3C2] bg-[#EFF6F2] px-5 py-3.5 text-[13.5px] text-[#0F492E]">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="mb-6 rounded-2xl border border-[#E5BFB9] bg-[#FDF3F2] px-5 py-3.5 text-[13.5px] text-[#B93838]">
            {errorMsg}
          </div>
        )}

        {/* Privacy-Conscious Operational KPI Cards */}
        {metrics && (
          <section className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Session Queries', value: metrics.totalQueries },
              { label: 'Retrieval Hit Rate', value: `${metrics.retrievalHitRate}%` },
              { label: 'Abstention Rate', value: `${metrics.abstentionRate}%` },
              { label: 'Avg Latency', value: `${metrics.avgLatencyMs}ms` },
              { label: 'Credentials Blocked', value: metrics.privacyWarningCount },
              { label: 'Indexed Chunks', value: metrics.totalChunks },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="naija-card-motion rounded-3xl border border-[#E2E8E3] bg-white p-5"
              >
                <p className="font-mono text-[24px] font-medium tracking-[-0.02em] tabular-nums text-[#123B32]">
                  {kpi.value}
                </p>
                <p className="mt-1 text-[12px] text-[#66776E]">{kpi.label}</p>
              </div>
            ))}
          </section>
        )}

        {/* Active Telephony Status (Admin-Only Visibility) */}
        {telephony && (() => {
          const activeAdapter = telephony.providers.find((p) => p.name === telephony.activeProvider);
          return (
            <section className="naija-panel-elevated mt-7 rounded-3xl border border-[#DCE6DF] bg-white p-6 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6ECE8] pb-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#123B32] text-[#E6B84A]">
                    <PhoneCall className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[12px] font-medium text-[#66776E]">
                      Active Telephony (Hidden from Public)
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-[22px] font-semibold uppercase tracking-[-0.015em] text-[#123B32]">
                        {telephony.activeProvider}
                      </span>
                      <span aria-hidden="true" className="text-[#C1CFC7]">·</span>
                      <span
                        className={`text-[13px] font-medium ${
                          activeAdapter?.configured ? 'text-[#16845B]' : 'text-[#946200]'
                        }`}
                      >
                        {activeAdapter?.configured ? 'Configured' : 'Sandbox / Needs Setup'}
                      </span>
                      {activeAdapter?.maskedNumber && (
                        <>
                          <span aria-hidden="true" className="text-[#C1CFC7]">·</span>
                          <span className="font-mono text-[12.5px] text-[#52655C]">
                            {activeAdapter.maskedNumber}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {callStats && (
                  <div className="flex items-center gap-7 text-right">
                    <div>
                      <p className="font-mono text-[20px] font-medium tabular-nums text-[#123B32]">
                        {callStats.activeCount}
                      </p>
                      <p className="text-[11.5px] text-[#66776E]">Active Calls</p>
                    </div>
                    <div>
                      <p className="font-mono text-[20px] font-medium tabular-nums text-[#123B32]">
                        {callStats.recentEnded}
                      </p>
                      <p className="text-[11.5px] text-[#66776E]">Recent Ended</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                {telephony.providers.map((p) => {
                  const isActive = p.name === telephony.activeProvider;
                  return (
                    <div
                      key={p.name}
                      className={`naija-card-motion rounded-2xl border p-4 ${
                        isActive
                          ? 'naija-card-featured border-[#B7D4C5]'
                          : 'border-[#E6ECE8] bg-[#F7FAF8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-semibold uppercase text-[#123B32]">
                          {p.name}
                        </span>
                        <span
                          className={`text-[12px] font-medium ${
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
                      <p className="mt-2 text-[12.5px] text-[#52655C]">
                        {p.capabilities.speechTransport}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#7A8A82]">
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
        <section className="naija-panel-elevated mt-7 rounded-3xl border border-[#DCE6DF] bg-white p-6 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6ECE8] pb-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF3EE] text-[#16845B]">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[12px] font-medium text-[#66776E]">
                  Support Modal &amp; Donation Account
                </p>
                <h2 className="font-display text-[21px] font-semibold tracking-[-0.02em] text-[#123B32]">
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

          <form onSubmit={(e) => void handleSaveSupportAccount(e)} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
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
                    className={inputClass}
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
                    className={inputClass}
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
                    className={`${inputClass} font-mono tabular-nums`}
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
                    className={inputClass}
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
                  className={`${inputClass} leading-relaxed`}
                />
              </div>
            </div>

            {/* Live Preview & Save */}
            <div className="naija-card-featured flex flex-col justify-between rounded-3xl border border-[#C9DED3] p-5">
              <div>
                <p className="text-[12px] font-medium text-[#52655C]">Live Modal Preview</p>
                <h3 className="mt-2 font-display text-[21px] font-semibold tracking-[-0.02em] text-[#123B32]">
                  {supportHeader || 'Guide a corper'}
                </h3>
                <div className="mt-3.5 rounded-2xl border border-[#DCE6DF] bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-[#66776E]">Bank / Wallet</span>
                    <span className="font-semibold text-[#123B32]">{supportBankName || 'OPAY'}</span>
                  </div>
                  <p className="mt-2 font-mono text-[21px] font-semibold tabular-nums text-[#123B32]">
                    {supportAccountNumber || '7013578083'}
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#35463C]">
                    {supportAccountName || 'Babarinde Johnson'}
                  </p>
                </div>
                {supportUpdatedAt && (
                  <p className="mt-3 text-[11.5px] text-[#66776E]">
                    Last updated {new Date(supportUpdatedAt).toLocaleString()}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingSupport}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#123B32] px-4 py-3 text-[13.5px] font-medium text-white transition-all hover:bg-[#16845B] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {savingSupport ? 'Saving...' : 'Save Support Details'}
              </button>
            </div>
          </form>
        </section>

        {/* Document Ingestion Form */}
        {showIngest && (
          <form
            onSubmit={handleIngest}
            className="animate-modal-pop naija-panel-elevated mt-7 space-y-5 rounded-3xl border border-[#DCE6DF] bg-white p-6 md:p-7"
          >
            <div>
              <p className="text-[12px] font-medium text-[#946200]">New Corpus Entry</p>
              <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#123B32]">
                Ingest Public Guidance Document
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Document Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., NYSC Batch Relocation Circular Summary"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Issuing Organisation</label>
                <input
                  required
                  value={issuingOrg}
                  onChange={(e) => setIssuingOrg(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#202B28]">Verified Public Source URL</label>
                <input
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#202B28]">Topic</label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as DocumentTopic)}
                    className={`${inputClass} px-2.5 text-[13px]`}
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
                    className={`${inputClass} px-2.5 text-[13px]`}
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
                    className={`${inputClass} px-2.5 text-[13px]`}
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
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#202B28]">
                Document Content (use "## Section Heading" for heading-aware chunking)
              </label>
              <textarea
                rows={6}
                required
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                placeholder={'## Overview\nEnter verified public guidance text here...\n\n## Next Steps\nExplain safe official procedures...'}
                className={`${inputClass} font-mono text-[13px]`}
              />
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowIngest(false)}
                className="rounded-2xl border border-[#D4DFD8] bg-white px-5 py-2.5 text-[13px] font-medium text-[#52655C] transition-colors hover:text-[#123B32] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={ingesting}
                className="rounded-2xl bg-[#123B32] px-6 py-2.5 text-[13px] font-medium text-white transition-all hover:bg-[#16845B] disabled:opacity-50 cursor-pointer"
              >
                {ingesting ? 'Indexing...' : 'Chunk & Index Document'}
              </button>
            </div>
          </form>
        )}

        {/* Document Management Table */}
        <div className="naija-panel-elevated mt-7 overflow-x-auto rounded-3xl border border-[#DCE6DF] bg-white">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E6ECE8] bg-[#F5F9F6] text-[12px] font-medium text-[#66776E]">
                <th className="px-6 py-4">Document</th>
                <th className="px-4 py-4">Hash</th>
                <th className="px-4 py-4 text-right">Chunks</th>
                <th className="px-4 py-4">Lifecycle Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF] text-[13.5px]">
              {documents.map((doc) => (
                <tr key={doc.id} className="transition-colors hover:bg-[#F7FAF8]">
                  <td className="px-6 py-4">
                    <p className="font-medium text-[#123B32]">{doc.title}</p>
                    <p className="mt-0.5 text-[12px] text-[#718078]">
                      {TOPIC_LABELS[doc.topic]}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      verified {doc.lastVerifiedAt}
                    </p>
                  </td>
                  <td className="px-4 py-4 font-mono text-[12px] text-[#718078]">
                    {doc.contentHash.slice(0, 10)}
                  </td>
                  <td className="px-4 py-4 text-right font-mono tabular-nums text-[#202B28]">
                    {doc.chunkCount}
                  </td>
                  <td className="px-4 py-4">
                    <select
                      aria-label={`Status for ${doc.title}`}
                      value={doc.status}
                      onChange={(e) => void handleStatusChange(doc.id, e.target.value as DocumentStatus)}
                      className="rounded-xl border border-[#D4DFD8] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#202B28] focus:border-[#16845B] focus:outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="superseded">Superseded</option>
                      <option value="unverified">Unverified</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => void handleReindex(doc.id)}
                        title="Reindex chunks"
                        className="rounded-xl border border-[#D4DFD8] p-2 text-[#35463C] transition-colors hover:border-[#16845B] hover:bg-[#EAF3EE] hover:text-[#16845B] cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDelete(doc.id, doc.title)}
                        title="Delete document"
                        className="rounded-xl border border-[#D4DFD8] p-2 text-[#35463C] transition-colors hover:border-[#B93838] hover:bg-[#FDF3F2] hover:text-[#B93838] cursor-pointer"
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
    </div>
  );
}
