import { ArrowUpRight, ExternalLink, Lock, ShieldCheck, Unlink } from 'lucide-react';
import { ASSETS } from '../constants/assets';
import { ParticleCanvas } from './ParticleCanvas';

const COMMITMENTS = [
  {
    icon: ShieldCheck,
    title: 'Zero Audio Stored',
    detail:
      'Browser voice clips and calls are processed strictly for immediate transcription and discarded right after your reply.',
    featured: false,
  },
  {
    icon: Lock,
    title: 'Zero Passwords Accepted',
    detail:
      'Portal passwords, OTPs, BVN, NIN, and bank PINs are detected and blocked automatically before reaching the assistant.',
    featured: true,
  },
  {
    icon: Unlink,
    title: '100% Independent',
    detail:
      'Operated outside NYSC and the Federal Government of Nigeria, using an original geometric emblem rather than official insignia.',
    featured: false,
  },
];

const NON_GOALS = [
  'Does not log into NYSC portal accounts or collect passwords, OTPs, BVN, NIN, or bank PINs.',
  'Does not submit official complaints, relocation applications, or forms on behalf of users.',
  'Does not guarantee mobilisation dates, posting outcomes, allowance disbursement dates, or approvals.',
  'Does not replace official legal, medical, disciplinary, or emergency-response authorities.',
  'Does not initiate unsolicited outbound telephone calls.',
];

const OFFICIAL_CHANNELS = [
  {
    label: 'Official NYSC Website',
    url: 'https://www.nysc.gov.ng/',
    display: 'www.nysc.gov.ng',
    note: 'Public press releases, mobilisation calendars, and verified state secretariat notices.',
  },
  {
    label: 'NYSC Deployment Portal',
    url: 'https://portal.nysc.org.ng/',
    display: 'portal.nysc.org.ng',
    note: 'Call-up letters, green cards, biometric verification, and official service-year forms.',
  },
];

export function PrivacyView() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F8F5]">
      {/* Centered Trust Manifesto Hero */}
      <section className="naija-aurora-trust relative overflow-hidden border-b border-[#E2E8E3]">
        <ParticleCanvas variant="light" density={32} />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute left-1/4 top-10 h-64 w-64 rounded-full bg-[#16845B]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute right-1/4 bottom-4 h-60 w-60 rounded-full bg-[#E6B84A]/14 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[920px] px-6 pb-14 pt-12 text-center md:px-10 md:pt-16">
          <div className="animate-float-slow mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4E2DA] bg-white shadow-[0_18px_40px_-20px_rgba(18,59,50,0.3)]">
            <img
              src={ASSETS.logoEmblem}
              alt="Naija Corper emblem"
              referrerPolicy="no-referrer"
              className="h-11 w-11 object-contain"
            />
          </div>

          <p className="animate-rise-in mt-6 text-[13px] font-medium text-[#946200]">
            Trust, Privacy &amp; Governance
          </p>
          <h1 className="animate-rise-delay-1 mt-2 font-display text-[clamp(2.25rem,4.4vw,3.4rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-[#123B32]">
            About &amp; Data Protection
          </h1>
          <p className="animate-rise-delay-2 mx-auto mt-4 max-w-[60ch] text-[15.5px] leading-[1.7] text-[#52655C]">
            Naija Corper is an independent public-information and guidance platform built to help
            prospective, serving, and former members of Nigeria's National Youth Service Corps understand
            publicly available guidance. It is <strong className="font-semibold text-[#123B32]">not</strong>{' '}
            operated, endorsed, funded, or affiliated with NYSC or the Federal Government of Nigeria.
          </p>
          <p className="animate-rise-delay-3 mt-4 text-[14px] text-[#66776E]">
            Created by{' '}
            <a
              href="https://johnsonpedia.netlify.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#16845B] hover:underline"
            >
              JohnsonPedia
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1120px] px-6 py-12 md:px-10 md:py-14">
        {/* Three Core Commitments */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {COMMITMENTS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className={`naija-card-motion rounded-3xl border p-7 ${
                  item.featured
                    ? 'naija-card-featured border-[#C9DED3]'
                    : 'border-[#E2E8E3] bg-white'
                }`}
              >
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                    item.featured
                      ? 'bg-[#123B32] text-[#E6B84A]'
                      : 'bg-[#EAF3EE] text-[#16845B]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-5 font-display text-[20px] font-semibold tracking-[-0.02em] text-[#123B32]">
                  {item.title}
                </h2>
                <p className="mt-2 text-[14px] leading-relaxed text-[#52655C]">{item.detail}</p>
              </article>
            );
          })}
        </section>

        {/* Explicit Non-Goals Editorial Manifesto */}
        <section className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-[12.5px] font-medium text-[#946200]">Clear Boundaries</p>
            <h2 className="mt-1.5 font-display text-[28px] font-semibold leading-[1.14] tracking-[-0.025em] text-[#123B32]">
              Explicit Non-Goals &amp; Boundaries
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#66776E]">
              Designed specifically for guidance and route planning, never as an account intermediary or
              official decision maker.
            </p>
          </div>

          <div className="naija-panel-elevated rounded-3xl border border-[#DCE6DF] bg-white p-6 md:p-8 lg:col-span-8">
            <ol className="divide-y divide-[#E6ECE8]">
              {NON_GOALS.map((rule, idx) => (
                <li key={rule} className="flex items-baseline gap-4 py-4 first:pt-1 last:pb-1">
                  <span className="font-mono text-[12.5px] font-medium tabular-nums text-[#16845B] shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <p className="text-[15px] leading-relaxed text-[#2F4136]">{rule}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Data Minimisation Split */}
        <section className="mt-14">
          <div className="mb-6">
            <p className="text-[12.5px] font-medium text-[#946200]">Privacy Architecture</p>
            <h2 className="mt-1 font-display text-[28px] font-semibold tracking-[-0.025em] text-[#123B32]">
              Data Minimisation &amp; Voice Consent
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <article className="naija-surface-soft rounded-3xl border border-[#E2EAE5] p-7">
              <div className="flex items-center gap-2.5 text-[#123B32]">
                <ShieldCheck className="h-5 w-5 text-[#16845B]" />
                <h3 className="font-display text-[19px] font-semibold tracking-[-0.015em]">
                  Zero Audio Retention by Default
                </h3>
              </div>
              <p className="mt-3 text-[14.5px] leading-relaxed text-[#52655C]">
                Browser voice clips and calls are transmitted strictly for immediate transcription and are
                discarded after processing. Telephone calls play a clear automated disclosure greeting before
                accepting speech.
              </p>
            </article>

            <article className="naija-surface-soft rounded-3xl border border-[#E2EAE5] p-7">
              <div className="flex items-center gap-2.5 text-[#123B32]">
                <ShieldCheck className="h-5 w-5 text-[#16845B]" />
                <h3 className="font-display text-[19px] font-semibold tracking-[-0.015em]">
                  Anonymised Operational Metrics
                </h3>
              </div>
              <p className="mt-3 text-[14.5px] leading-relaxed text-[#52655C]">
                Only aggregate operational counters (channel used, latency, abstention outcome, retrieval hit
                rate, and error count) are kept to monitor reliability, never user transcripts or secrets.
              </p>
            </article>
          </div>
        </section>

        {/* Verified Official Channels */}
        <section className="mt-14">
          <div className="mb-6">
            <p className="text-[12.5px] font-medium text-[#946200]">Verify Directly</p>
            <h2 className="mt-1 font-display text-[28px] font-semibold tracking-[-0.025em] text-[#123B32]">
              Official NYSC Channels
            </h2>
            <p className="mt-1.5 max-w-[60ch] text-[14.5px] text-[#66776E]">
              Always confirm time-sensitive announcements, deployment letters, and payment notices directly
              through official NYSC resources.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {OFFICIAL_CHANNELS.map((ch) => (
              <a
                key={ch.url}
                href={ch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="naija-card-motion group flex items-start justify-between gap-4 rounded-3xl border border-[#E2E8E3] bg-white p-7"
              >
                <div>
                  <p className="font-mono text-[12px] text-[#16845B]">{ch.display}</p>
                  <h3 className="mt-1.5 font-display text-[20px] font-semibold tracking-[-0.02em] text-[#123B32]">
                    {ch.label}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#52655C]">{ch.note}</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF3EE] text-[#123B32] transition-colors group-hover:bg-[#123B32] group-hover:text-white">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
