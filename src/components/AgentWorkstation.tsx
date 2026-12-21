import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Check,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Settings,
  UserCheck,
  Volume2,
  XCircle,
} from 'lucide-react';
import { signInWithGoogle, signInWithMicrosoft, signOutUser } from '../lib/firebase';
import { formatCounterLabel, getTranslations, LANGUAGES } from '../lib/i18n';
import {
  callTokenToCounter,
  cancelTokenFromQueue,
  completeOrCloseToken,
  holdToken,
  initializeDefaultCounters,
  saveAgentProfileAndClaimCounter,
  saveDepartmentSettings,
  saveTokenNote,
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

interface AgentWorkstationProps {
  lang: LanguageCode;
  user: User | null;
  authReady: boolean;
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
  agentProfile,
  counters,
  tokens,
  cancelRequests,
  settings,
}: AgentWorkstationProps) {
  const t = getTranslations(lang);
  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === ADMIN_EMAIL || agentProfile?.role === 'admin'),
  );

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

  useEffect(() => {
    if (agentProfile) {
      setDisplayName(agentProfile.displayName);
      setEmployeeId(agentProfile.employeeId);
      setSelectedCounterId(agentProfile.assignedCounterId || 'counter-1');
      setSpokenLangs(agentProfile.languages.length > 0 ? agentProfile.languages : ['en']);
    } else if (user) {
      setDisplayName(user.displayName || '');
      setShowProfileForm(true);
    }
  }, [agentProfile, user]);

  useEffect(() => {
    setDeptName(settings.departmentName);
    setBranchLoc(settings.branchLocation);
    setAvgIssuing(settings.avgIssuingMinutes);
    setAvgInfo(settings.avgInfoMinutes);
    setBilingual(settings.bilingualAnnouncement);
  }, [settings]);

  const myCounter = useMemo(() => {
    if (!agentProfile?.assignedCounterId) return null;
    return counters.find((c) => c.id === agentProfile.assignedCounterId) || null;
  }, [agentProfile, counters]);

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
        assignedCounterId: selectedCounterId,
        existingProfile: agentProfile,
        counters,
        isAdminUser: isAdmin,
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

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 lg:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] mx-auto flex items-center justify-center">
            <UserCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{t.agentSignInTitle}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{t.agentSignInBody}</p>
          {signInError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-start">
              {signInError}
            </p>
          )}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                void signInWithGoogle().catch(() => setSignInError(t.googleSignInError));
              }}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors"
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
              className="w-full min-h-[48px] px-6 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2.5"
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
        </div>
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
            onClick={() => void signOutUser()}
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
                value={selectedCounterId}
                onChange={(e) => setSelectedCounterId(e.target.value as CounterId)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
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
      {(showAdminPanel || (counters.length === 0 && user.emailVerified)) && (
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

          {isAdmin && (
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

                {/* Primary Controls */}
                <div className="grid grid-cols-2 gap-2.5">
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
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.recallBtn}</span>
                  </button>

                  {currentTicket.status === 'called' ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void runAction(() => startServingToken(currentTicket.id))}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] flex items-center justify-center gap-1.5"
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
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.completeBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void runAction(() => holdToken(currentTicket.id, myCounter))}
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-50 flex items-center justify-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>{t.holdBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() =>
                        completeOrCloseToken({
                          tokenId: currentTicket.id,
                          counter: myCounter,
                          outcome: 'noshow',
                        }),
                      )
                    }
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{t.noShowBtn}</span>
                  </button>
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
