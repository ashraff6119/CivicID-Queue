import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { LayoutGrid, Monitor, Ticket, UserCog } from 'lucide-react';
import { AgentWorkstation } from './components/AgentWorkstation';
import { CitizenPortal } from './components/CitizenPortal';
import { CountersBoard } from './components/CountersBoard';
import { DisplayScreen } from './components/DisplayScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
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

function AppShell() {
  const [view, setView] = useState<AppView>('citizen');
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

  const [counters, setCounters] = useState<Counter[]>([]);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [queueState, setQueueState] = useState<QueueState | null>(null);
  const [settings, setSettings] = useState<DepartmentSettings>(DEFAULT_SETTINGS);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);
  const [cancelRequests, setCancelRequests] = useState<CancelRequest[]>([]);

  const t = getTranslations(lang);
  const langMeta = getLanguageMeta(lang);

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
    });
    return unsub;
  }, []);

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

  const navItems: { key: AppView; label: string; icon: typeof Ticket }[] = [
    { key: 'citizen', label: t.navCitizen, icon: Ticket },
    { key: 'counters', label: t.navCounters, icon: LayoutGrid },
    { key: 'agent', label: t.navAgent, icon: UserCog },
    { key: 'display', label: t.navDisplay, icon: Monitor },
  ];

  return (
    <div
      dir={langMeta.dir}
      className={`min-h-screen flex flex-col ${
        view === 'display' ? 'bg-[#0B1220]' : 'bg-[#F6F8FA]'
      } pb-16 md:pb-0`}
    >
      {/* Top Bar Contract: 3 zones (Wordmark — 4 text links — 1 primary utility control) */}
      <header
        className={`sticky top-0 z-30 h-14 md:h-16 border-b px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8 ${
          view === 'display'
            ? 'bg-[#0B1220]/95 border-white/10 text-white backdrop-blur-md'
            : 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-md'
        }`}
      >
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setView('citizen')}
          className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
        >
          {t.brandName}
        </button>

        {/* Zone 2: 4 clean single-line text nav links (desktop) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? view === 'display'
                      ? 'border-amber-400 text-white'
                      : 'border-[#1D4ED8] text-[#1D4ED8]'
                    : view === 'display'
                      ? 'border-transparent text-slate-300 hover:text-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language selector */}
        <select
          aria-label="Language"
          value={lang}
          onChange={(e) => setLang(e.target.value as LanguageCode)}
          className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold shrink-0 focus:outline-none focus:ring-2 ${
            view === 'display'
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
        {view === 'counters' && (
          <CountersBoard lang={lang} counters={counters} tokens={tokens} />
        )}
        {view === 'agent' && (
          <AgentWorkstation
            lang={lang}
            user={user}
            authReady={authReady}
            agentProfile={agentProfile}
            counters={counters}
            tokens={tokens}
            cancelRequests={cancelRequests}
            settings={settings}
          />
        )}
        {view === 'display' && (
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

      {/* Mobile Bottom 4-Tab Thumb Bar */}
      <nav
        aria-label="Primary navigation"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t grid grid-cols-4 items-center backdrop-blur-md ${
          view === 'display'
            ? 'bg-[#0B1220]/95 border-white/10 text-slate-300'
            : 'bg-white/95 border-slate-200 text-slate-600'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? view === 'display'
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
