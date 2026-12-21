import { useMemo } from 'react';
import { formatCounterLabel, getTranslations } from '../lib/i18n';
import type { Counter, LanguageCode, Token } from '../types/queue';

interface CountersBoardProps {
  lang: LanguageCode;
  counters: Counter[];
  tokens: Token[];
}

export function CountersBoard({ lang, counters, tokens }: CountersBoardProps) {
  const t = getTranslations(lang);

  const sortedCounters = useMemo(
    () => [...counters].sort((a, b) => a.number - b.number),
    [counters],
  );
  const issuingCounters = sortedCounters.filter((c) => c.type === 'issuing');
  const infoCounter = sortedCounters.find((c) => c.type === 'info');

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

      {sortedCounters.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <h2 className="text-lg font-semibold text-slate-900">{t.noCountersSetup}</h2>
          <p className="text-sm text-slate-600">{t.initializePrompt}</p>
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-700">{t.issuingCountersHeading}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {issuingCounters.map((counter) => (
                <article
                  key={counter.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-lg font-bold text-slate-900">
                        {formatCounterLabel(counter.number, counter.type, lang)}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {counter.agentName ? `${t.agentLabel}: ${counter.agentName}` : t.issuingLabel}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        counter.status === 'open'
                          ? 'text-emerald-700'
                          : counter.status === 'break'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {t.counterStatuses[counter.status]}
                    </span>
                  </div>

                  <div className="py-3 border-t border-b border-slate-100">
                    <div className="text-xs text-slate-500">
                      {counter.currentTokenNumber ? t.servingNow : t.idleReady}
                    </div>
                    <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-1">
                      {counter.currentTokenNumber || '—'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>
                      {t.servedToday}: <strong className="text-slate-800">{counter.servedToday}</strong>
                    </span>
                    {counter.agentLanguages && counter.agentLanguages.length > 0 && (
                      <span className="uppercase font-medium text-slate-500">
                        {counter.agentLanguages.join(' · ')}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {infoCounter && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-700">{t.infoDeskHeading}</h2>
              <article className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-1">
                  <div className="text-xl font-bold text-slate-900">{t.infoDeskLabel}</div>
                  <div className="text-xs text-slate-500">
                    <span
                      className={
                        infoCounter.status === 'open'
                          ? 'text-emerald-700 font-semibold'
                          : infoCounter.status === 'break'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500 font-semibold'
                      }
                    >
                      {t.counterStatuses[infoCounter.status]}
                    </span>
                    {infoCounter.agentName && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span> {t.agentLabel}: {infoCounter.agentName}
                      </>
                    )}
                    {' '}
                    <span aria-hidden="true">·</span> {t.servedToday}:{' '}
                    <span className="tabular-nums font-semibold text-slate-800">{infoCounter.servedToday}</span>
                  </div>
                </div>
                <div className="sm:text-end">
                  <div className="text-xs text-slate-500">
                    {infoCounter.currentTokenNumber ? t.servingNow : t.idleReady}
                  </div>
                  <div className="font-mono tabular-nums text-4xl font-bold text-[#1D4ED8] mt-1">
                    {infoCounter.currentTokenNumber || '—'}
                  </div>
                </div>
              </article>
            </section>
          )}
        </>
      )}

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
