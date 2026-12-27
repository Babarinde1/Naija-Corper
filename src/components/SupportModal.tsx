import { useEffect, useState } from 'react';
import { Check, Copy, HeartHandshake, X } from 'lucide-react';
import { ASSETS } from '../constants/assets';
import type { SupportAccountConfig } from '../types';

interface SupportModalProps {
  open: boolean;
  account: SupportAccountConfig;
  onClose: () => void;
}

export function SupportModal({ open, account, onClose }: SupportModalProps) {
  const [copiedField, setCopiedField] = useState<'number' | 'all' | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!copiedField) return;
    const timer = window.setTimeout(() => setCopiedField(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copiedField]);

  if (!open) return null;

  const copyText = async (text: string, field: 'number' | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
    } catch {
      // Fallback for restricted clipboard contexts inside embedded frames
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedField(field);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const formattedAccountNumber =
    account.accountNumber.length === 10
      ? `${account.accountNumber.slice(0, 3)} ${account.accountNumber.slice(3, 6)} ${account.accountNumber.slice(6)}`
      : account.accountNumber;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-6 animate-fade-soft"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-a-corper-title"
    >
      {/* Dimmed frosted backdrop */}
      <button
        type="button"
        aria-label="Cancel and close support dialog"
        onClick={onClose}
        className="fixed inset-0 bg-[#0B231D]/62 backdrop-blur-[5px] cursor-pointer"
      />

      {/* Modal Card */}
      <div className="relative z-10 my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[490px] flex-col overflow-hidden rounded-2xl border border-[#123B32]/15 bg-[#FBFBF9] shadow-[0_32px_80px_-20px_rgba(9,31,26,0.5)] sm:max-h-[calc(100dvh-3rem)] animate-modal-pop">
        {/* Deep Forest Atmospheric Header */}
        <div
          className="relative shrink-0 px-5 pb-5 pt-5 text-[#F7F8F5] sm:px-8 sm:pb-6 sm:pt-7"
          style={{
            background:
              'radial-gradient(90% 120% at 88% 12%, rgba(22, 132, 91, 0.55) 0%, transparent 62%), radial-gradient(70% 90% at 8% 100%, rgba(230, 184, 74, 0.24) 0%, transparent 60%), #123B32',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="absolute right-3.5 top-3.5 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white/85 transition-colors hover:bg-white/18 hover:text-white sm:right-4 sm:top-4 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2.5 pr-10 sm:gap-3">
            <img
              src={ASSETS.logoEmblem}
              alt="Naija Corper logo"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-1 shadow-sm sm:h-10 sm:w-10"
            />
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#E6B84A] sm:text-[12px]">
              <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
              <span>Voluntary Community Support</span>
            </div>
          </div>

          <h2
            id="guide-a-corper-title"
            className="mt-3.5 pr-10 font-display text-[25px] font-bold leading-[1.12] tracking-[-0.025em] text-white sm:mt-4 sm:text-[34px]"
          >
            {account.header}
          </h2>
          <div className="mt-2.5 h-[3px] w-14 rounded-full bg-[#E6B84A] sm:mt-3" aria-hidden="true" />
        </div>

        {/* Scrollable Body Content */}
        <div className="overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-6">
          <p className="text-[13.5px] leading-[1.65] text-[#35463C] sm:text-[14.5px]">
            {account.message}
          </p>

          {/* Bank Account Card */}
          <div className="mt-4 rounded-xl border border-[#C8DBD0] bg-[#EAF3EE]/65 p-3.5 sm:mt-5 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#52655C]">
                Transfer Details
              </span>
              <span className="inline-flex items-center rounded-md bg-[#123B32] px-2.5 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-[#E6B84A]">
                {account.bankName}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D4E2DA] bg-white px-3.5 py-3 sm:flex-nowrap sm:px-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#718078]">
                  Account Number
                </p>
                <p className="mt-0.5 break-all font-mono text-[20px] font-semibold tracking-[0.03em] tabular-nums text-[#123B32] sm:break-normal sm:text-[26px] sm:tracking-[0.04em]">
                  {formattedAccountNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyText(account.accountNumber, 'number')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors cursor-pointer ${
                  copiedField === 'number'
                    ? 'border-[#16845B] bg-[#EAF3EE] text-[#16845B]'
                    : 'border-[#C8D1C4] bg-[#F7F8F5] text-[#123B32] hover:border-[#16845B] hover:text-[#16845B]'
                }`}
              >
                {copiedField === 'number' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-2 px-0.5 sm:px-1">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#718078]">
                  Account Name
                </p>
                <p className="mt-0.5 break-words text-[14.5px] font-semibold text-[#123B32] sm:text-[15px]">
                  {account.accountName}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    `${account.bankName}\n${account.accountNumber}\n${account.accountName}`,
                    'all'
                  )
                }
                className="shrink-0 text-[12.5px] font-medium text-[#16845B] underline-offset-4 transition-colors hover:text-[#123B32] hover:underline cursor-pointer"
              >
                {copiedField === 'all' ? 'All details copied!' : 'Copy all details'}
              </button>
            </div>
          </div>

          {/* Voluntary Support Disclaimer */}
          <div className="mt-4 rounded-lg border border-[#E2E8E3] bg-[#F4F6F3] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#52655C]">
            <span className="font-semibold text-[#123B32]">Disclaimer:</span> Supporting this project is{' '}
            <span className="font-medium text-[#202B28]">not compulsory</span> and is never required to use
            Naija Corper. Every feature on the site stays accessible whether you donate or not. It is purely a
            voluntary means of support.
          </div>

          {/* Actions */}
          <div className="mt-4 flex flex-col-reverse gap-2.5 sm:mt-5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-lg border border-[#C8D1C4] bg-white px-5 py-2.5 text-[14px] font-medium text-[#35463C] transition-colors hover:border-[#123B32] hover:text-[#123B32] sm:py-3 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void copyText(account.accountNumber, 'number')}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#16845B] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#123B32] sm:py-3 cursor-pointer"
            >
              {copiedField === 'number' ? (
                <>
                  <Check className="h-4 w-4" />
                  Account Number Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Account Number
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
