import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Trash2,
  Undo2,
  UserCheck,
  Volume2,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { signInWithGoogle, signInWithMicrosoft } from '../lib/firebase';
import { CounterControlsGrid } from './CounterControlsGrid';
import { STAFF_ROLE_OPTIONS, type StaffSessionState } from './StaffLoginPage';
import { formatCounterLabel, getTranslations, LANGUAGES } from '../lib/i18n';
import {
  callNextTokenForCounter,
  callTokenToCounter,
  cancelTokenFromQueue,
  completeOrCloseToken,
  initializeDefaultCounters,
  passTokenToQueue,
  saveAgentProfileAndClaimCounter,
  saveDepartmentSettings,
  saveTokenNote,
  skipTokenAtCounter,
  startServingToken,
  transferTokenService,
  updateCounterStatus,
} from '../lib/queueService';
import {
  ADMIN_EMAIL,
  DEFAULT_COUNTERS,
  type AgentProfile,
  type CancelRequest,
  type Counter,
  type CounterId,
  type DepartmentSettings,
  type LanguageCode,
  type Token,
} from '../types/queue';

interface StaffAccountSummary {
  username: string;
  displayName: string;
  role: 'admin' | 'agent';
  assignedCounterId: CounterId | null;
  createdAt: string;
}

const COUNTER_ROLE_LIST = STAFF_ROLE_OPTIONS.filter((o) => o.username !== 'admin');

interface AgentWorkstationProps {
  lang: LanguageCode;
  user: User | null;
  authReady: boolean;
  staffSession: StaffSessionState | null;
  onStaffSignOut: () => void | Promise<void>;
  agentProfile: AgentProfile | null;
  counters: Counter[];
  tokens: Token[];
  cancelRequests: CancelRequest[];
  settings: DepartmentSettings;
}

export function AgentWorkstation({
  lang,
  user,
  authReady,
  staffSession,
  onStaffSignOut,
  agentProfile,
  counters,
  tokens,
  cancelRequests,
  settings,
}: AgentWorkstationProps) {
  const t = getTranslations(lang);
  const isFirebaseAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === ADMIN_EMAIL || agentProfile?.role === 'admin'),
  );
  const isAdmin = isFirebaseAdmin || staffSession?.role === 'admin';
  const canManageStaffAccounts = Boolean(staffSession?.role === 'admin' && staffSession.token);
  const lockedCounterId: CounterId | null = !isAdmin && staffSession?.assignedCounterId
    ? staffSession.assignedCounterId
    : null;
  const effectiveAllowedCounterId: CounterId | null = isAdmin
    ? null
    : staffSession?.assignedCounterId ?? agentProfile?.assignedCounterId ?? null;

  // Profile form state
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [selectedCounterId, setSelectedCounterId] = useState<CounterId>('counter-1');
  const [spokenLangs, setSpokenLangs] = useState<LanguageCode[]>(['en']);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Queue state
  const [queueTab, setQueueTab] = useState<'waiting' | 'hold' | 'done'>('waiting');
  const [serviceFilter, setServiceFilter] = useState<'all' | 'issuing' | 'info'>('all');
  const [managedCounterId, setManagedCounterId] = useState<CounterId | null>(null);
  const [highlightAuth, setHighlightAuth] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  // Admin settings state
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [deptName, setDeptName] = useState(settings.departmentName);
  const [branchLoc, setBranchLoc] = useState(settings.branchLocation);
  const [avgIssuing, setAvgIssuing] = useState(settings.avgIssuingMinutes);
  const [avgInfo, setAvgInfo] = useState(settings.avgInfoMinutes);
  const [bilingual, setBilingual] = useState(settings.bilingualAnnouncement);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  // Staff login accounts management (admin credential sessions only)
  const [staffAccounts, setStaffAccounts] = useState<StaffAccountSummary[]>([]);
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({});
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffNotice, setStaffNotice] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const linkedApps = [
    { key: 'citizen', label: t.citizenAppLink, url: `${origin}/` },
    { key: 'counters', label: t.navCounters, url: `${origin}/staff/counters` },
    { key: 'display', label: t.navDisplay, url: `${origin}/staff/display` },
  ];

  async function handleCopyUrl(key: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPath(key);
      window.setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      // ignore if clipboard blocked
    }
  }

  useEffect(() => {
    if (agentProfile) {
      setDisplayName(agentProfile.displayName);
      setEmployeeId(agentProfile.employeeId);
      setSelectedCounterId(lockedCounterId || agentProfile.assignedCounterId || 'counter-1');
      setSpokenLangs(agentProfile.languages.length > 0 ? agentProfile.languages : ['en']);
    } else if (user) {
      setDisplayName(user.displayName || staffSession?.displayName || '');
      if (lockedCounterId) setSelectedCounterId(lockedCounterId);
      setShowProfileForm(true);
    }
  }, [agentProfile, user, lockedCounterId, staffSession?.displayName]);

  useEffect(() => {
    setDeptName(settings.departmentName);
    setBranchLoc(settings.branchLocation);
    setAvgIssuing(settings.avgIssuingMinutes);
    setAvgInfo(settings.avgInfoMinutes);
    setBilingual(settings.bilingualAnnouncement);
  }, [settings]);

  useEffect(() => {
    if (!canManageStaffAccounts || !staffSession?.token) {
      setStaffAccounts([]);
      return;
    }
    let active = true;
    fetch('/api/staff/users', {
      headers: { Authorization: `Bearer ${staffSession.token}` },
    })
      .then((r) => (r.ok ? r.json() : { users: [] }))
      .then((data: { users?: StaffAccountSummary[] }) => {
        if (active && Array.isArray(data.users)) {
          setStaffAccounts(data.users);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [canManageStaffAccounts, staffSession?.token]);

  async function handleSetCounterPassword(username: string, displayNameValue: string) {
    if (!staffSession?.token) return;
    const pwd = passwordDrafts[username] || '';
    if (pwd.length < 4) {
      setStaffError('Password must be at least 4 characters.');
      return;
    }
    setStaffBusy(true);
    setStaffError(null);
    setStaffNotice(null);
    try {
      const resp = await fetch('/api/staff/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify({
          username,
          displayName: displayNameValue,
          password: pwd,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        user?: {
          username: string;
          displayName: string;
          role: 'admin' | 'agent';
          assignedCounterId: CounterId | null;
        };
      };
      if (!resp.ok || !data.user) {
        setStaffError(data.error || t.errorGeneric);
        return;
      }
      setStaffAccounts((prev) => [
        ...prev.filter((u) => u.username !== data.user!.username),
        { ...data.user!, createdAt: new Date().toISOString() },
      ]);
      setPasswordDrafts((prev) => ({ ...prev, [username]: '' }));
      setStaffNotice(`${data.user.username} · ${t.passwordUpdatedNotice}`);
    } catch {
      setStaffError(t.errorGeneric);
    } finally {
      setStaffBusy(false);
    }
  }

  async function handleDeleteStaffUser(username: string) {
    if (!staffSession?.token) return;
    setStaffBusy(true);
    setStaffError(null);
    setStaffNotice(null);
    try {
      const resp = await fetch(`/api/staff/users/${encodeURIComponent(username)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${staffSession.token}` },
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setStaffError(data.error || t.errorGeneric);
        return;
      }
      setStaffAccounts((prev) => prev.filter((u) => u.username !== username));
    } catch {
      setStaffError(t.errorGeneric);
    } finally {
      setStaffBusy(false);
    }
  }

  const myCounter = useMemo(() => {
    const targetId = isAdmin
      ? managedCounterId || agentProfile?.assignedCounterId || counters[0]?.id
      : effectiveAllowedCounterId;
    if (!targetId) return null;
    return counters.find((c) => c.id === targetId) || null;
  }, [isAdmin, managedCounterId, effectiveAllowedCounterId, agentProfile, counters]);

  const currentTicket = useMemo(() => {
    if (!myCounter?.currentTokenId) return null;
    return tokens.find((tok) => tok.id === myCounter.currentTokenId) || null;
  }, [myCounter, tokens]);

  useEffect(() => {
    setNoteDraft(currentTicket?.notes || '');
    setNoteSaved(false);
  }, [currentTicket?.id, currentTicket?.notes]);

  const cancelMap = useMemo(() => {
    const map = new Map<string, CancelRequest>();
    for (const r of cancelRequests) {
      map.set(r.tokenId, r);
    }
    return map;
  }, [cancelRequests]);

  const waitingTokens = useMemo(() => {
    return tokens
      .filter((tok) => tok.status === 'waiting')
      .filter((tok) => serviceFilter === 'all' || tok.serviceType === serviceFilter)
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority ? -1 : 1;
        return a.sequence - b.sequence;
      });
  }, [tokens, serviceFilter]);

  const holdTokens = useMemo(
    () =>
      tokens
        .filter((tok) => tok.status === 'hold')
        .sort((a, b) => a.sequence - b.sequence),
    [tokens],
  );

  const doneTokens = useMemo(
    () =>
      tokens
        .filter((tok) => ['completed', 'noshow', 'cancelled'].includes(tok.status))
        .sort((a, b) => (b.sequence || 0) - (a.sequence || 0))
        .slice(0, 30),
    [tokens],
  );

  const nextForMyCounter = useMemo(() => {
    if (!myCounter) return null;
    return (
      tokens
        .filter((tok) => tok.serviceType === myCounter.type && tok.status === 'waiting')
        .sort((a, b) => {
          if (a.priority !== b.priority) return a.priority ? -1 : 1;
          return a.sequence - b.sequence;
        })[0] || null
    );
  }, [myCounter, tokens]);

  function toggleSpokenLang(code: LanguageCode) {
    setSpokenLangs((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((l) => l !== code)
          : prev
        : [...prev, code].slice(0, 5),
    );
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setProfileSaving(true);
    setProfileNotice(null);
    setActionError(null);
    try {
      await saveAgentProfileAndClaimCounter({
        uid: user.uid,
        email: user.email || '',
        displayName,
        employeeId,
        languages: spokenLangs,
        assignedCounterId: lockedCounterId || selectedCounterId,
        existingProfile: agentProfile,
        counters,
        isAdminUser: isFirebaseAdmin,
      });
      setProfileNotice(t.profileSaved);
      setShowProfileForm(false);
    } catch (err) {
      console.error(err);
      setActionError(t.errorGeneric);
    } finally {
      setProfileSaving(false);
    }
  }

  async function runAction(fn: () => Promise<void>) {
    setActionBusy(true);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      setActionError(t.errorGeneric);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSettingsNotice(null);
    try {
      await saveDepartmentSettings({
        departmentName: deptName,
        branchLocation: branchLoc,
        avgIssuingMinutes: Number(avgIssuing) || 6,
        avgInfoMinutes: Number(avgInfo) || 3,
        defaultLanguage: settings.defaultLanguage,
        bilingualAnnouncement: bilingual,
      });
      setSettingsNotice(t.settingsSaved);
    } catch (err) {
      console.error(err);
      setActionError(t.errorGeneric);
    }
  }

  if (!authReady) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-sm text-slate-500">
        {t.loading}
      </div>
    );
  }

  const staffAccountsCard = canManageStaffAccounts ? (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900">{t.staffAccountsHeading}</h2>
        <p className="text-xs text-slate-600">{t.staffAccountsSubtitle}</p>
      </div>

      {staffError && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
          {staffError}
        </p>
      )}
      {staffNotice && (
        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
          {staffNotice}
        </p>
      )}

      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
        {COUNTER_ROLE_LIST.map((roleOpt) => {
          const existing = staffAccounts.find((a) => a.username === roleOpt.username);
          const counterDef = DEFAULT_COUNTERS.find((c) => c.id === roleOpt.assignedCounterId);
          const counterTitle = counterDef
            ? formatCounterLabel(counterDef.number, counterDef.type, lang)
            : roleOpt.label;
          const draft = passwordDrafts[roleOpt.username] || '';

          return (
            <div
              key={roleOpt.username}
              className="px-4 py-3 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="font-mono text-sm font-bold text-slate-900 w-20 shrink-0">
                  {roleOpt.username}
                </span>
                <span className="text-xs font-medium text-slate-700">{counterTitle}</span>
                <span
                  className={`text-[11px] font-semibold ${
                    existing ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  {existing ? t.accountActive : t.passwordNotSet}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="password"
                  minLength={4}
                  maxLength={128}
                  aria-label={`${roleOpt.username} password`}
                  value={draft}
                  onChange={(e) =>
                    setPasswordDrafts((prev) => ({
                      ...prev,
                      [roleOpt.username]: e.target.value,
                    }))
                  }
                  placeholder={t.staffPasswordLabel}
                  className="w-36 sm:w-40 min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  disabled={staffBusy || draft.length < 4}
                  onClick={() => void handleSetCounterPassword(roleOpt.username, counterTitle)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  {t.setPasswordBtn}
                </button>
                {existing && (
                  <button
                    type="button"
                    disabled={staffBusy}
                    aria-label={`${t.removeLabel} ${roleOpt.username}`}
                    onClick={() => void handleDeleteStaffUser(roleOpt.username)}
                    className="min-h-[36px] min-w-[36px] px-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:border-red-200 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  ) : null;

  const linkedAppsBlock = (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
      <div className="md:col-span-9 space-y-2.5">
        <div className="text-xs font-semibold text-slate-500">{t.shareLinksHeading}</div>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {linkedApps.map((app) => (
            <div key={app.key} className="px-4 py-2.5 bg-[#F8FAFC] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">{app.label}</div>
                <div className="text-xs font-mono text-slate-500 truncate">{app.url}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl(app.key, app.url)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedPath === app.key ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPath === app.key ? t.linkCopied : t.copyLink}</span>
                </button>
                <a
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${app.label}`}
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 flex items-center justify-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="md:col-span-3 flex flex-col items-center gap-2">
        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
          <QRCodeSVG value={`${origin}/`} size={96} level="M" />
        </div>
        <span className="text-[11px] text-slate-500 text-center">{t.citizenAppLink} QR</span>
      </div>
    </div>
  );

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        {/* Staff Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{staffSession?.displayName || staffSession?.username || 'Staff'}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase font-medium text-slate-700">
                {isAdmin ? t.staffRoleAdmin : t.staffRoleAgent}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{t.navAgent}</h1>
          </div>
          <button
            type="button"
            onClick={() => void onStaffSignOut()}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>

        {/* Connect Google / Microsoft to sync Firestore queue mutations */}
        <section
          className={`bg-white border rounded-2xl p-6 space-y-4 transition-colors ${
            highlightAuth ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">{t.connectFirebaseTitle}</h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">{t.connectFirebaseBody}</p>
            </div>
          </div>
          {signInError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {signInError}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                void signInWithGoogle().catch(() => setSignInError(t.googleSignInError));
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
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
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
              </svg>
              <span>{t.continueWithMicrosoft}</span>
            </button>
          </div>
        </section>

        {/* Counter Queue Controls — Admin controls all 7, counter roles control only their assigned counter */}
        <CounterControlsGrid
          lang={lang}
          user={user}
          counters={counters}
          tokens={tokens}
          isAdmin={isAdmin}
          allowedCounterId={effectiveAllowedCounterId}
          onRequireAuth={() => {
            setHighlightAuth(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {staffAccountsCard}

        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">{t.adminSetupHeading}</h2>
          {linkedAppsBlock}
        </section>
      </div>
    );
  }

  const displayedQueue =
    queueTab === 'waiting' ? waitingTokens : queueTab === 'hold' ? holdTokens : doneTokens;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Agent Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{agentProfile?.displayName || user.displayName || user.email}</span>
            {agentProfile?.employeeId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{agentProfile.employeeId}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="uppercase font-medium text-slate-700">
              {isAdmin ? 'Admin' : 'Agent'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {myCounter
              ? formatCounterLabel(myCounter.number, myCounter.type, lang)
              : t.agentProfileTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myCounter && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['open', 'break', 'closed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void runAction(() => updateCounterStatus(myCounter.id, status))}
                  className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    myCounter.status === status
                      ? status === 'open'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : status === 'break'
                          ? 'bg-white text-amber-700 shadow-sm'
                          : 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'open' ? t.btnOpen : status === 'break' ? t.btnBreak : t.btnClosed}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowProfileForm((s) => !s)}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {t.agentProfileTitle}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminPanel((s) => !s)}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t.adminSetupHeading}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onStaffSignOut()}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {actionError}
        </div>
      )}

      {profileNotice && (
        <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          {profileNotice}
        </div>
      )}

      {/* Agent Profile & Counter Assignment Drawer */}
      {(showProfileForm || !agentProfile) && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <h2 className="text-lg font-bold text-slate-900">{t.agentProfileTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.displayNameLabel}
              </label>
              <input
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.employeeIdLabel}
              </label>
              <input
                maxLength={32}
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="ID-204"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.selectCounterLabel}
              </label>
              <select
                value={lockedCounterId || selectedCounterId}
                disabled={Boolean(lockedCounterId)}
                onChange={(e) => setSelectedCounterId(e.target.value as CounterId)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-sm disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              >
                {DEFAULT_COUNTERS.map((dc) => (
                  <option key={dc.id} value={dc.id}>
                    {formatCounterLabel(dc.number, dc.type, lang)} ({dc.type === 'issuing' ? t.issuingLabel : t.infoLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">{t.spokenLanguagesLabel}</div>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const selected = spokenLangs.includes(l.code);
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => toggleSpokenLang(l.code)}
                    className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {l.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={profileSaving}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
            >
              {profileSaving ? t.loading : t.saveProfile}
            </button>
            {agentProfile && (
              <button
                type="button"
                onClick={() => setShowProfileForm(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Admin Setup Panel */}
      {isAdmin && (showAdminPanel || (counters.length === 0 && user.emailVerified)) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-slate-900">{t.adminSetupHeading}</h2>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void runAction(initializeDefaultCounters)}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {t.initCountersBtn}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100">
            {linkedAppsBlock}
          </div>

          {isFirebaseAdmin && (
            <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.deptNameLabel}</label>
                <input
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.branchLocationLabel}</label>
                <input
                  value={branchLoc}
                  onChange={(e) => setBranchLoc(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.avgIssuingLabel}</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={avgIssuing}
                  onChange={(e) => setAvgIssuing(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.avgInfoLabel}</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={avgInfo}
                  onChange={(e) => setAvgInfo(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={bilingual}
                  onChange={(e) => setBilingual(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                />
                <span>{t.bilingualAnnounceLabel}</span>
              </label>
              <div className="sm:col-span-2 flex items-center justify-end gap-3">
                {settingsNotice && <span className="text-xs font-medium text-emerald-700">{settingsNotice}</span>}
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                >
                  {t.saveSettingsBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {staffAccountsCard}

      {/* Direct queue controls — Admin controls all 7, counter roles control only their assigned counter */}
      <CounterControlsGrid
        lang={lang}
        user={user}
        counters={counters}
        tokens={tokens}
        isAdmin={isAdmin}
        allowedCounterId={effectiveAllowedCounterId}
        selectedCounterId={myCounter?.id || null}
        onSelectCounter={isAdmin ? (id) => setManagedCounterId(id) : undefined}
      />

      {/* Main Agent Split */}
      {myCounter && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Ticket Control Column */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{t.currentTicketHeading}</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {t.servedToday}: <strong className="text-slate-900">{myCounter.servedToday}</strong>
              </span>
            </div>

            {!currentTicket ? (
              <div className="py-8 text-center space-y-5 border-t border-b border-slate-100">
                <p className="text-sm text-slate-600 max-w-xs mx-auto leading-relaxed">
                  {t.noCurrentTicket}
                </p>
                <button
                  type="button"
                  disabled={actionBusy || !nextForMyCounter}
                  onClick={() =>
                    nextForMyCounter &&
                    void runAction(() =>
                      callTokenToCounter({
                        token: nextForMyCounter,
                        counter: myCounter,
                        agentUid: user.uid,
                      }),
                    )
                  }
                  className="w-full min-h-[52px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-40 transition-colors flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-5 h-5" />
                  <span>
                    {nextForMyCounter
                      ? `${t.callNextBtn} (${nextForMyCounter.tokenNumber})`
                      : t.emptyQueueTitle}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-5 text-center space-y-2">
                  <div className="text-xs text-slate-500">
                    {t.reasons[currentTicket.serviceReason].title}
                    {currentTicket.priority && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="text-amber-700 font-semibold">{t.priorityShort}</span>
                      </>
                    )}
                  </div>
                  <div className="font-mono tabular-nums text-5xl font-bold text-slate-900">
                    {currentTicket.tokenNumber}
                  </div>
                  <div className="text-xs text-slate-600">
                    <span className={currentTicket.status === 'serving' ? 'text-emerald-700 font-semibold' : 'text-[#1D4ED8] font-semibold'}>
                      {t.tokenStatuses[currentTicket.status]}
                    </span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono">{currentTicket.maskedContact}</span>
                    {currentTicket.recallCount > 0 && (
                      <>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span>{t.recallCountLabel}: {currentTicket.recallCount}</span>
                      </>
                    )}
                  </div>
                  {currentTicket.citizenName && (
                    <div className="text-sm font-medium text-slate-800 pt-1">
                      {currentTicket.citizenName}
                    </div>
                  )}
                </div>

                {/* Primary Controls: Next Token, Recall, Skip, Pass, Cancel, Serve/Complete */}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    void runAction(() =>
                      callNextTokenForCounter({
                        counter: myCounter,
                        currentToken: currentTicket,
                        nextToken: nextForMyCounter,
                        agentUid: user.uid,
                      }),
                    )
                  }
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-40 transition-colors flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>
                    {nextForMyCounter
                      ? `${t.nextTokenBtn} (${nextForMyCounter.tokenNumber})`
                      : `${t.completeBtn} (${currentTicket.tokenNumber})`}
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        skipTokenAtCounter({ token: currentTicket, counter: myCounter }),
                      )
                    }
                    className="min-h-[44px] px-2.5 py-2 rounded-lg border border-amber-200 bg-amber-50/40 text-xs font-semibold text-amber-800 hover:bg-amber-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <SkipForward className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.skipBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        passTokenToQueue({ token: currentTicket, counter: myCounter }),
                      )
                    }
                    className="min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.passBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        completeOrCloseToken({
                          tokenId: currentTicket.id,
                          counter: myCounter,
                          outcome: 'cancelled',
                        }),
                      )
                    }
                    className="min-h-[44px] px-2.5 py-2 rounded-lg border border-red-200 bg-red-50/40 text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.cancelBtnShort}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        callTokenToCounter({
                          token: currentTicket,
                          counter: myCounter,
                          agentUid: user.uid,
                          recall: true,
                        }),
                      )
                    }
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.recallBtn}</span>
                  </button>

                  {currentTicket.status === 'called' ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void runAction(() => startServingToken(currentTicket.id))}
                      className="min-h-[42px] px-3 py-2 rounded-lg border border-[#1D4ED8]/30 bg-[#1D4ED8]/5 text-[#1D4ED8] text-xs font-semibold hover:bg-[#1D4ED8]/10 flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{t.startServingBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        void runAction(() =>
                          completeOrCloseToken({
                            tokenId: currentTicket.id,
                            counter: myCounter,
                            outcome: 'completed',
                          }),
                        )
                      }
                      className="min-h-[42px] px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.completeBtn}</span>
                    </button>
                  )}
                </div>

                {/* Complete & Transfer Row */}
                <div className="flex flex-wrap gap-2">
                  {currentTicket.status === 'called' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        void runAction(() =>
                          completeOrCloseToken({
                            tokenId: currentTicket.id,
                            counter: myCounter,
                            outcome: 'completed',
                          }),
                        )
                      }
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.completeBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        transferTokenService({
                          tokenId: currentTicket.id,
                          counter: myCounter,
                          targetType: currentTicket.serviceType === 'issuing' ? 'info' : 'issuing',
                        }),
                      )
                    }
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>
                      {currentTicket.serviceType === 'issuing'
                        ? t.transferToInfoBtn
                        : t.transferToIssuingBtn}
                    </span>
                  </button>
                </div>

                {/* Internal Note */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <label className="block text-xs font-medium text-slate-600">{t.ticketNotesLabel}</label>
                  <div className="flex gap-2">
                    <input
                      maxLength={240}
                      value={noteDraft}
                      onChange={(e) => {
                        setNoteDraft(e.target.value);
                        setNoteSaved(false);
                      }}
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        void runAction(async () => {
                          await saveTokenNote(currentTicket.id, noteDraft);
                          setNoteSaved(true);
                        })
                      }
                      className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {noteSaved ? t.profileSaved : t.saveNotesBtn}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Live Queue Table Column */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[
                  { key: 'waiting' as const, label: `${t.queueWaitingTab} (${waitingTokens.length})` },
                  { key: 'hold' as const, label: `${t.queueHoldTab} (${holdTokens.length})` },
                  { key: 'done' as const, label: `${t.queueDoneTab} (${doneTokens.length})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setQueueTab(tab.key)}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      queueTab === tab.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {queueTab === 'waiting' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['all', 'issuing', 'info'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setServiceFilter(f)}
                      className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        serviceFilter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f === 'all' ? 'All' : f === 'issuing' ? t.issuingLabel : t.infoLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {displayedQueue.length === 0 ? (
              <div className="py-12 text-center space-y-1.5 border-t border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">{t.emptyQueueTitle}</h3>
                <p className="text-xs text-slate-500">{t.emptyQueueBody}</p>
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-slate-100">
                      <th className="py-2.5 text-start font-medium">Token</th>
                      <th className="py-2.5 text-start font-medium">Service</th>
                      <th className="py-2.5 text-start font-medium hidden sm:table-cell">Contact</th>
                      <th className="py-2.5 text-end font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedQueue.map((tok) => {
                      const hasCancelReq = cancelMap.has(tok.id);
                      return (
                        <tr key={tok.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 pe-3">
                            <div className="font-mono tabular-nums font-bold text-slate-900">
                              {tok.tokenNumber}
                            </div>
                            {tok.priority && (
                              <div className="text-[11px] font-semibold text-amber-700">{t.priorityShort}</div>
                            )}
                          </td>
                          <td className="py-3 pe-3">
                            <div className="text-slate-900 font-medium">
                              {t.reasons[tok.serviceReason].title}
                            </div>
                            <div className="text-xs text-slate-500">
                              {tok.serviceType === 'issuing' ? t.issuingLabel : t.infoLabel}
                              {tok.citizenName && ` · ${tok.citizenName}`}
                              {hasCancelReq && (
                                <span className="text-red-700 font-semibold"> · {t.cancelFlagged}</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pe-3 hidden sm:table-cell font-mono text-xs text-slate-500">
                            {tok.maskedContact}
                          </td>
                          <td className="py-3 text-end whitespace-nowrap">
                            {['waiting', 'hold'].includes(tok.status) ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    void runAction(() =>
                                      callTokenToCounter({
                                        token: tok,
                                        counter: myCounter,
                                        agentUid: user.uid,
                                      }),
                                    )
                                  }
                                  className="min-h-[34px] px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition-colors"
                                >
                                  {t.callThisBtn}
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void runAction(() => cancelTokenFromQueue(tok.id))}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-red-700 hover:border-red-200 transition-colors"
                                >
                                  {t.cancel}
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-slate-500">
                                {t.tokenStatuses[tok.status]}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
