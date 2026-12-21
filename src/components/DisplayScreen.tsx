import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { announceTokenCall, playHallChime } from '../lib/audio';
import { formatCounterLabel, getTranslations, LANGUAGES } from '../lib/i18n';
import type {
  Announcement,
  Counter,
  DepartmentSettings,
  LanguageCode,
  QueueState,
  Token,
} from '../types/queue';

interface DisplayScreenProps {
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  counters: Counter[];
  tokens: Token[];
  announcements: Announcement[];
  queueState: QueueState | null;
  settings: DepartmentSettings;
}

export function DisplayScreen({
  lang,
  onChangeLang,
  counters,
  tokens,
  announcements,
  queueState,
  settings,
}: DisplayScreenProps) {
  const t = getTranslations(lang);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [bilingual, setBilingual] = useState(settings.bilingualAnnouncement);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clockText, setClockText] = useState('');
  const [flashKey, setFlashKey] = useState(0);
  const lastVersionRef = useRef<number | null>(null);

  useEffect(() => {
    setBilingual(settings.bilingualAnnouncement);
  }, [settings.bilingualAnnouncement]);

  useEffect(() => {
    const updateClock = () => {
      setClockText(
        new Intl.DateTimeFormat(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date()),
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Speak token whenever queueState.announcementVersion advances
  useEffect(() => {
    if (!queueState) return;
    const ver = queueState.announcementVersion || 0;
    if (lastVersionRef.current === null) {
      lastVersionRef.current = ver;
      return;
    }
    if (ver > lastVersionRef.current && queueState.lastCalledTokenNumber && queueState.lastCalledCounterNumber) {
      lastVersionRef.current = ver;
      setFlashKey((k) => k + 1);
      if (audioEnabled) {
        announceTokenCall({
          tokenNumber: queueState.lastCalledTokenNumber,
          counterNumber: queueState.lastCalledCounterNumber,
          serviceType: queueState.lastCalledServiceType || 'issuing',
          language: lang,
          bilingual,
        });
      }
    }
  }, [queueState, audioEnabled, lang, bilingual]);

  const sortedCounters = useMemo(
    () => [...counters].sort((a, b) => a.number - b.number),
    [counters],
  );

  const recentCalls = useMemo(
    () =>
      [...announcements]
        .sort((a, b) => {
          const at = a.createdAt?.toMillis?.() || 0;
          const bt = b.createdAt?.toMillis?.() || 0;
          return bt - at;
        })
        .slice(0, 7),
    [announcements],
  );

  const waitingIssuingCount = useMemo(
    () => tokens.filter((tok) => tok.serviceType === 'issuing' && tok.status === 'waiting').length,
    [tokens],
  );
  const waitingInfoCount = useMemo(
    () => tokens.filter((tok) => tok.serviceType === 'info' && tok.status === 'waiting').length,
    [tokens],
  );

  const citizenUrl = typeof window !== 'undefined' ? window.location.origin : 'https://civicid.queue';

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if disallowed by browser/iframe policy
    }
  }

  function handleEnableAudio() {
    const next = !audioEnabled;
    setAudioEnabled(next);
    if (next) {
      void playHallChime(0.28);
    }
  }

  function handleTestAnnouncement() {
    const tokNum = queueState?.lastCalledTokenNumber || 'A-101';
    const cNum = queueState?.lastCalledCounterNumber || 1;
    const sType = queueState?.lastCalledServiceType || 'issuing';
    setFlashKey((k) => k + 1);
    announceTokenCall({
      tokenNumber: tokNum,
      counterNumber: cNum,
      serviceType: sType,
      language: lang,
      bilingual,
    });
  }

  return (
    <div
      ref={containerRef}
      className="min-h-[calc(100vh-64px)] bg-[#0B1220] text-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6 lg:p-8 gap-6"
    >
      {/* Top Signage Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white">
            {settings.departmentName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            {t.displaySubtitle} <span aria-hidden="true">·</span> {settings.branchLocation}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-white px-3">
            {clockText}
          </div>

          <select
            aria-label="Display language"
            value={lang}
            onChange={(e) => onChangeLang(e.target.value as LanguageCode)}
            className="min-h-[40px] px-3 rounded-lg bg-[#162033] border border-white/15 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setBilingual((b) => !b)}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              bilingual
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                : 'bg-[#162033] border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            {t.bilingualLabel}
          </button>

          <button
            type="button"
            onClick={handleEnableAudio}
            className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              audioEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-amber-400 text-[#0B1220] border-amber-400 hover:bg-amber-300'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{audioEnabled ? t.audioEnabled : t.enableAudio}</span>
          </button>

          <button
            type="button"
            onClick={handleTestAnnouncement}
            className="min-h-[40px] px-3 rounded-lg bg-[#162033] border border-white/15 text-xs font-medium text-slate-200 hover:bg-[#1E2B44] transition-colors whitespace-nowrap shrink-0"
          >
            {t.testAudio}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            className="min-h-[40px] min-w-[40px] rounded-lg bg-[#162033] border border-white/15 text-slate-200 hover:bg-[#1E2B44] flex items-center justify-center"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Board Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 flex-1">
        {/* Left: Spotlight Call + 7-Counter Grid */}
        <div className="xl:col-span-9 flex flex-col gap-6">
          {/* Now Calling Spotlight */}
          <div
            key={flashKey}
            className={`rounded-2xl bg-[#131C2E] border border-amber-400/40 p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
              flashKey > 0 ? 'animate-call-highlight' : ''
            }`}
          >
            <div className="space-y-2">
              <div className="text-sm sm:text-base font-medium text-amber-300 tracking-wide">
                {t.nowCalling}
              </div>
              <div className="font-mono tabular-nums text-6xl sm:text-8xl font-bold tracking-tight text-white">
                {queueState?.lastCalledTokenNumber || '—'}
              </div>
            </div>

            <div className="sm:text-end space-y-1">
              <div className="text-sm text-slate-300">{t.proceedToCounter}</div>
              <div className="text-3xl sm:text-5xl font-bold text-amber-300">
                {queueState?.lastCalledCounterNumber
                  ? formatCounterLabel(
                      queueState.lastCalledCounterNumber,
                      queueState.lastCalledServiceType || 'issuing',
                      lang,
                    )
                  : t.waitingCall}
              </div>
            </div>
          </div>

          {/* 7-Counter Matrix (6 Issuing + 1 Info) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 flex-1">
            {sortedCounters.map((counter) => {
              const isJustCalled = queueState?.lastCalledCounterId === counter.id;
              return (
                <div
                  key={counter.id}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-3 ${
                    isJustCalled
                      ? 'bg-[#172540] border-amber-400/60'
                      : 'bg-[#131C2E] border-white/10'
                  } ${counter.type === 'info' ? 'col-span-2 sm:col-span-1 lg:col-span-2' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-semibold text-slate-200">
                      {formatCounterLabel(counter.number, counter.type, lang)}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        counter.status === 'open'
                          ? 'text-emerald-300'
                          : counter.status === 'break'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {t.counterStatuses[counter.status]}
                    </span>
                  </div>
                  <div
                    className={`font-mono tabular-nums text-3xl sm:text-5xl font-bold ${
                      isJustCalled ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {counter.currentTokenNumber || '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Recent Calls & Scan QR */}
        <aside className="xl:col-span-3 flex flex-col gap-5">
          <div className="rounded-2xl bg-[#131C2E] border border-white/10 p-5 flex-1 flex flex-col">
            <h2 className="text-sm font-semibold text-slate-200 pb-3 border-b border-white/10">
              {t.recentCalls}
            </h2>
            {recentCalls.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">{t.waitingCall}</p>
            ) : (
              <div className="divide-y divide-white/10 mt-1">
                {recentCalls.map((call) => (
                  <div key={call.id} className="py-3 flex items-center justify-between gap-3">
                    <span className="font-mono tabular-nums text-xl font-bold text-white">
                      {call.tokenNumber}
                    </span>
                    <span className="text-sm text-amber-200 font-medium">
                      {formatCounterLabel(call.counterNumber, call.serviceType, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#131C2E] border border-white/10 p-5 flex items-center gap-4">
            <div className="bg-white p-2 rounded-xl shrink-0">
              <QRCodeSVG value={citizenUrl} size={76} level="M" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">{t.scanToTakeToken}</div>
              <div className="text-xs text-slate-300 tabular-nums">
                {t.queueSummaryIssuing}: <strong className="text-white">{waitingIssuingCount}</strong>
              </div>
              <div className="text-xs text-slate-300 tabular-nums">
                {t.queueSummaryInfo}: <strong className="text-white">{waitingInfoCount}</strong>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
