import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Menu, X } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AssistantView } from './components/AssistantView';
import { DirectionsView } from './components/DirectionsView';
import { type AppRoute, HomeView } from './components/HomeView';
import { PrivacyView } from './components/PrivacyView';
import { ResearchView } from './components/ResearchView';
import { SourcesView } from './components/SourcesView';
import { SupportModal } from './components/SupportModal';
import { ASSETS } from './constants/assets';
import { api } from './services/api';
import type { Channel, PublicConfig, SupportAccountConfig } from './types';

const NAV_ITEMS: Array<{ id: AppRoute; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'directions', label: 'Directions' },
  { id: 'sources', label: 'Sources' },
  { id: 'research', label: 'Research' },
  { id: 'privacy', label: 'Privacy' },
];

const ROUTE_TO_PATH: Record<AppRoute, string> = {
  home: '/',
  assistant: '/assistant',
  directions: '/directions',
  sources: '/sources',
  research: '/research',
  privacy: '/privacy',
  admin: '/admin',
};

function getRouteFromPath(pathname: string): AppRoute {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/admin' || normalized.startsWith('/admin/')) return 'admin';
  if (normalized === '/assistant') return 'assistant';
  if (normalized === '/directions' || normalized.startsWith('/directions/')) return 'directions';
  if (normalized === '/sources') return 'sources';
  if (normalized === '/research') return 'research';
  if (normalized === '/privacy') return 'privacy';
  return 'home';
}

function getDirectionParamsFromSearch(search: string): { campId?: string; originQuery?: string } {
  const params = new URLSearchParams(search);
  const campId = params.get('camp') || undefined;
  const originQuery = params.get('origin') || undefined;
  return { campId, originQuery };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? getRouteFromPath(window.location.pathname) : 'home'
  );
  const [directionCampId, setDirectionCampId] = useState<string | undefined>(() =>
    typeof window !== 'undefined' ? getDirectionParamsFromSearch(window.location.search).campId : undefined
  );
  const [directionOriginQuery, setDirectionOriginQuery] = useState<string | undefined>(() =>
    typeof window !== 'undefined' ? getDirectionParamsFromSearch(window.location.search).originQuery : undefined
  );
  const [initialChannel, setInitialChannel] = useState<Channel>('web_text');
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [supportAccount, setSupportAccount] = useState<SupportAccountConfig | null>(null);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const hasAutoShownSupportRef = useRef(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(getRouteFromPath(window.location.pathname));
      const { campId, originQuery } = getDirectionParamsFromSearch(window.location.search);
      setDirectionCampId(campId);
      setDirectionOriginQuery(originQuery);
      setMobileMenuOpen(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    api
      .getPublicConfig()
      .then((loaded) => {
        setConfig(loaded);
        if (loaded.supportAccount) {
          setSupportAccount(loaded.supportAccount);
          if (
            loaded.supportAccount.enabled &&
            !hasAutoShownSupportRef.current &&
            getRouteFromPath(window.location.pathname) !== 'admin'
          ) {
            hasAutoShownSupportRef.current = true;
            setSupportModalOpen(true);
          }
        }
      })
      .catch(() => {
        // Keep app usable even if config request retries
      });
  }, []);

  const navigate = (nextRoute: AppRoute, channel?: Channel) => {
    if (channel) setInitialChannel(channel);
    const targetPath = ROUTE_TO_PATH[nextRoute];
    if (window.location.pathname !== targetPath || window.location.search) {
      window.history.pushState({}, '', targetPath);
    }
    if (nextRoute === 'directions') {
      setDirectionCampId(undefined);
      setDirectionOriginQuery(undefined);
    }
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToDirections = (opts?: { campId?: string; originQuery?: string }) => {
    setDirectionCampId(opts?.campId);
    setDirectionOriginQuery(opts?.originQuery);
    const params = new URLSearchParams();
    if (opts?.campId) params.set('camp', opts.campId);
    if (opts?.originQuery) params.set('origin', opts.originQuery);
    const qs = params.toString();
    const targetUrl = qs ? `/directions?${qs}` : '/directions';
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    setRoute('directions');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F7F8F5] text-[#202B28]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8E3] bg-[#F7F8F5]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6 md:px-10">
          {/* Zone 1: New logo mark + clean single-line wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={ASSETS.logoEmblem}
              alt="Naija Corper logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg border border-[#123B32]/12 bg-white object-contain p-0.5"
            />
            <span className="font-display text-[19px] font-bold tracking-[-0.025em] text-[#123B32]">
              Naija Corper
            </span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative py-1 text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#123B32]' : 'text-[#718078] hover:text-[#202B28]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#16845B]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('assistant', 'web_text')}
              className="hidden rounded-lg bg-[#16845B] px-4 py-2 text-[13px] font-medium text-[#F7F8F5] transition-colors hover:bg-[#123B32] whitespace-nowrap shrink-0 sm:inline-flex cursor-pointer"
            >
              Open Assistant
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#C8D1C4] text-[#123B32] md:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E2E8E3] bg-white px-6 py-4 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`rounded-lg px-3 py-2.5 text-left text-[15px] font-medium ${
                    route === item.id ? 'bg-[#EDF2EE] text-[#16845B]' : 'text-[#2F4136]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => navigate('assistant', 'web_text')}
                className="mt-2 rounded-lg bg-[#16845B] px-4 py-3 text-center text-[14px] font-medium text-white"
              >
                Open Assistant
              </button>
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {route === 'home' && <HomeView config={config} onNavigate={navigate} />}
        {route === 'assistant' && (
          <AssistantView
            config={config}
            initialChannel={initialChannel}
            onNavigateToDirections={navigateToDirections}
          />
        )}
        {route === 'directions' && (
          <DirectionsView
            initialCampId={directionCampId}
            initialOriginQuery={directionOriginQuery}
          />
        )}
        {route === 'sources' && <SourcesView />}
        {route === 'research' && <ResearchView />}
        {route === 'privacy' && <PrivacyView />}
        {route === 'admin' && (
          <AdminView
            onSupportAccountUpdated={(updated) => {
              setSupportAccount(updated);
              setConfig((prev) => (prev ? { ...prev, supportAccount: updated } : prev));
            }}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-auto border-t border-[#E2E8E3] bg-[#EAF3EE]">
        <div className="mx-auto max-w-[1240px] px-6 py-10 md:px-10">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
            <div className="max-w-lg">
              <div className="inline-flex items-center gap-2.5">
                <img
                  src={ASSETS.logoEmblem}
                  alt="Naija Corper logo"
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-md border border-[#123B32]/12 bg-white object-contain p-0.5"
                />
                <p className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#123B32]">Naija Corper</p>
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-[#718078]">
                Independent voice-first information and research platform for Nigeria’s National Youth
                Service Corps. Not affiliated with, endorsed by, or operated by NYSC. Always verify
                official deadlines, mobilisation lists, and personal status directly on official portals.
              </p>
            </div>

            <div className="flex flex-wrap gap-x-8 gap-y-3 text-[13px] text-[#35463C]">
              <button onClick={() => navigate('assistant', 'web_text')} className="hover:text-[#16845B] cursor-pointer">
                Assistant
              </button>
              <button onClick={() => navigate('directions')} className="hover:text-[#16845B] cursor-pointer">
                Directions
              </button>
              <button onClick={() => navigate('sources')} className="hover:text-[#16845B] cursor-pointer">
                Sources
              </button>
              <button onClick={() => navigate('research')} className="hover:text-[#16845B] cursor-pointer">
                Research
              </button>
              <button onClick={() => navigate('privacy')} className="hover:text-[#16845B] cursor-pointer">
                Privacy
              </button>
              {supportAccount && (
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(true)}
                  className="font-medium text-[#16845B] hover:text-[#123B32] cursor-pointer"
                >
                  Support Project
                </button>
              )}
              <a
                href="https://www.nysc.gov.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#16845B]"
              >
                nysc.gov.ng
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://portal.nysc.org.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#16845B]"
              >
                portal.nysc.org.ng
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t border-[#D3DAD0] pt-5 text-[12px] text-[#718078] sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 Naija Corper · Independent public-information project</p>
            <p>
              Created by{' '}
              <a
                href="https://johnsonpedia.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#123B32] underline-offset-4 transition-colors hover:text-[#16845B] hover:underline"
              >
                JohnsonPedia
                <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        </div>
      </footer>

      {supportAccount && (
        <SupportModal
          open={supportModalOpen}
          account={supportAccount}
          onClose={() => setSupportModalOpen(false)}
        />
      )}
    </div>
  );
}
