import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ExternalLink,
  MapPin,
  MessageSquare,
  Mic,
  PhoneIncoming,
  ShieldCheck,
} from 'lucide-react';
import { ASSETS } from '../constants/assets';
import type { PublicConfig } from '../types';
import { ParticleCanvas } from './ParticleCanvas';
import { PhoneShowcase } from './PhoneShowcase';

export type AppRoute = 'home' | 'assistant' | 'directions' | 'sources' | 'research' | 'privacy' | 'admin';

interface HomeViewProps {
  config: PublicConfig | null;
  onNavigate: (route: AppRoute, channel?: 'web_text' | 'web_voice' | 'telephone') => void;
}

const HIGHLIGHTS = [
  {
    id: 'grounded',
    title: 'Grounded in public NYSC guidance',
    body: 'Every answer pulls active documents first using hybrid retrieval, flags outdated notices visibly, and attaches official portal links so you can double-check directly.',
  },
  {
    id: 'privacy',
    title: 'Built to protect your personal details',
    body: 'Passwords, OTPs, BVN, NIN, and bank PINs are blocked automatically before reaching any AI model. No user accounts or call recordings are stored by default.',
  },
  {
    id: 'channels',
    title: 'Works across chat, live voice, and calls',
    body: 'Ask by typing, talk naturally in a real-time browser voice call with interruption support, or dial in through our Voicebip and Twilio-ready phone adapters.',
  },
] as const;

const FAQS = [
  {
    num: '01.',
    q: 'Is Naija Corper affiliated with NYSC?',
    a: 'No. Naija Corper is an independent public-information and guidance platform created for prospective, serving, and former corps members. Always verify deadlines, mobilisation lists, and personal status directly on nysc.gov.ng or portal.nysc.org.ng.',
  },
  {
    num: '02.',
    q: 'How accurate are the camp addresses and Naira fares?',
    a: 'All 37 state and FCT orientation camp addresses are mapped using free OpenStreetMap and OSRM routing. Transport cost ranges in Naira are indicative estimates across public buses, private fuel, ride-hailing, and local transfers—confirm any temporary batch camp on your printed Call-Up Letter.',
  },
  {
    num: '03.',
    q: 'Can I speak directly to Naija Corper like a phone call?',
    a: 'Yes. Open Browser Voice or Inbound Call to start a real-time conversation with a ringback tone, instant natural replies, interruption support, and live captions. You can also ask for camp directions by voice and jump straight to the map.',
  },
  {
    num: '04.',
    q: 'What happens if I ask an unrelated non-NYSC question?',
    a: 'Naija Corper stays focused strictly on Nigeria’s NYSC programme, service-year procedures, camp directions, and transport estimates. Off-topic questions are politely redirected back to NYSC guidance.',
  },
  {
    num: '05.',
    q: 'Can Naija Corper check my portal or submit relocation for me?',
    a: 'No. For your safety, Naija Corper never logs into personal accounts, accepts passwords, or files official complaints. It guides you through the exact steps to follow on portal.nysc.org.ng or with your LGI and State Secretariat.',
  },
] as const;

export function HomeView({ config, onNavigate }: HomeViewProps) {
  const [openHighlight, setOpenHighlight] = useState<string>('grounded');
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <div className="relative bg-[#F7F8F5]">
      {/* 1. Modern Aurora Hero with Auto-Playing Phone App Showcase */}
      <section className="naija-hero-aurora relative overflow-hidden border-b border-[#E0EBE4]">
        <ParticleCanvas variant="light" density={34} />
        <div className="relative mx-auto max-w-[1240px] px-5 pt-12 pb-16 sm:px-8 md:pt-16 md:pb-20 lg:px-10 lg:pt-18 lg:pb-22">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy Column */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="animate-rise-in mb-5 inline-flex items-center gap-2.5 text-[13px] text-[#53665D]">
                <span className="font-semibold text-[#123B32]">Independent NYSC Guide</span>
                <span aria-hidden="true" className="text-[#B7C7BE]">·</span>
                <span>Not affiliated with NYSC</span>
              </div>

              <h1 className="animate-rise-delay-1 font-display text-[clamp(2.35rem,4.6vw,4.1rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#123B32]">
                Service year made clear,
                <br className="hidden sm:block" /> guided in real time.
              </h1>

              <p className="animate-rise-delay-2 mt-5 max-w-[49ch] text-[16px] leading-[1.68] text-[#43564D]">
                Ask anything about registration, camp, clearance, CDS, PPA issues, relocation, or
                certificates by chat, live voice, or call—and map your route to any of Nigeria’s 37
                orientation camps with estimated Naira fares.
              </p>

              <div className="animate-rise-delay-3 mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('assistant', 'web_text')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#123B32] px-6 py-3.5 text-[14px] font-medium text-white transition-all duration-200 hover:bg-[#16845B] active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Assistant
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('directions')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C6D5CC] bg-white px-5 py-3.5 text-[14px] font-medium text-[#123B32] transition-all duration-200 hover:border-[#16845B] hover:text-[#16845B] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Camp Directions
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Trust Strip with Overlapping Real Photos */}
              <div className="animate-rise-delay-3 mt-10 flex items-center gap-4">
                <div className="flex -space-x-2.5 shrink-0">
                  <img
                    src={ASSETS.voicePortrait}
                    alt="Nigerian youth corps member on a call"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full border-2 border-white object-cover object-top"
                  />
                  <img
                    src={ASSETS.courtyardGroup}
                    alt="Nigerian corps member using a smartphone"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full border-2 border-white object-cover object-top"
                  />
                  <img
                    src={ASSETS.cdsWorkshop}
                    alt="Corps members collaborating together"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full border-2 border-white object-cover object-center"
                  />
                </div>
                <div>
                  <p className="font-display text-[17px] font-bold leading-tight text-[#123B32] tabular-nums">
                    37 Camps Mapped
                  </p>
                  <p className="text-[12.5px] text-[#60736A]">
                    Covering all 36 states &amp; FCT Abuja
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Auto-Playing Modern Smartphone Product Demo */}
            <div className="animate-rise-delay-2 lg:col-span-6">
              <PhoneShowcase
                onSelectFeature={(target) => {
                  if (target === 'directions') onNavigate('directions');
                  else if (target === 'assistant_voice') onNavigate('assistant', 'web_voice');
                  else onNavigate('assistant', 'web_text');
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Clean Platform & Source Trust Strip (Notched Container Rhythm) */}
      <section className="border-b border-[#E4EBE6] bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-7 sm:px-8 lg:px-10">
          <div className="grid grid-cols-2 items-center gap-x-6 gap-y-4 text-center sm:grid-cols-3 lg:grid-cols-6">
            {[
              'nysc.gov.ng',
              'portal.nysc.org.ng',
              'OpenStreetMap',
              'OSRM Routing',
              'Voicebip Ready',
              'Twilio Ready',
            ].map((item) => (
              <span
                key={item}
                className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-[#4C6057]"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Centered Headline + Responsive 3-Column Feature Cards (Featured Glow Center) */}
      <section className="mx-auto max-w-[1240px] px-5 py-18 sm:px-8 md:py-22 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-[clamp(1.85rem,3.3vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#123B32]">
            Everything you need to navigate national service
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[#62756C]">
            One shared guide built for Nigerian corps members across web, mobile, live voice, and phone calls.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {/* Card 1 */}
          <button
            type="button"
            onClick={() => onNavigate('assistant', 'web_voice')}
            className="civic-card-hover group flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#E4EBE6] bg-white p-6 text-left sm:p-7 cursor-pointer"
          >
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#F0F7F3] text-[#16845B]">
                <Mic className="h-5 w-5" />
              </div>
              <h3 className="mt-7 font-display text-[21px] font-bold leading-snug text-[#123B32]">
                Real-time voice &amp; calls
              </h3>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#62756C]">
                Talk immediately like a human call with ringback audio, live captions, interruption
                support, and spoken camp addresses with Naira fare estimates.
              </p>
            </div>
            <span className="mt-7 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#16845B]">
              Try live voice
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* Card 2 (Featured Soft Emerald Mesh Highlight matching screenshot) */}
          <button
            type="button"
            onClick={() => onNavigate('directions')}
            className="civic-card-hover naija-card-featured group flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#C6E2D3] p-6 text-left sm:p-7 cursor-pointer"
          >
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#16845B] shadow-xs">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="mt-7 font-display text-[21px] font-bold leading-snug text-[#123B32]">
                Camp directions &amp; fares
              </h3>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#4E645A]">
                Pick any of Nigeria’s 37 NYSC camps, enter your starting address or use live GPS, see
                the driving line on a free map, and view Naira transport ranges.
              </p>
            </div>
            <span className="mt-7 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#123B32]">
              Open directions map
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* Card 3 */}
          <button
            type="button"
            onClick={() => onNavigate('assistant', 'web_text')}
            className="civic-card-hover group flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#E4EBE6] bg-white p-6 text-left sm:col-span-2 lg:col-span-1 sm:p-7 cursor-pointer"
          >
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#FBF6E8] text-[#946200]">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h3 className="mt-7 font-display text-[21px] font-bold leading-snug text-[#123B32]">
                Cited text assistant
              </h3>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#62756C]">
                Get clean, plain-text answers with zero clutter, inline source citations, freshness
                alerts, and strict focus on NYSC guidance only.
              </p>
            </div>
            <span className="mt-7 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#16845B]">
              Start chatting
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      </section>

      {/* 4. Accordion + Visual Readiness Card (mirroring top-right panel of reference) */}
      <section className="border-y border-[#E4EBE6] bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-18 sm:px-8 md:py-22 lg:px-10">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Accordion */}
            <div className="lg:col-span-6">
              <h2 className="font-display text-[clamp(1.8rem,3vw,2.55rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#123B32]">
                Designed around reliable, transparent NYSC guidance
              </h2>

              <div className="mt-8 divide-y divide-[#E4EBE6] border-y border-[#E4EBE6]">
                {HIGHLIGHTS.map((item) => {
                  const isOpen = openHighlight === item.id;
                  return (
                    <div key={item.id} className="py-5">
                      <button
                        type="button"
                        onClick={() => setOpenHighlight(item.id)}
                        className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                      >
                        <span className={`font-display text-[17px] font-semibold ${isOpen ? 'text-[#123B32]' : 'text-[#4C6057]'}`}>
                          {item.title}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#62756C] transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#16845B]' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="animate-fade-soft mt-3 max-w-[54ch] text-[14.5px] leading-relaxed text-[#62756C]">
                          {item.body}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('sources')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C6D5CC] bg-white px-4 py-2.5 text-[13.5px] font-medium text-[#123B32] transition-colors hover:border-[#16845B] hover:text-[#16845B] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Browse Sources
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('research')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F0F7F3] px-4 py-2.5 text-[13.5px] font-medium text-[#16845B] transition-colors hover:bg-[#E1F0E8] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Benchmark Lab
                </button>
              </div>
            </div>

            {/* Right Clean Analytics / Knowledge Visual Card */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-[#E2ECE6] bg-gradient-to-br from-[#F4FAF6] via-white to-[#FCF9F0] p-6 sm:p-8">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
                  {/* Semi-Circular Coverage Arc */}
                  <div className="flex flex-col items-center rounded-2xl border border-[#E4EBE6] bg-white p-5 sm:col-span-5">
                    <svg viewBox="0 0 140 86" className="h-[86px] w-[140px]" aria-hidden="true">
                      <path
                        d="M16 74 A54 54 0 0 1 124 74"
                        fill="none"
                        stroke="#E7EFEA"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 74 A54 54 0 0 1 108 32"
                        fill="none"
                        stroke="#16845B"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      <path
                        d="M108 32 A54 54 0 0 1 124 74"
                        fill="none"
                        stroke="#E6B84A"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                    </svg>
                    <p className="-mt-6 font-mono text-[26px] font-semibold text-[#123B32] tabular-nums">
                      37
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#62756C]">Camp States Covered</p>
                  </div>

                  {/* Real Grounded Mini Metrics */}
                  <div className="space-y-4 sm:col-span-7">
                    <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
                      <div className="flex items-center justify-between text-[12.5px] text-[#62756C]">
                        <span>Indexed Guidance Docs</span>
                        <span className="font-mono font-semibold text-[#16845B] tabular-nums">
                          {config ? config.documentCount : 13}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EDF3EF]">
                        <div className="h-full w-4/5 rounded-full bg-[#16845B]" />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
                      <div className="flex items-center justify-between text-[12.5px] text-[#62756C]">
                        <span>Retrieval Passages</span>
                        <span className="font-mono font-semibold text-[#123B32] tabular-nums">
                          {config ? config.chunkCount : 36}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EDF3EF]">
                        <div className="h-full w-[92%] rounded-full bg-[#123B32]" />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 px-1 text-[12.5px] text-[#52655C]">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#16845B]" />
                      <span>
                        Active telephony:{' '}
                        <span className="font-semibold uppercase text-[#123B32]">
                          {config?.activeTelephonyProvider ?? 'mock'}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Real Campus Documentary Photograph */}
                <div className="mt-6 overflow-hidden rounded-2xl border border-[#E4EBE6]">
                  <img
                    src={ASSETS.heroCorps}
                    alt="Nigerian youth corps members walking outside sunlit civic architecture"
                    referrerPolicy="no-referrer"
                    className="h-[190px] w-full object-cover object-center sm:h-[220px]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Stats Column + Candid Corps Member Portrait (mirroring middle-right panel of reference) */}
      <section className="mx-auto max-w-[1240px] px-5 py-18 sm:px-8 md:py-22 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1 lg:gap-9">
            <div>
              <p className="text-[13px] font-medium text-[#62756C]">Mapped Orientation Camps</p>
              <p className="mt-1 font-display text-[clamp(2.2rem,3.6vw,3.1rem)] font-bold leading-none text-[#123B32] tabular-nums">
                37
              </p>
              <p className="mt-2 max-w-[28ch] text-[13.5px] leading-relaxed text-[#718078]">
                Verified addresses covering every Nigerian state and the Federal Capital Territory.
              </p>
            </div>
            <div>
              <p className="text-[13px] font-medium text-[#62756C]">Unified Assistance Channels</p>
              <p className="mt-1 font-display text-[clamp(2.2rem,3.6vw,3.1rem)] font-bold leading-none text-[#123B32] tabular-nums">
                3
              </p>
              <p className="mt-2 max-w-[28ch] text-[13.5px] leading-relaxed text-[#718078]">
                Text chat, live browser voice, and Voicebip/Twilio-ready telephone calls sharing one core.
              </p>
            </div>
            <div>
              <p className="text-[13px] font-medium text-[#62756C]">Passwords &amp; Audio Retained</p>
              <p className="mt-1 font-display text-[clamp(2.2rem,3.6vw,3.1rem)] font-bold leading-none text-[#123B32] tabular-nums">
                0
              </p>
              <p className="mt-2 max-w-[28ch] text-[13.5px] leading-relaxed text-[#718078]">
                Sensitive credentials are blocked automatically and voice audio is discarded after processing.
              </p>
            </div>
          </div>

          <div className="relative lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-[#E4EBE6] bg-[#EDF3EF]">
              <img
                src={ASSETS.courtyardGroup}
                alt="Nigerian youth corps member checking directions and guidance on his smartphone outdoors"
                referrerPolicy="no-referrer"
                className="h-[360px] w-full object-cover object-top sm:h-[440px] lg:h-[480px]"
              />
              {/* Compact Floating Action Card matching reference */}
              <div className="absolute bottom-4 right-4 left-4 sm:left-auto sm:w-[270px] rounded-2xl border border-white/60 bg-white/95 p-4 shadow-[0_22px_45px_-20px_rgba(18,59,50,0.35)] backdrop-blur-md">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#123B32]">Camp Travel Ready</span>
                  <PhoneIncoming className="h-4 w-4 text-[#16845B]" />
                </div>
                <p className="mt-1.5 text-[12.5px] leading-snug text-[#5C6F66]">
                  Ask by voice or text for any state camp address, road distance, and estimated Naira fare.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant', 'telephone')}
                  className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#16845B] hover:underline cursor-pointer"
                >
                  Test inbound call
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Candid Collaboration Photo + Numbered FAQ Accordion (mirroring bottom-right panel of reference) */}
      <section className="border-t border-[#E4EBE6] bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-18 sm:px-8 md:py-22 lg:px-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="max-w-lg font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#123B32]">
              Common questions from corps members
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('assistant', 'web_text')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#C6D5CC] bg-white px-4 py-2.5 text-[13px] font-medium text-[#123B32] transition-colors hover:border-[#16845B] hover:text-[#16845B] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              Ask your question
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-12 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            {/* Left Real Documentary Photo */}
            <div className="relative overflow-hidden rounded-3xl border border-[#E4EBE6] bg-[#EDF3EF] lg:col-span-5">
              <img
                src={ASSETS.cdsWorkshop}
                alt="Three young Nigerian corps members reviewing a smartphone map and notes together"
                referrerPolicy="no-referrer"
                className="h-[280px] w-full object-cover sm:h-[360px]"
              />
              <div className="border-t border-[#E4EBE6] bg-[#F7FAF8] px-5 py-4">
                <p className="text-[12.5px] font-medium text-[#123B32]">Official Verification Links</p>
                <div className="mt-2 flex flex-wrap gap-4 text-[12.5px]">
                  <a
                    href="https://www.nysc.gov.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#16845B] hover:underline"
                  >
                    nysc.gov.ng
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href="https://portal.nysc.org.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#16845B] hover:underline"
                  >
                    portal.nysc.org.ng
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>

            {/* Right Numbered FAQ List */}
            <div className="divide-y divide-[#E4EBE6] border-y border-[#E4EBE6] lg:col-span-7">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.num} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex w-full items-start gap-4 text-left cursor-pointer"
                    >
                      <span className="font-mono text-[13px] font-semibold text-[#16845B] tabular-nums pt-0.5 shrink-0">
                        {item.num}
                      </span>
                      <span className="flex-1 font-display text-[16px] font-semibold leading-snug text-[#123B32]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`mt-1 h-4 w-4 shrink-0 text-[#62756C] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#16845B]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="animate-fade-soft mt-3 pl-9 text-[14.5px] leading-relaxed text-[#62756C]">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
