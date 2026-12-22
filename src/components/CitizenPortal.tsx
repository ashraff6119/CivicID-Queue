import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Download,
  Printer,
  RotateCcw,
  Ticket,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { playCitizenAlert } from '../lib/audio';
import { formatCounterLabel, getTranslations } from '../lib/i18n';
import { issueDigitalToken, requestTokenCancellation } from '../lib/queueService';
import type {
  Counter,
  DepartmentSettings,
  LanguageCode,
  ServiceReason,
  ServiceType,
  Token,
  VerifiedContact,
} from '../types/queue';

interface CitizenPortalProps {
  lang: LanguageCode;
  counters: Counter[];
  tokens: Token[];
  settings: DepartmentSettings;
}

interface SavedLocalToken {
  id: string;
  tokenNumber: string;
  serviceType: ServiceType;
  serviceReason: ServiceReason;
  priority: boolean;
  citizenName: string;
  contactHash: string;
  issuedAtIso: string;
  qrValue: string;
}

const SERVICE_REASONS: ServiceReason[] = [
  'new_id',
  'renewal',
  'replacement',
  'inquiry',
  'status_check',
  'documents',
];

const STORAGE_SAVED_TOKENS_KEY = 'civicid_saved_tokens';
const STORAGE_ACTIVE_TOKEN_KEY = 'civicid_active_token_id';

async function generateOneTimeDeviceHash(): Promise<string> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readSavedTokens(): SavedLocalToken[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_TOKENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLocalToken[]).slice(0, 10) : [];
  } catch {
    return [];
  }
}

function writeSavedTokens(list: SavedLocalToken[]): void {
  try {
    localStorage.setItem(STORAGE_SAVED_TOKENS_KEY, JSON.stringify(list.slice(0, 10)));
  } catch {
    // ignore storage limits
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CitizenPortal({ lang, counters, tokens, settings }: CitizenPortalProps) {
  const t = getTranslations(lang);

  const [savedTokens, setSavedTokens] = useState<SavedLocalToken[]>(() => readSavedTokens());
  const [activeTokenId, setActiveTokenId] = useState<string | null>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('id');
      if (fromUrl) return fromUrl;
      return localStorage.getItem(STORAGE_ACTIVE_TOKEN_KEY);
    } catch {
      return null;
    }
  });

  // Service selection state
  const [selectedReason, setSelectedReason] = useState<ServiceReason>('new_id');
  const [citizenName, setCitizenName] = useState('');
  const [priority, setPriority] = useState(false);
  const [issuingBusy, setIssuingBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  // Active ticket state
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [releaseRequested, setReleaseRequested] = useState(false);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [fallbackToken, setFallbackToken] = useState<Token | null>(null);
  const lastCalledRef = useRef<string | null>(null);

  const activeSaved = useMemo(
    () => (activeTokenId ? savedTokens.find((s) => s.id === activeTokenId) || null : null),
    [activeTokenId, savedTokens],
  );

  const activeToken: Token | null = useMemo(() => {
    if (!activeTokenId) return null;
    const live = tokens.find((tok) => tok.id === activeTokenId);
    if (live) return live;
    if (fallbackToken && fallbackToken.id === activeTokenId) return fallbackToken;
    if (activeSaved) {
      return {
        id: activeSaved.id,
        tokenNumber: activeSaved.tokenNumber,
        sequence: 1,
        serviceType: activeSaved.serviceType,
        serviceReason: activeSaved.serviceReason,
        priority: activeSaved.priority,
        citizenName: activeSaved.citizenName,
        maskedContact: t.deviceWalkInLabel,
        contactMethod: 'mobile',
        contactHash: activeSaved.contactHash,
        language: lang,
        status: 'waiting',
        recallCount: 0,
        notes: '',
      };
    }
    return null;
  }, [activeTokenId, tokens, fallbackToken, activeSaved, t.deviceWalkInLabel, lang]);

  useEffect(() => {
    if (!activeToken) return;
    const callKey = `${activeToken.id}:${activeToken.status}:${activeToken.recallCount}:${activeToken.counterNumber ?? ''}`;
    if (activeToken.status === 'called' && lastCalledRef.current !== callKey) {
      lastCalledRef.current = callKey;
      if (soundEnabled) {
        playCitizenAlert();
      }
    }
  }, [activeToken, soundEnabled]);

  const stats = useMemo(() => {
    const openIssuing = counters.filter((c) => c.type === 'issuing' && c.status === 'open').length;
    const openInfo = counters.filter((c) => c.type === 'info' && c.status === 'open').length;
    const waitingIssuing = tokens.filter((tok) => tok.serviceType === 'issuing' && tok.status === 'waiting').length;
    const waitingInfo = tokens.filter((tok) => tok.serviceType === 'info' && tok.status === 'waiting').length;
    const issuingWait =
      openIssuing > 0
        ? Math.max(settings.avgIssuingMinutes, Math.ceil((waitingIssuing * settings.avgIssuingMinutes) / openIssuing))
        : waitingIssuing * settings.avgIssuingMinutes;

    return {
      openIssuing,
      openInfo,
      totalOpen: openIssuing + openInfo,
      waitingIssuing,
      waitingInfo,
      totalWaiting: waitingIssuing + waitingInfo,
      issuingWait,
    };
  }, [counters, tokens, settings]);

  const positionInfo = useMemo(() => {
    if (!activeToken || activeToken.status !== 'waiting') {
      return { ahead: 0, estMinutes: 0 };
    }
    const sameQueue = tokens
      .filter((tok) => tok.serviceType === activeToken.serviceType && tok.status === 'waiting')
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority ? -1 : 1;
        return a.sequence - b.sequence;
      });
    const idx = sameQueue.findIndex((tok) => tok.id === activeToken.id);
    const ahead = idx >= 0 ? idx : sameQueue.length;
    const openCount =
      activeToken.serviceType === 'issuing'
        ? Math.max(1, stats.openIssuing)
        : Math.max(1, stats.openInfo);
    const avg = activeToken.serviceType === 'issuing' ? settings.avgIssuingMinutes : settings.avgInfoMinutes;
    const estMinutes = ahead === 0 ? Math.min(2, avg) : Math.ceil(((ahead + 1) * avg) / openCount);
    return { ahead, estMinutes };
  }, [activeToken, tokens, stats.openIssuing, stats.openInfo, settings]);

  async function handleIssueToken() {
    setIssueError(null);
    setIssuingBusy(true);
    try {
      const contactHash = await generateOneTimeDeviceHash();
      const walkInContact: VerifiedContact = {
        method: 'mobile',
        maskedContact: t.deviceWalkInLabel.slice(0, 40),
        contactHash,
        verifiedAt: new Date().toISOString(),
      };
      const serviceType: ServiceType = t.reasons[selectedReason].group;
      const created = await issueDigitalToken({
        verified: walkInContact,
        serviceType,
        serviceReason: selectedReason,
        priority,
        citizenName,
        language: lang,
      });

      const qrValue =
        typeof window !== 'undefined'
          ? `${window.location.origin}/?id=${encodeURIComponent(created.id)}&token=${encodeURIComponent(created.tokenNumber)}`
          : `CIVICID:${created.tokenNumber}:${created.id}`;

      const savedEntry: SavedLocalToken = {
        id: created.id,
        tokenNumber: created.tokenNumber,
        serviceType,
        serviceReason: selectedReason,
        priority,
        citizenName: citizenName.trim().slice(0, 60),
        contactHash,
        issuedAtIso: new Date().toISOString(),
        qrValue,
      };

      const nextList = [savedEntry, ...savedTokens.filter((s) => s.id !== created.id)].slice(0, 10);
      setSavedTokens(nextList);
      writeSavedTokens(nextList);

      setFallbackToken(created);
      setActiveTokenId(created.id);
      setReleaseRequested(false);
      setDownloadDone(false);
      try {
        localStorage.setItem(STORAGE_ACTIVE_TOKEN_KEY, created.id);
      } catch {
        // ignore
      }
    } catch (err) {
      console.error(err);
      setIssueError(t.errorGeneric);
    } finally {
      setIssuingBusy(false);
    }
  }

  async function handleReleaseRequest() {
    if (!activeToken) return;
    const hash = activeSaved?.contactHash || activeToken.contactHash;
    if (!hash) return;
    setReleaseBusy(true);
    try {
      await requestTokenCancellation(activeToken, hash);
      setReleaseRequested(true);
    } catch (err) {
      console.error(err);
      setIssueError(t.errorGeneric);
    } finally {
      setReleaseBusy(false);
    }
  }

  function handleTakeAnother() {
    setActiveTokenId(null);
    setFallbackToken(null);
    setReleaseRequested(false);
    setDownloadDone(false);
    try {
      localStorage.removeItem(STORAGE_ACTIVE_TOKEN_KEY);
    } catch {
      // ignore
    }
  }

  function handleOpenSavedToken(entry: SavedLocalToken) {
    setActiveTokenId(entry.id);
    setReleaseRequested(false);
    setDownloadDone(false);
    try {
      localStorage.setItem(STORAGE_ACTIVE_TOKEN_KEY, entry.id);
    } catch {
      // ignore
    }
  }

  async function handleDownloadPassPng() {
    if (!activeToken) return;
    const svgEl = document.getElementById('token-qr-svg');
    if (!svgEl) return;

    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1040;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Outer background
      ctx.fillStyle = '#F6F8FA';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ticket card
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 40, 40, 640, 960, 32);
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Header band
      ctx.fillStyle = '#0F172A';
      ctx.save();
      drawRoundedRect(ctx, 40, 40, 640, 160, 32);
      ctx.clip();
      ctx.fillRect(40, 40, 640, 160);
      ctx.restore();
      ctx.fillRect(40, 160, 640, 40);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(settings.departmentName, 360, 108);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '20px sans-serif';
      ctx.fillText(settings.branchLocation, 360, 148);

      // Service line
      ctx.fillStyle = '#475569';
      ctx.font = '600 22px sans-serif';
      const serviceTitle = t.reasons[activeToken.serviceReason].title;
      ctx.fillText(
        activeToken.priority ? `${serviceTitle} · ${t.priorityShort}` : serviceTitle,
        360,
        262,
      );

      // Giant token number
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 118px monospace';
      ctx.fillText(activeToken.tokenNumber, 360, 392);

      // Optional visitor label
      if (activeToken.citizenName) {
        ctx.fillStyle = '#334155';
        ctx.font = '500 24px sans-serif';
        ctx.fillText(activeToken.citizenName, 360, 442);
      }

      // Dashed tear divider
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(76, 488);
      ctx.lineTo(644, 488);
      ctx.stroke();
      ctx.setLineDash([]);

      // QR frame
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 180, 524, 360, 360, 20);
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.drawImage(qrImg, 204, 548, 312, 312);

      // Footer copy
      const issuedDate = activeSaved?.issuedAtIso
        ? new Date(activeSaved.issuedAtIso).toLocaleString()
        : new Date().toLocaleString();
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 20px sans-serif';
      ctx.fillText(t.showQrHint, 360, 930);

      ctx.fillStyle = '#64748B';
      ctx.font = '18px monospace';
      ctx.fillText(`${t.ticketIssuedAt}: ${issuedDate}`, 360, 968);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `CivicID-Token-${activeToken.tokenNumber}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadDone(true);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const qrValue =
    activeSaved?.qrValue ||
    (typeof window !== 'undefined' && activeToken
      ? `${window.location.origin}/?id=${encodeURIComponent(activeToken.id)}&token=${encodeURIComponent(activeToken.tokenNumber)}`
      : activeToken
        ? `CIVICID:${activeToken.tokenNumber}:${activeToken.id}`
        : 'https://civicid.queue');

  const issuedTimeLabel = activeSaved?.issuedAtIso
    ? new Date(activeSaved.issuedAtIso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left editorial civic visual (desktop) */}
        <section className="lg:col-span-5 hidden lg:flex flex-col justify-between rounded-2xl overflow-hidden bg-[#0F172A] relative min-h-[540px]">
          <img
            src="/src/assets/images/civic_hall_interior_1797867876225.jpg"
            alt="Modern identity card department service hall with six issuing counters"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/65 to-[#0F172A]/20" />
          <div className="relative z-10 p-8 flex flex-col justify-between h-full text-white">
            <div className="text-xs font-medium tracking-wide text-slate-200">
              {settings.departmentName} <span aria-hidden="true">·</span> {settings.branchLocation}
            </div>
            <div className="space-y-4">
              <h1 className="text-3xl xl:text-4xl font-bold leading-tight text-white">
                {t.heroTitle}
              </h1>
              <p className="text-sm xl:text-base text-slate-200 leading-relaxed max-w-md">
                {t.heroBody}
              </p>
              <div className="pt-4 border-t border-white/20 flex items-center gap-6 text-xs text-slate-200 tabular-nums">
                <div>
                  <div className="text-white font-mono text-xl font-semibold">{stats.openIssuing}/6</div>
                  <div className="text-slate-300 mt-0.5">{t.issuingLabel}</div>
                </div>
                <div>
                  <div className="text-white font-mono text-xl font-semibold">{stats.openInfo}/1</div>
                  <div className="text-slate-300 mt-0.5">{t.infoLabel}</div>
                </div>
                <div>
                  <div className="text-white font-mono text-xl font-semibold">{stats.totalWaiting}</div>
                  <div className="text-slate-300 mt-0.5">{t.waitingNow}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Direct One-Time QR Token Generator (no sign-in needed) */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Compact Mobile Headline */}
            <div className="lg:hidden mb-5">
              <div className="text-xs text-slate-500 mb-1">
                {settings.departmentName} <span aria-hidden="true">·</span> {settings.branchLocation}
              </div>
              <h1 className="text-2xl font-bold text-slate-900 leading-snug">{t.heroTitle}</h1>
            </div>

            {!activeToken ? (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{t.chooseServiceTitle}</h2>
                  <p className="text-sm text-slate-600 mt-1">{t.oneTimeNotice}</p>
                </div>

                {/* Issuing services */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-500">
                    {t.issuingCountersHeading} <span aria-hidden="true">·</span> {stats.waitingIssuing} {t.waitingNow}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SERVICE_REASONS.filter((r) => t.reasons[r].group === 'issuing').map((reason) => {
                      const active = selectedReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setSelectedReason(reason)}
                          className={`text-start p-3.5 rounded-xl border transition-colors min-h-[76px] ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className={`text-sm font-semibold ${active ? 'text-[#1D4ED8]' : 'text-slate-900'}`}>
                            {t.reasons[reason].title}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 leading-snug">
                            {t.reasons[reason].subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Info services */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-500">
                    {t.infoDeskHeading} <span aria-hidden="true">·</span> {stats.waitingInfo} {t.waitingNow}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SERVICE_REASONS.filter((r) => t.reasons[r].group === 'info').map((reason) => {
                      const active = selectedReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setSelectedReason(reason)}
                          className={`text-start p-3.5 rounded-xl border transition-colors min-h-[76px] ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className={`text-sm font-semibold ${active ? 'text-[#1D4ED8]' : 'text-slate-900'}`}>
                            {t.reasons[reason].title}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 leading-snug">
                            {t.reasons[reason].subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label htmlFor="citizen-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.citizenNameLabel} ({t.optional})
                    </label>
                    <input
                      id="citizen-name"
                      type="text"
                      maxLength={60}
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      placeholder={t.citizenNamePlaceholder}
                      className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                    />
                  </div>
                  <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={priority}
                      onChange={(e) => setPriority(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    />
                    <span className="text-xs leading-snug">
                      <span className="block font-semibold text-slate-900">{t.priorityToggleLabel}</span>
                      <span className="text-slate-500">{t.priorityToggleHint}</span>
                    </span>
                  </label>
                </div>

                {issueError && (
                  <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {issueError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={issuingBusy}
                  onClick={() => void handleIssueToken()}
                  className="w-full min-h-[52px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>{issuingBusy ? t.creatingToken : t.getTokenBtn}</span>
                </button>

                {/* Saved Tokens on This Device */}
                {savedTokens.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-500">{t.savedTokensHeading}</div>
                    <div className="divide-y divide-slate-100">
                      {savedTokens.slice(0, 4).map((entry) => {
                        const liveTok = tokens.find((tk) => tk.id === entry.id);
                        const statusLabel = liveTok ? t.tokenStatuses[liveTok.status] : t.savedToDevice;
                        return (
                          <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono tabular-nums font-bold text-slate-900">
                                {entry.tokenNumber}
                              </span>
                              <span className="text-xs text-slate-600 truncate">
                                {t.reasons[entry.serviceReason].title} <span aria-hidden="true">·</span> {statusLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenSavedToken(entry)}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#1D4ED8] hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              {t.openSavedToken}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Generated One-Time QR Token Pass */
              <div className="space-y-5">
                {activeToken.status === 'called' && activeToken.counterNumber && (
                  <div className="rounded-xl bg-[#1D4ED8] text-white p-5 text-center animate-call-highlight">
                    <div className="text-xs font-medium text-blue-100">{t.proceedToCounter}</div>
                    <div className="text-2xl sm:text-3xl font-bold mt-1">
                      {formatCounterLabel(activeToken.counterNumber, activeToken.serviceType, lang)}
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-slate-200 rounded-2xl p-6 bg-[#F8FAFC]">
                  <div className="space-y-3 flex-1">
                    <div className="text-xs text-slate-500">
                      {t.yourToken} <span aria-hidden="true">·</span> {t.reasons[activeToken.serviceReason].title}
                      {activeToken.priority && (
                        <>
                          {' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="text-amber-700 font-semibold">{t.priorityShort}</span>
                        </>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-5xl sm:text-6xl font-bold tracking-tight text-slate-900">
                      {activeToken.tokenNumber}
                    </div>
                    {activeToken.citizenName && (
                      <div className="text-sm font-medium text-slate-700">{activeToken.citizenName}</div>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={
                          activeToken.status === 'called'
                            ? 'font-semibold text-[#1D4ED8]'
                            : activeToken.status === 'serving' || activeToken.status === 'completed'
                              ? 'font-semibold text-emerald-700'
                              : activeToken.status === 'hold'
                                ? 'font-semibold text-amber-700'
                                : activeToken.status === 'noshow' || activeToken.status === 'cancelled'
                                  ? 'font-semibold text-red-700'
                                  : 'font-semibold text-slate-800'
                        }
                      >
                        {t.tokenStatuses[activeToken.status]}
                      </span>
                      {issuedTimeLabel && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-500 text-xs tabular-nums">
                            {t.ticketIssuedAt} {issuedTimeLabel}
                          </span>
                        </>
                      )}
                      {activeToken.counterNumber && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-800 font-medium">
                            {formatCounterLabel(activeToken.counterNumber, activeToken.serviceType, lang)}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 pt-1">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{downloadDone ? t.passDownloaded : t.savedToDevice}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <QRCodeSVG id="token-qr-svg" value={qrValue} size={136} level="M" />
                    </div>
                    <span className="text-[11px] text-slate-500 text-center max-w-[152px] leading-tight">
                      {t.showQrHint}
                    </span>
                  </div>
                </div>

                {activeToken.status === 'waiting' && (
                  <div className="grid grid-cols-2 gap-4 border-t border-b border-slate-100 py-4">
                    <div>
                      <div className="text-xs text-slate-500">{t.waitingNow}</div>
                      <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                        {positionInfo.ahead === 0 ? t.youAreNext : `${positionInfo.ahead} ${t.peopleAhead}`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">{t.estWait}</div>
                      <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                        ~{positionInfo.estMinutes} {t.minutesShort}
                      </div>
                    </div>
                  </div>
                )}

                {releaseRequested && activeToken.status === 'waiting' && (
                  <div className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t.releaseRequested}</span>
                  </div>
                )}

                {/* Primary Save-to-Device + Utility Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleDownloadPassPng()}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{t.saveToDevice}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>{t.printToken}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2"
                  >
                    {soundEnabled ? <Bell className="w-4 h-4 text-[#1D4ED8]" /> : <BellOff className="w-4 h-4 text-slate-400" />}
                    <span>{soundEnabled ? t.soundAlertOn : t.soundAlertOff}</span>
                  </button>

                  {['waiting', 'hold'].includes(activeToken.status) && !releaseRequested && (
                    <button
                      type="button"
                      disabled={releaseBusy}
                      onClick={() => void handleReleaseRequest()}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                    >
                      {t.releaseTicket}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleTakeAnother}
                    className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.takeAnotherToken}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Full-width 4-column live KPI strip below hero split */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-white p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Users className="w-3.5 h-3.5" />
            <span>{t.openCounters}</span>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {stats.totalOpen}<span className="text-slate-400 text-base font-medium"> / 7</span>
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">{t.issuingLabel} · {t.waitingNow}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {stats.waitingIssuing}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">{t.infoLabel} · {t.waitingNow}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            {stats.waitingInfo}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            <span>{t.estWait} ({t.issuingLabel})</span>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-1.5">
            ~{stats.issuingWait} <span className="text-sm font-medium text-slate-500">{t.minutesShort}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
