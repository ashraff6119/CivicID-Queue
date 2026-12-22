import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { UserCheck } from 'lucide-react';
import { signInWithGoogle, signInWithMicrosoft } from '../lib/firebase';
import { getTranslations } from '../lib/i18n';
import { ADMIN_EMAIL, type AgentProfile, type Counter, type LanguageCode, type Token } from '../types/queue';
import { CounterControlsGrid } from './CounterControlsGrid';
import type { StaffSessionState } from './StaffLoginPage';

interface CountersBoardProps {
  lang: LanguageCode;
  user: User | null;
  staffSession: StaffSessionState | null;
  agentProfile: AgentProfile | null;
  counters: Counter[];
  tokens: Token[];
}

export function CountersBoard({
  lang,
  user,
  staffSession,
  agentProfile,
  counters,
  tokens,
}: CountersBoardProps) {
  const t = getTranslations(lang);
  const [highlightAuth, setHighlightAuth] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  const isAdmin = Boolean(
    staffSession?.role === 'admin' ||
      (user && user.emailVerified && (user.email === ADMIN_EMAIL || agentProfile?.role === 'admin')),
  );
  const allowedCounterId = isAdmin
    ? null
    : staffSession?.assignedCounterId ?? agentProfile?.assignedCounterId ?? null;

  const nextIssuing = useMemo(
    () =>
      tokens
        .filter((tok) => tok.serviceType === 'issuing' && tok.status === 'waiting')
        .sort((a, b) => {
          if (a.priority !== b.priority) return a.priority ? -1 : 1;
          return a.sequence - b.sequence;
        })
        .slice(0, 8),
    [tokens],
  );

  const nextInfo = useMemo(
    () =>
      tokens
        .filter((tok) => tok.serviceType === 'info' && tok.status === 'waiting')
        .sort((a, b) => {
          if (a.priority !== b.priority) return a.priority ? -1 : 1;
          return a.sequence - b.sequence;
        })
        .slice(0, 6),
    [tokens],
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{t.countersTitle}</h1>
        <p className="text-sm sm:text-base text-slate-600">{t.countersSubtitle}</p>
      </div>

      {!user && (
        <section
          className={`bg-white border rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
            highlightAuth ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-slate-900">{t.connectFirebaseTitle}</h2>
              <p className="text-xs text-slate-600 max-w-xl">{t.connectToControlNotice}</p>
              {signInError && (
                <p role="alert" className="text-xs text-red-700 pt-1">{signInError}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                void signInWithGoogle().catch(() => setSignInError(t.googleSignInError));
              }}
              className="min-h-[40px] px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap"
            >
              {t.signInGoogle}
            </button>
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                void signInWithMicrosoft().catch((err) => {
                  const code = (err as { code?: string })?.code || '';
                  setSignInError(
                    code === 'auth/operation-not-allowed'
                      ? t.microsoftNotEnabled
                      : t.microsoftSignInError,
                  );
                });
              }}
              className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
            >
              Microsoft
            </button>
          </div>
        </section>
      )}

      <CounterControlsGrid
        lang={lang}
        user={user}
        counters={counters}
        tokens={tokens}
        isAdmin={isAdmin}
        allowedCounterId={allowedCounterId}
        onRequireAuth={() => {
          setHighlightAuth(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Next waiting queues */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{t.queueSummaryIssuing}</h3>
            <span className="font-mono tabular-nums text-xs text-slate-500">{nextIssuing.length}</span>
          </div>
          {nextIssuing.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">{t.emptyQueueTitle}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {nextIssuing.map((tok) => (
                <div key={tok.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums font-bold text-slate-900">{tok.tokenNumber}</span>
                    <span className="text-slate-600">{t.reasons[tok.serviceReason].title}</span>
                  </div>
                  {tok.priority && <span className="text-xs font-semibold text-amber-700">{t.priorityShort}</span>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{t.queueSummaryInfo}</h3>
            <span className="font-mono tabular-nums text-xs text-slate-500">{nextInfo.length}</span>
          </div>
          {nextInfo.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">{t.emptyQueueTitle}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {nextInfo.map((tok) => (
                <div key={tok.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums font-bold text-slate-900">{tok.tokenNumber}</span>
                    <span className="text-slate-600">{t.reasons[tok.serviceReason].title}</span>
                  </div>
                  {tok.priority && <span className="text-xs font-semibold text-amber-700">{t.priorityShort}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
