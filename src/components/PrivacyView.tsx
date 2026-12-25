import { ExternalLink, ShieldCheck } from 'lucide-react';
import { ASSETS } from '../constants/assets';

export function PrivacyView() {
  return (
    <div className="mx-auto max-w-[920px] px-6 py-12 md:px-10">
      <div className="flex items-center gap-4 border-b border-[#E2E8E3] pb-8">
        <img
          src={ASSETS.logoEmblem}
          alt="Naija Corper emblem"
          referrerPolicy="no-referrer"
          className="h-14 w-14 rounded-xl border border-[#123B32]/15 bg-white object-contain p-1.5"
        />
        <div>
          <p className="text-[13px] font-medium text-[#946200]">Trust, Privacy &amp; Governance</p>
          <h1 className="font-display text-[clamp(2rem,3.4vw,2.7rem)] font-medium tracking-[-0.02em] text-[#123B32]">
            About &amp; Data Protection
          </h1>
        </div>
      </div>

      <div className="mt-9 space-y-10 text-[15px] leading-[1.7] text-[#2F4136]">
        <section>
          <h2 className="font-display text-[23px] font-medium text-[#123B32]">Independent Service Statement</h2>
          <p className="mt-2.5">
            Naija Corper is an independent public-information and AI research assistant designed to help
            prospective, serving, and former members of Nigeria’s National Youth Service Corps understand
            publicly available guidance. It is <strong className="font-semibold text-[#202B28]">not</strong>{' '}
            operated, endorsed, funded, or affiliated with NYSC or the Federal Government of Nigeria, and
            it intentionally uses an original geometric emblem rather than official government insignia.
          </p>
          <p className="mt-3 text-[14.5px] text-[#718078]">
            Created by{' '}
            <a
              href="https://johnsonpedia.netlify.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#16845B] hover:underline"
            >
              JohnsonPedia
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            .
          </p>
        </section>

        <section className="border-t border-[#E2E8E3] pt-8">
          <h2 className="font-display text-[23px] font-medium text-[#123B32]">Explicit Non-Goals &amp; Boundaries</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-[#16845B]">
            <li>Does not log into NYSC portal accounts or collect passwords, OTPs, BVN, NIN, or bank PINs.</li>
            <li>Does not submit official complaints, relocation applications, or forms on behalf of users.</li>
            <li>Does not guarantee mobilisation dates, posting outcomes, allowance disbursement dates, or approvals.</li>
            <li>Does not replace official legal, medical, disciplinary, or emergency-response authorities.</li>
            <li>Does not initiate unsolicited outbound telephone calls.</li>
          </ul>
        </section>

        <section className="border-t border-[#E2E8E3] pt-8">
          <h2 className="font-display text-[23px] font-medium text-[#123B32]">Data Minimisation &amp; Voice Consent</h2>
          <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#202B28]">
                <ShieldCheck className="h-4 w-4 text-[#16845B]" />
                Zero Audio Retention by Default
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#718078]">
                Browser voice clips and simulated calls are transmitted strictly for immediate transcription
                and are discarded after processing. Telephone calls play an explicit AI disclosure greeting
                before accepting speech.
              </p>
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#202B28]">
                <ShieldCheck className="h-4 w-4 text-[#16845B]" />
                Anonymised Operational Metrics
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#718078]">
                Only aggregate operational counters (channel used, latency, abstention outcome, retrieval
                hit rate, and error count) are kept to monitor reliability—never user transcripts or secrets.
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-[#E2E8E3] pt-8">
          <h2 className="font-display text-[23px] font-medium text-[#123B32]">Verified Official Channels</h2>
          <p className="mt-2 text-[14.5px] text-[#718078]">
            Always confirm time-sensitive announcements, deployment letters, and payment notices directly
            through official NYSC resources:
          </p>
          <div className="mt-4 flex flex-wrap gap-6 text-[14px]">
            <a
              href="https://www.nysc.gov.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#16845B] hover:underline"
            >
              https://www.nysc.gov.ng/
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="https://portal.nysc.org.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#16845B] hover:underline"
            >
              https://portal.nysc.org.ng/
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
