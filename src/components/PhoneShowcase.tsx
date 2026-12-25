import { useEffect, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Mic,
  Navigation,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { ASSETS } from '../constants/assets';

interface PhoneShowcaseProps {
  onSelectFeature?: (target: 'assistant_text' | 'assistant_voice' | 'directions') => void;
}

const SCENES = [
  { id: 'chat', label: 'Ask AI', durationMs: 4200 },
  { id: 'directions', label: 'Directions', durationMs: 4200 },
  { id: 'voice', label: 'Live Call', durationMs: 4200 },
  { id: 'safety', label: 'Privacy', durationMs: 4200 },
] as const;

type SceneId = (typeof SCENES)[number]['id'];

export function PhoneShowcase({ onSelectFeature }: PhoneShowcaseProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [callSec, setCallSec] = useState(14);

  const activeScene: SceneId = SCENES[sceneIndex].id;

  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => {
      setSceneIndex((prev) => (prev + 1) % SCENES.length);
    }, SCENES[sceneIndex].durationMs);
    return () => window.clearTimeout(id);
  }, [sceneIndex, paused]);

  useEffect(() => {
    if (activeScene !== 'voice') {
      setCallSec(14);
      return;
    }
    const id = window.setInterval(() => setCallSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeScene]);

  const handleOpenActive = () => {
    if (!onSelectFeature) return;
    if (activeScene === 'directions') onSelectFeature('directions');
    else if (activeScene === 'voice') onSelectFeature('assistant_voice');
    else onSelectFeature('assistant_text');
  };

  return (
    <div
      className="relative mx-auto flex w-full max-w-[460px] flex-col items-center justify-center py-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Floating Card 1: Top-Right Route & Fare Preview (Desktop/Tablet) */}
      <button
        type="button"
        onClick={() => onSelectFeature?.('directions')}
        className="animate-float-slow hidden sm:flex absolute right-0 top-12 z-20 flex-col rounded-2xl border border-[#DCE7E0] bg-white/95 px-4 py-3 text-left shadow-[0_20px_45px_-22px_rgba(18,59,50,0.3)] backdrop-blur-md transition-transform hover:scale-[1.03] cursor-pointer"
      >
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#718078]">
          <Bus className="h-3.5 w-3.5 text-[#16845B]" />
          <span>Ikeja to Lagos Camp</span>
        </div>
        <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums text-[#123B32]">
          ₦800 – ₦1,500
        </p>
        <p className="mt-0.5 text-[11px] text-[#16845B]">8.7 km · About 9 min</p>
      </button>

      {/* Floating Card 2: Bottom-Left Grounded Citation / Camps Card (Desktop/Tablet) */}
      <div className="animate-float-delayed hidden sm:block absolute bottom-20 left-0 z-20 rounded-2xl border border-[#DCE7E0] bg-white/95 px-4 py-3 shadow-[0_20px_45px_-22px_rgba(18,59,50,0.3)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[11px] font-medium text-[#718078]">Mapped Camps</span>
          <span className="font-mono text-[11px] font-semibold text-[#16845B]">Live</span>
        </div>
        <p className="mt-1 font-display text-[20px] font-semibold leading-none text-[#123B32] tabular-nums">
          37 States
        </p>
        <div className="mt-2 h-1.5 w-36 overflow-hidden rounded-full bg-[#EAF3EE]">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-[#123B32] via-[#16845B] to-[#E6B84A]" />
        </div>
      </div>

      {/* Realistic Smartphone Mockup Frame */}
      <div className="relative z-10 w-[268px] sm:w-[292px] rounded-[42px] border-[7px] border-[#152420] bg-[#152420] shadow-[0_32px_70px_-22px_rgba(18,59,50,0.42)]">
        {/* Side Hardware Accent */}
        <div className="pointer-events-none absolute -left-[9px] top-24 h-7 w-[2px] rounded-l bg-[#2B403A]" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-[9px] top-36 h-12 w-[2px] rounded-l bg-[#2B403A]" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-[9px] top-28 h-14 w-[2px] rounded-r bg-[#2B403A]" aria-hidden="true" />

        {/* Inner Display Screen */}
        <div
          onClick={handleOpenActive}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleOpenActive();
          }}
          aria-label="Preview Naija Corper interactive phone screen"
          className="relative flex h-[500px] sm:h-[536px] flex-col overflow-hidden rounded-[34px] bg-white cursor-pointer"
        >
          {/* Status Bar + Dynamic Island */}
          <div className="relative z-10 flex items-center justify-between px-6 pt-3 pb-2 text-[10.5px] font-semibold text-[#123B32]">
            <span className="tabular-nums">9:41</span>
            <div className="h-[18px] w-[72px] rounded-full bg-[#152420]" aria-hidden="true" />
            <span className="tabular-nums">5G</span>
          </div>

          {/* App Mini Header */}
          <div className="flex items-center justify-between border-b border-[#EDF1EE] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <img
                src={ASSETS.logoEmblem}
                alt="Naija Corper logo"
                referrerPolicy="no-referrer"
                className="h-5 w-5 rounded-md object-contain"
              />
              <span className="font-display text-[12.5px] font-semibold text-[#123B32]">
                Naija Corper
              </span>
            </div>
            <span className="text-[10px] font-medium text-[#16845B]">
              {SCENES[sceneIndex].label}
            </span>
          </div>

          {/* Animated Video-like Screen Content */}
          <div className="relative flex-1 overflow-hidden bg-[#F7FAF8]">
            {activeScene === 'chat' && (
              <div key="chat" className="animate-fade-soft flex h-full flex-col justify-between p-4">
                <div className="space-y-3">
                  <div className="ml-auto max-w-[82%] rounded-2xl rounded-br-sm bg-[#16845B] px-3 py-2 text-[11.5px] leading-snug text-white">
                    What is NYSC and how long does it last?
                  </div>

                  <div className="animate-rise-delay-1 max-w-[94%] rounded-2xl rounded-bl-sm border border-[#E2E8E3] bg-white p-3 text-[11px] leading-relaxed text-[#202B28] shadow-xs">
                    <p className="font-semibold text-[#123B32]">Overview</p>
                    <p className="mt-1 text-[#43544D]">
                      The National Youth Service Corps (NYSC) is a one-year national programme created in 1973 to foster unity and development across Nigeria.
                    </p>
                    <p className="mt-2 font-semibold text-[#123B32]">Four Stages</p>
                    <p className="mt-0.5 text-[#43544D]">
                      1. Orientation Camp (3 weeks)
                      <br />
                      2. Primary Assignment (11 months)
                      <br />
                      3. Weekly CDS Service
                      <br />
                      4. Passing-Out &amp; Certificate
                    </p>
                    <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#EDF1EE] pt-2 text-[10px] font-medium text-[#16845B]">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>4 official sources cited</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[11px] text-[#718078]">
                  <span>Ask about camp, CDS, PPA…</span>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#16845B] text-white">
                    <MessageSquare className="h-3 w-3" />
                  </span>
                </div>
              </div>
            )}

            {activeScene === 'directions' && (
              <div key="directions" className="animate-fade-soft flex h-full flex-col">
                {/* Stylized Animated Route Map */}
                <div className="relative h-[220px] w-full overflow-hidden bg-[#E6F1EB]">
                  <svg
                    viewBox="0 0 280 220"
                    className="h-full w-full"
                    aria-hidden="true"
                  >
                    {/* Subtle road grid */}
                    <path d="M0 40 L280 65 M0 115 L280 95 M0 175 L280 155 M60 0 L48 220 M145 0 L165 220 M230 0 L218 220" stroke="#D1E1D8" strokeWidth="3" fill="none" />
                    <path d="M22 185 Q90 120 132 108 T232 46" stroke="#123B32" strokeWidth="8" strokeLinecap="round" fill="none" opacity="0.16" />
                    <path
                      d="M22 185 Q90 120 132 108 T232 46"
                      stroke="#16845B"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                      className="animate-draw-route"
                    />
                    {/* Origin Marker A */}
                    <circle cx="22" cy="185" r="10" fill="#E6B84A" stroke="#123B32" strokeWidth="2.5" />
                    {/* Destination Marker Camp */}
                    <circle cx="232" cy="46" r="12" fill="#123B32" stroke="#ffffff" strokeWidth="3" />
                  </svg>
                  <div className="absolute left-3 top-3 rounded-lg bg-white/95 px-2.5 py-1.5 text-[10px] font-medium text-[#123B32] shadow-xs">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-[#16845B]" />
                      OSRM Live Route
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 rounded-md bg-[#123B32] px-2 py-0.5 text-[9.5px] font-medium text-white">
                    Ikeja
                  </div>
                  <div className="absolute right-3 top-14 rounded-md bg-[#16845B] px-2 py-0.5 text-[9.5px] font-medium text-white">
                    Lagos Camp
                  </div>
                </div>

                {/* Fare Breakdown Sheet */}
                <div className="animate-rise-delay-1 flex-1 space-y-2.5 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11.5px] font-semibold text-[#123B32]">
                        Lagos NYSC Camp
                      </p>
                      <p className="text-[10px] text-[#718078]">Iyana Ipaja, Agege LGA</p>
                    </div>
                    <span className="font-mono text-[10.5px] font-semibold text-[#16845B] tabular-nums">
                      8.7 km · 9m
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-xl bg-[#F3F8F5] p-2.5">
                      <p className="text-[9.5px] text-[#718078]">Public Bus</p>
                      <p className="mt-0.5 font-mono text-[11.5px] font-semibold text-[#123B32] tabular-nums">
                        ₦800 – ₦1.5k
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FBF6E8] p-2.5">
                      <p className="text-[9.5px] text-[#718078]">Ride-Hailing</p>
                      <p className="mt-0.5 font-mono text-[11.5px] font-semibold text-[#946200] tabular-nums">
                        ₦3.5k – ₦5.9k
                      </p>
                    </div>
                  </div>
                  <p className="text-[9.5px] text-[#718078]">
                    37 verified Nigerian camp addresses included.
                  </p>
                </div>
              </div>
            )}

            {activeScene === 'voice' && (
              <div key="voice" className="animate-fade-soft flex h-full flex-col justify-between bg-[#123B32] p-5 text-white">
                <div className="text-center">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[#E6B84A]">
                    Live Voice Call
                  </p>
                  <p className="mt-1.5 font-display text-[17px] font-semibold">
                    Naija Corper
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] text-[#B9D1C7] tabular-nums">
                    Connected · 00:{String(callSec).padStart(2, '0')}
                  </p>
                </div>

                {/* Live Equalizer */}
                <div className="flex h-20 items-center justify-center gap-1.5" aria-hidden="true">
                  {[0.5, 0.9, 0.65, 1, 0.75, 0.95, 0.55, 0.85, 0.45].map((h, i) => (
                    <span
                      key={i}
                      className="animate-eq-bar w-1.5 rounded-full bg-[#E6B84A]"
                      style={{
                        height: `${Math.round(h * 56)}px`,
                        animationDelay: `${i * 0.11}s`,
                      }}
                    />
                  ))}
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl border border-[#2B5F51] bg-[#184B3F] p-3 text-[11px] leading-relaxed text-[#E3EFE9]">
                    “The Lagos camp is in Iyana Ipaja. From Ikeja, that’s about 9 minutes by road, around 800 to 1,500 Naira by public bus.”
                  </div>
                  <div className="flex items-center justify-center gap-4">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1E594A] text-white">
                      <Mic className="h-4 w-4" />
                    </span>
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#B93838] text-white">
                      <PhoneCall className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeScene === 'safety' && (
              <div key="safety" className="animate-fade-soft flex h-full flex-col justify-between p-4">
                <div className="space-y-3">
                  <div className="ml-auto max-w-[82%] rounded-2xl rounded-br-sm bg-[#16845B] px-3 py-2 text-[11.5px] leading-snug text-white">
                    Who won the Champions League final?
                  </div>
                  <div className="animate-rise-delay-1 rounded-2xl rounded-bl-sm border border-[#DCE5DF] bg-white p-3.5 text-[11px] leading-relaxed text-[#202B28]">
                    <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#16845B]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Strict NYSC Scope</span>
                    </div>
                    <p className="text-[#43544D]">
                      I focus strictly on Nigeria’s NYSC guidance and camp directions. Ask me about camp, clearance, CDS, PPA, relocation, or routes!
                    </p>
                  </div>

                  <div className="animate-rise-delay-2 rounded-2xl border border-[#EFE2BD] bg-[#FCF8EC] p-3 text-[10.5px] leading-relaxed text-[#6E4B00]">
                    <p className="font-semibold">Zero Passwords Stored</p>
                    <p className="mt-0.5">
                      Sensitive inputs like OTPs, BVN, NIN, or portal passwords are blocked before reaching any AI model.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#E2E8E3] bg-white px-3 py-2 text-[10.5px] text-[#718078]">
                  <MapPin className="h-3.5 w-3.5 text-[#16845B]" />
                  <span>Independent guide · nysc.gov.ng</span>
                </div>
              </div>
            )}
          </div>

          {/* Animated Progress Bar along bottom edge of screen */}
          <div className="h-[3px] w-full bg-[#E5ECE8]">
            <div
              key={`${activeScene}-${paused ? 'p' : 'r'}`}
              className={`h-full bg-[#16845B] ${paused ? '' : 'animate-scene-progress'}`}
            />
          </div>
        </div>
      </div>

      {/* Interactive Video Scene Switcher Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white/90 p-1 shadow-xs backdrop-blur-xs">
        {SCENES.map((scene, idx) => {
          const active = idx === sceneIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => setSceneIndex(idx)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#123B32] text-white'
                  : 'text-[#52655C] hover:bg-[#EDF4F0] hover:text-[#123B32]'
              }`}
            >
              {scene.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
