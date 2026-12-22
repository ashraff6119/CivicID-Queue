import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { signInWithGoogle, signInWithMicrosoft } from '../lib/firebase';
import { getTranslations } from '../lib/i18n';
import { ADMIN_EMAIL, type CounterId, type LanguageCode } from '../types/queue';

export interface StaffSessionState {
  token: string | null; // null if authenticated solely via Firebase Auth
  username: string;
  displayName: string;
  role: 'admin' | 'agent';
  assignedCounterId: CounterId | null;
  provider: 'credentials' | 'firebase';
}

export const STAFF_ROLE_OPTIONS: {
  username: string;
  label: string;
  assignedCounterId: CounterId | null;
}[] = [
  { username: 'admin', label: 'admin', assignedCounterId: null },
  { username: 'counter1', label: 'counter1', assignedCounterId: 'counter-1' },
  { username: 'counter2', label: 'counter2', assignedCounterId: 'counter-2' },
  { username: 'counter3', label: 'counter3', assignedCounterId: 'counter-3' },
  { username: 'counter4', label: 'counter4', assignedCounterId: 'counter-4' },
  { username: 'counter5', label: 'counter5', assignedCounterId: 'counter-5' },
  { username: 'counter6', label: 'counter6', assignedCounterId: 'counter-6' },
  { username: 'info', label: 'info', assignedCounterId: 'counter-info' },
];

interface StaffLoginPageProps {
  lang: LanguageCode;
  onAuthenticated: (session: StaffSessionState) => void;
  onBackToCitizen: () => void;
}

export function StaffLoginPage({ lang, onAuthenticated, onBackToCitizen }: StaffLoginPageProps) {
  const t = getTranslations(lang);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/staff/status')
      .then((r) => r.json())
      .then((data: { needsSetup?: boolean }) => {
        if (!active) return;
        setNeedsSetup(Boolean(data.needsSetup));
        if (data.needsSetup) setUsername('admin');
      })
      .catch(() => {
        if (active) setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = needsSetup ? '/api/staff/bootstrap' : '/api/staff/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          needsSetup
            ? { password, displayName: 'Department Admin' }
            : { username, password },
        ),
      });
      const data = (await resp.json()) as {
        error?: string;
        token?: string;
        user?: {
          username: string;
          displayName: string;
          role: 'admin' | 'agent';
          assignedCounterId: CounterId | null;
        };
      };
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || t.errorGeneric);
        if (resp.status === 409) setNeedsSetup(false);
        return;
      }
      onAuthenticated({
        token: data.token,
        username: data.user.username,
        displayName: data.user.displayName,
        role: data.user.role,
        assignedCounterId: data.user.assignedCounterId ?? null,
        provider: 'credentials',
      });
    } catch {
      setError(t.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#0F172A] text-white mx-auto flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {needsSetup ? t.staffSetupTitle : t.staffLoginTitle}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {needsSetup ? t.staffSetupSubtitle : t.staffLoginSubtitle}
          </p>
        </div>

        {checkingStatus ? (
          <p className="text-sm text-center text-slate-500 py-4">{t.loading}</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="staff-username" className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.staffUsernameLabel}
              </label>
              <select
                id="staff-username"
                value={needsSetup ? 'admin' : username}
                disabled={needsSetup}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              >
                {STAFF_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.username} value={opt.username}>
                    {opt.username === 'admin'
                      ? t.adminOptionLabel
                      : opt.username === 'info'
                        ? `info (${t.infoDeskLabel})`
                        : `${opt.username} (${t.counterPrefix} ${opt.username.replace('counter', '')})`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="staff-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.staffPasswordLabel}
              </label>
              <input
                id="staff-password"
                type="password"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {busy ? t.loading : needsSetup ? t.staffCreateAdminBtn : t.staffSignInBtn}
            </button>
          </form>
        )}

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 text-xs text-slate-500 whitespace-nowrap shrink-0">
            {t.staffOrSso}
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setError(null);
              void signInWithGoogle()
                .then((cred) => {
                  const u = cred.user;
                  const isAdm = u.email === ADMIN_EMAIL;
                  onAuthenticated({
                    token: null,
                    username: isAdm ? 'admin' : u.email || u.uid,
                    displayName: u.displayName || u.email || 'Staff Member',
                    role: isAdm ? 'admin' : 'agent',
                    assignedCounterId: null,
                    provider: 'firebase',
                  });
                })
                .catch(() => setError(t.googleSignInError));
            }}
            className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            <span>Google</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null);
              void signInWithMicrosoft()
                .then((cred) => {
                  const u = cred.user;
                  const isAdm = u.email === ADMIN_EMAIL;
                  onAuthenticated({
                    token: null,
                    username: isAdm ? 'admin' : u.email || u.uid,
                    displayName: u.displayName || u.email || 'Staff Member',
                    role: isAdm ? 'admin' : 'agent',
                    assignedCounterId: null,
                    provider: 'firebase',
                  });
                })
                .catch((err) => {
                  const code = (err as { code?: string })?.code || '';
                  setError(
                    code === 'auth/operation-not-allowed'
                      ? t.microsoftNotEnabled
                      : t.microsoftSignInError,
                  );
                });
            }}
            className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
              <rect x="1" y="1" width="9" height="9" fill="#F25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
              <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
              <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
            </svg>
            <span>Microsoft</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onBackToCitizen}
          className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 pt-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.citizenAppLink}</span>
        </button>
      </div>
    </div>
  );
}
