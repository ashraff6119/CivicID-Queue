import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Lock,
  RotateCcw,
  SkipForward,
  Undo2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { formatCounterLabel, getTranslations } from '../lib/i18n';
import {
  callNextTokenForCounter,
  callTokenToCounter,
  completeOrCloseToken,
  initializeDefaultCounters,
  passTokenToQueue,
  skipTokenAtCounter,
  updateCounterStatus,
} from '../lib/queueService';
import {
  DEFAULT_COUNTERS,
  type Counter,
  type CounterId,
  type CounterStatus,
  type LanguageCode,
  type Token,
} from '../types/queue';

interface CounterControlsGridProps {
  lang: LanguageCode;
  user: User | null;
  counters: Counter[];
  tokens: Token[];
  isAdmin: boolean;
  allowedCounterId: CounterId | null;
  selectedCounterId?: string | null;
  onSelectCounter?: (counterId: CounterId) => void;
  onRequireAuth?: () => void;
}

function getNextWaitingForType(tokens: Token[], serviceType: 'issuing' | 'info'): Token | null {
  return (
    tokens
      .filter((tok) => tok.serviceType === serviceType && tok.status === 'waiting')
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority ? -1 : 1;
        return a.sequence - b.sequence;
      })[0] || null
  );
}

export function CounterControlsGrid({
  lang,
  user,
  counters,
  tokens,
  isAdmin,
  allowedCounterId,
  selectedCounterId,
  onSelectCounter,
  onRequireAuth,
}: CounterControlsGridProps) {
  const t = getTranslations(lang);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const isInitialized = counters.length > 0;
  const isVerified = Boolean(user && user.emailVerified);

  function canControl(counterId: CounterId): boolean {
    if (isAdmin) return true;
    return Boolean(allowedCounterId && allowedCounterId === counterId);
  }

  const displayCounters = useMemo(() => {
    const map = new Map<string, Counter>();
    for (const c of counters) {
      map.set(c.id, c);
    }
    return DEFAULT_COUNTERS.map((dc) => {
      const found = map.get(dc.id);
      if (found) return found;
      return {
        ...dc,
        currentTokenId: null,
        currentTokenNumber: null,
        agentUid: null,
        agentName: null,
        agentLanguages: [],
        servedToday: 0,
      } as Counter;
    });
  }, [counters]);

  const tokenMap = useMemo(() => {
    const map = new Map<string, Token>();
    for (const tok of tokens) {
      map.set(tok.id, tok);
    }
    return map;
  }, [tokens]);

  const nextIssuing = useMemo(() => getNextWaitingForType(tokens, 'issuing'), [tokens]);
  const nextInfo = useMemo(() => getNextWaitingForType(tokens, 'info'), [tokens]);
  const issuingWaitingCount = useMemo(
    () => tokens.filter((tok) => tok.serviceType === 'issuing' && tok.status === 'waiting').length,
    [tokens],
  );
  const infoWaitingCount = useMemo(
    () => tokens.filter((tok) => tok.serviceType === 'info' && tok.status === 'waiting').length,
    [tokens],
  );

  function ensureReady(counterId: CounterId): boolean {
    if (!canControl(counterId)) {
      return false;
    }
    if (!isVerified || !user) {
      setFeedback({ kind: 'error', text: t.connectToControlNotice });
      onRequireAuth?.();
      return false;
    }
    if (!isInitialized) {
      setFeedback({ kind: 'error', text: t.initCountersFirst });
      return false;
    }
    setBusyId(counterId);
    setFeedback(null);
    return true;
  }

  async function handleNextToken(counter: Counter) {
    if (!ensureReady(counter.id) || !user) return;
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    const nextToken = counter.type === 'issuing' ? nextIssuing : nextInfo;
    if (!currentToken && !nextToken) {
      setBusyId(null);
      return;
    }
    try {
      await callNextTokenForCounter({
        counter,
        currentToken,
        nextToken,
        agentUid: user.uid,
      });
      const label = formatCounterLabel(counter.number, counter.type, lang);
      if (nextToken) {
        setFeedback({ kind: 'ok', text: `${label}: ${nextToken.tokenNumber}` });
      } else if (currentToken) {
        setFeedback({ kind: 'ok', text: `${label}: ${currentToken.tokenNumber} · ${t.tokenStatuses.completed}` });
      }
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRecall(counter: Counter) {
    if (!ensureReady(counter.id) || !user) return;
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    if (!currentToken) {
      setBusyId(null);
      return;
    }
    try {
      await callTokenToCounter({
        token: currentToken,
        counter,
        agentUid: user.uid,
        recall: true,
      });
      setFeedback({ kind: 'ok', text: `${t.recallBtn}: ${currentToken.tokenNumber}` });
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkip(counter: Counter) {
    if (!ensureReady(counter.id)) return;
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    const targetToken = currentToken || (counter.type === 'issuing' ? nextIssuing : nextInfo);
    if (!targetToken) {
      setBusyId(null);
      return;
    }
    try {
      await skipTokenAtCounter({ token: targetToken, counter });
      setFeedback({
        kind: 'ok',
        text: `${targetToken.tokenNumber} · ${t.skippedToHoldNotice}`,
      });
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handlePass(counter: Counter) {
    if (!ensureReady(counter.id)) return;
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    if (!currentToken) {
      setBusyId(null);
      return;
    }
    try {
      await passTokenToQueue({ token: currentToken, counter });
      setFeedback({
        kind: 'ok',
        text: `${currentToken.tokenNumber} · ${t.passToQueueNotice}`,
      });
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(counter: Counter) {
    if (!ensureReady(counter.id)) return;
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    if (!currentToken) {
      setBusyId(null);
      return;
    }
    try {
      await completeOrCloseToken({
        tokenId: currentToken.id,
        counter,
        outcome: 'cancelled',
      });
      setFeedback({
        kind: 'ok',
        text: `${currentToken.tokenNumber} · ${t.cancelledNotice}`,
      });
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(counter: Counter, status: CounterStatus) {
    if (!ensureReady(counter.id)) return;
    try {
      await updateCounterStatus(counter.id, status);
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  async function handleInitCounters() {
    if (!isAdmin) return;
    if (!isVerified) {
      setFeedback({ kind: 'error', text: t.connectToControlNotice });
      onRequireAuth?.();
      return;
    }
    setBusyId('__init__');
    setFeedback(null);
    try {
      await initializeDefaultCounters();
    } catch {
      setFeedback({ kind: 'error', text: t.errorGeneric });
    } finally {
      setBusyId(null);
    }
  }

  const assignedCounter = !isAdmin && allowedCounterId
    ? displayCounters.find((c) => c.id === allowedCounterId) || null
    : null;
  const otherCounters = assignedCounter
    ? displayCounters.filter((c) => c.id !== assignedCounter.id)
    : displayCounters;
  const issuingCounters = otherCounters.filter((c) => c.type === 'issuing');
  const infoCounter = otherCounters.find((c) => c.type === 'info');

  function renderCounterCard(counter: Counter, isInfo = false) {
    const editable = canControl(counter.id);
    const currentToken = counter.currentTokenId ? tokenMap.get(counter.currentTokenId) || null : null;
    const nextToken = isInfo ? nextInfo : nextIssuing;
    const waitingCount = isInfo ? infoWaitingCount : issuingWaitingCount;
    const isBusy = busyId === counter.id;
    const isSelected = selectedCounterId === counter.id;

    return (
      <article
        key={counter.id}
        className={`bg-white border rounded-2xl p-5 flex flex-col gap-4 transition-colors ${
          isSelected
            ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20'
            : editable
              ? 'border-slate-200'
              : 'border-slate-200/80 bg-slate-50/40'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 truncate">
                {formatCounterLabel(counter.number, counter.type, lang)}
              </h3>
              {onSelectCounter && editable && (
                <button
                  type="button"
                  onClick={() => onSelectCounter(counter.id)}
                  className="text-[11px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.manageCounterBtn}
                </button>
              )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 truncate">
              {counter.agentName
                ? `${t.agentLabel}: ${counter.agentName}`
                : isInfo
                  ? t.infoLabel
                  : t.issuingLabel}
            </div>
          </div>

          {editable ? (
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg shrink-0">
              {(['open', 'break', 'closed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleStatusChange(counter, status)}
                  className={`min-h-[28px] px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    counter.status === status
                      ? status === 'open'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : status === 'break'
                          ? 'bg-white text-amber-700 shadow-sm'
                          : 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {status === 'open' ? t.btnOpen : status === 'break' ? t.btnBreak : t.btnClosed}
                </button>
              ))}
            </div>
          ) : (
            <span
              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                counter.status === 'open'
                  ? 'text-emerald-700'
                  : counter.status === 'break'
                    ? 'text-amber-700'
                    : 'text-slate-500'
              }`}
            >
              {t.counterStatuses[counter.status]}
            </span>
          )}
        </div>

        {/* Active token readout */}
        <div className="py-3 border-t border-b border-slate-100 flex items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">
              {currentToken ? t.tokenStatuses[currentToken.status] : t.idleReady}
            </div>
            <div
              className={`font-mono tabular-nums font-bold mt-0.5 ${
                isInfo ? 'text-4xl text-[#1D4ED8]' : 'text-3xl text-slate-900'
              }`}
            >
              {currentToken?.tokenNumber || counter.currentTokenNumber || '—'}
            </div>
            {currentToken?.priority && (
              <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                {t.priorityShort}
              </div>
            )}
          </div>

          <div className="text-end text-xs text-slate-500 tabular-nums space-y-1">
            <div>
              {t.nextWaitingLabel}:{' '}
              <strong className="font-mono text-slate-900">{nextToken?.tokenNumber || '—'}</strong>
            </div>
            <div>
              {t.waitingNow}: <strong className="text-slate-900">{waitingCount}</strong>
              {' '}
              <span aria-hidden="true">·</span>{' '}
              {t.servedToday}: <strong className="text-slate-900">{counter.servedToday}</strong>
            </div>
          </div>
        </div>

        {/* Controls — editable only for Admin or the matching counter role */}
        {editable ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy || (isVerified && isInitialized && !currentToken && !nextToken)}
                onClick={() => void handleNextToken(counter)}
                className="flex-1 min-h-[42px] px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-40 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t.nextTokenBtn}</span>
              </button>

              <button
                type="button"
                disabled={isBusy || (isVerified && isInitialized && !currentToken)}
                onClick={() => void handleRecall(counter)}
                aria-label={t.recallBtn}
                title={t.recallBtn}
                className="min-h-[42px] min-w-[42px] px-2.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35 transition-colors flex items-center justify-center shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isBusy || (isVerified && isInitialized && !currentToken && !nextToken)}
                onClick={() => void handleSkip(counter)}
                className="min-h-[40px] px-2 rounded-lg border border-amber-200 bg-amber-50/40 text-amber-800 text-xs font-semibold hover:bg-amber-50 disabled:opacity-35 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5 shrink-0" />
                <span>{t.skipBtn}</span>
              </button>

              <button
                type="button"
                disabled={isBusy || (isVerified && isInitialized && !currentToken)}
                onClick={() => void handlePass(counter)}
                className="min-h-[40px] px-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-35 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t.passBtn}</span>
              </button>

              <button
                type="button"
                disabled={isBusy || (isVerified && isInitialized && !currentToken)}
                onClick={() => void handleCancel(counter)}
                className="min-h-[40px] px-2 rounded-lg border border-red-200 bg-red-50/40 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-35 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{t.cancelBtnShort}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-slate-400 pt-0.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{t.viewOnlyLabel}</span>
          </div>
        )}
      </article>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-bold text-slate-900">{t.allCountersControlsHeading}</h2>
          <p className="text-xs text-slate-600">
            {isAdmin
              ? t.adminAllCountersHint
              : assignedCounter
                ? `${t.assignedToCounterLabel}: ${formatCounterLabel(assignedCounter.number, assignedCounter.type, lang)}`
                : t.allCountersControlsSubtitle}
          </p>
        </div>

        {isAdmin && !isInitialized && (
          <button
            type="button"
            disabled={busyId === '__init__'}
            onClick={() => void handleInitCounters()}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {busyId === '__init__' ? t.loading : t.initCountersBtn}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`text-xs rounded-xl px-4 py-2.5 border ${
            feedback.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* When logged in as a specific counter role, highlight their counter prominently at top */}
      {assignedCounter && (
        <div>{renderCounterCard(assignedCounter, assignedCounter.type === 'info')}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {issuingCounters.map((c) => renderCounterCard(c, false))}
      </div>

      {infoCounter && (
        <div className="pt-1">{renderCounterCard(infoCounter, true)}</div>
      )}
    </section>
  );
}
