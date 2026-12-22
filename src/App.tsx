import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { LayoutGrid, LogOut, Monitor, Ticket, UserCog } from 'lucide-react';
import { AgentWorkstation } from './components/AgentWorkstation';
import { CitizenPortal } from './components/CitizenPortal';
import { CountersBoard } from './components/CountersBoard';
import { DisplayScreen } from './components/DisplayScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StaffLoginPage, type StaffSessionState } from './components/StaffLoginPage';
import { auth, db, handleFirestoreError, OperationType, signOutUser } from './lib/firebase';
import { getLanguageMeta, getTranslations, LANGUAGES } from './lib/i18n';
import type {
  AgentProfile,
  Announcement,
  AppView,
  CancelRequest,
  Counter,
  DepartmentSettings,
  LanguageCode,
  QueueState,
  Token,
} from './types/queue';

const DEFAULT_SETTINGS: DepartmentSettings = {
  departmentName: 'Identity Card Department',
  branchLocation: 'Main Civic Hall',
  avgIssuingMinutes: 6,
  avgInfoMinutes: 3,
  defaultLanguage: 'en',
  bilingualAnnouncement: true,
};

function resolveViewFromLocation(): AppView {
  if (typeof window === 'undefined') return 'citizen';
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const appParam = params.get('app')?.toLowerCase();

  if (path === '/staff/display' || path === '/display' || appParam === 'display') {
    return 'display';
  }
  if (path === '/staff/counters' || path === '/counters' || appParam === 'counters') {
    return 'counters';
  }
  if (path === '/staff' || path === '/staff/agent' || path === '/agent' || appParam === 'staff' || appParam === 'agent') {
    return 'agent';
  }
  return 'citizen';
}

function getPathForView(view: AppView): string {
  switch (view) {
    case 'counters':
      return '/staff/counters';
    case 'agent':
      return '/staff';
    case 'display':
      return '/staff/display';
    default:
      return '/';
  }
}

function AppShell() {
  const [view, setView] = useState<AppView>(() => resolveViewFromLocation());
  const [lang, setLang] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('civicid_lang') as LanguageCode | null;
      if (saved && ['en', 'ar', 'es', 'fr', 'hi'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffSession, setStaffSession] = useState<StaffSessionState | null>(null);

  const [counters, setCounters] = useState<Counter[]>([]);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [queueState, setQueueState] = useState<QueueState | null>(null);
  const [settings, setSettings] = useState<DepartmentSettings>(DEFAULT_SETTINGS);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);
  const [cancelRequests, setCancelRequests] = useState<CancelRequest[]>([]);

  const isStaffApp = view !== 'citizen';
  const showStaffContent = isStaffApp && Boolean(staffSession);
  const isDarkDisplay = showStaffContent && view === 'display';
  const t = getTranslations(lang);
  const langMeta = getLanguageMeta(lang);

  const navigate = useCallback((nextView: AppView) => {
    setView(nextView);
    if (typeof window !== 'undefined') {
      const targetPath = getPathForView(nextView);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ view: nextView }, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setView(resolveViewFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('civicid_lang', lang);
    } catch {
      // ignore
    }
    document.documentElement.dir = langMeta.dir;
    document.documentElement.lang = lang;
  }, [lang, langMeta.dir]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setStaffSession((prev) => (prev?.provider === 'firebase' ? null : prev));
      }
    });
    return unsub;
  }, []);

  const handleStaffSignOut = useCallback(async () => {
    const tokenToRevoke = staffSession?.token;
    setStaffSession(null);
    if (tokenToRevoke) {
      try {
        await fetch('/api/staff/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // ignore network errors on logout
      }
    }
    if (auth.currentUser) {
      try {
        await signOutUser();
      } catch {
        // ignore
      }
    }
    navigate('agent');
  }, [navigate, staffSession?.token]);

  // Public live queue listeners matching firestore.rules query guards exactly
  useEffect(() => {
    const qCounters = query(
      collection(db, 'counters'),
      where('number', '>=', 1),
      where('number', '<=', 7),
      limit(10),
    );
    const unsubCounters = onSnapshot(
      qCounters,
      (snap) => {
        setCounters(snap.docs.map((d) => d.data() as Counter));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'counters'),
    );

    const qTokens = query(
      collection(db, 'tokens'),
      where('serviceType', 'in', ['issuing', 'info']),
      limit(200),
    );
    const unsubTokens = onSnapshot(
      qTokens,
      (snap) => {
        setTokens(snap.docs.map((d) => d.data() as Token));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tokens'),
    );

    const qAnnouncements = query(
      collection(db, 'announcements'),
      where('counterNumber', '>=', 1),
      where('counterNumber', '<=', 7),
      limit(40),
    );
    const unsubAnnouncements = onSnapshot(
      qAnnouncements,
      (snap) => {
        setAnnouncements(snap.docs.map((d) => d.data() as Announcement));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements'),
    );

    const unsubState = onSnapshot(
      doc(db, 'queueState', 'daily'),
      (snap) => {
        setQueueState(snap.exists() ? (snap.data() as QueueState) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'queueState/daily'),
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'department'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as DepartmentSettings);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/department'),
    );

    return () => {
      unsubCounters();
      unsubTokens();
      unsubAnnouncements();
      unsubState();
      unsubSettings();
    };
  }, []);

  // Authenticated staff listeners
  const uid = user?.uid;
  const emailVerified = user?.emailVerified;
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setAgentProfile(null);
      setCancelRequests([]);
      return;
    }

    const unsubAgent = onSnapshot(
      doc(db, 'agents', uid),
      (snap) => {
        setAgentProfile(snap.exists() ? (snap.data() as AgentProfile) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `agents/${uid}`),
    );

    const unsubCancels = onSnapshot(
      query(collection(db, 'cancelRequests'), limit(100)),
      (snap) => {
        setCancelRequests(snap.docs.map((d) => d.data() as CancelRequest));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cancelRequests'),
    );

    return () => {
      unsubAgent();
      unsubCancels();
    };
  }, [authReady, uid, emailVerified]);

  const staffNavItems: { key: AppView; label: string; icon: typeof Ticket }[] = [
    { key: 'counters', label: t.navCounters, icon: LayoutGrid },
    { key: 'agent', label: t.navAgent, icon: UserCog },
    { key: 'display', label: t.navDisplay, icon: Monitor },
    { key: 'citizen', label: t.citizenAppLink, icon: Ticket },
  ];

  return (
    <div
      dir={langMeta.dir}
      className={`min-h-screen flex flex-col ${
        isDarkDisplay ? 'bg-[#0B1220]' : 'bg-[#F6F8FA]'
      } ${showStaffContent ? 'pb-16 md:pb-0' : ''}`}
    >
      {/* Top Bar: Citizen App and Staff Login show ONLY brand + language; authenticated Staff Portal shows staff navigation */}
      <header
        className={`sticky top-0 z-30 h-14 md:h-16 border-b px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 ${
          isDarkDisplay
            ? 'bg-[#0B1220]/95 border-white/10 text-white backdrop-blur-md'
            : 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-md'
        }`}
      >
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => navigate(isStaffApp ? 'agent' : 'citizen')}
          className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
        >
          {t.brandName}
        </button>

        {/* Zone 2: Staff App navigation ONLY when authenticated */}
        {showStaffContent && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {staffNavItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.key)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? isDarkDisplay
                        ? 'border-amber-400 text-white'
                        : 'border-[#1D4ED8] text-[#1D4ED8]'
                      : isDarkDisplay
                        ? 'border-transparent text-slate-300 hover:text-white'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Language selector + Staff Sign out when authenticated */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as LanguageCode)}
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold shrink-0 focus:outline-none focus:ring-2 ${
              isDarkDisplay
                ? 'bg-[#162033] border-white/15 text-white focus:ring-amber-400/50'
                : 'bg-white border-slate-200 text-slate-800 focus:ring-[#1D4ED8]/30'
            }`}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>

          {showStaffContent && (
            <button
              type="button"
              onClick={() => void handleStaffSignOut()}
              className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isDarkDisplay
                  ? 'border-white/15 text-slate-200 hover:bg-white/10'
                  : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.signOut}</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1">
        {view === 'citizen' && (
          <CitizenPortal
            lang={lang}
            counters={counters}
            tokens={tokens}
            settings={settings}
          />
        )}
        {isStaffApp && !staffSession && (
          <StaffLoginPage
            lang={lang}
            onAuthenticated={(session) => setStaffSession(session)}
            onBackToCitizen={() => navigate('citizen')}
          />
        )}
        {showStaffContent && view === 'counters' && (
          <CountersBoard
            lang={lang}
            user={user}
            staffSession={staffSession}
            agentProfile={agentProfile}
            counters={counters}
            tokens={tokens}
          />
        )}
        {showStaffContent && view === 'agent' && (
          <AgentWorkstation
            lang={lang}
            user={user}
            authReady={authReady}
            staffSession={staffSession}
            onStaffSignOut={handleStaffSignOut}
            agentProfile={agentProfile}
            counters={counters}
            tokens={tokens}
            cancelRequests={cancelRequests}
            settings={settings}
          />
        )}
        {showStaffContent && view === 'display' && (
          <DisplayScreen
            lang={lang}
            onChangeLang={setLang}
            counters={counters}
            tokens={tokens}
            announcements={announcements}
            queueState={queueState}
            settings={settings}
          />
        )}
      </main>

      {/* Quiet footer link on Citizen App connecting to the linked Staff Portal */}
      {!isStaffApp && (
        <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between text-xs text-slate-500">
          <span>
            {settings.departmentName} <span aria-hidden="true">·</span> {settings.branchLocation}
          </span>
          <a
            href="/staff"
            onClick={(e) => {
              e.preventDefault();
              navigate('agent');
            }}
            className="text-slate-500 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {t.staffPortalLink}
          </a>
        </footer>
      )}

      {/* Mobile Bottom Navigation — ONLY inside authenticated Staff Portal */}
      {showStaffContent && (
        <nav
          aria-label="Staff navigation"
          className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t grid grid-cols-4 items-center backdrop-blur-md ${
            isDarkDisplay
              ? 'bg-[#0B1220]/95 border-white/10 text-slate-300'
              : 'bg-white/95 border-slate-200 text-slate-600'
          }`}
        >
          {staffNavItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? isDarkDisplay
                      ? 'text-amber-300'
                      : 'text-[#1D4ED8]'
                    : ''
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
