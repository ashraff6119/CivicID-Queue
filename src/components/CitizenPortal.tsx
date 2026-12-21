import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Mail,
  Phone,
  RotateCcw,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { playCitizenAlert } from '../lib/audio';
import { signInWithGoogle, signInWithMicrosoft } from '../lib/firebase';
import { formatCounterLabel, getTranslations } from '../lib/i18n';
import { issueDigitalToken, requestTokenCancellation } from '../lib/queueService';
import type {
  ContactMethod,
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

const SERVICE_REASONS: ServiceReason[] = [
  'new_id',
  'renewal',
  'replacement',
  'inquiry',
  'status_check',
  'documents',
];

const STORAGE_CONTACT_KEY = 'civicid_verified_contact';
const STORAGE_TOKEN_KEY = 'civicid_active_token_id';

function maskEmailAddress(email: string): string {
  const normalized = email.trim().toLowerCase();
  const [local, domain] = normalized.split('@');
  if (!local || !domain) return '***@***';
  const domainParts = domain.split('.');
  const host = domainParts[0] || '';
  const tld = domainParts.slice(1).join('.') || 'com';
  const maskedLocal = local.length <= 2 ? `${local[0]}*` : `${local[0]}***${local[local.length - 1]}`;
  const maskedHost = host.length <= 2 ? `${host[0]}*` : `${host[0]}***`;
  return `${maskedLocal}@${maskedHost}.${tld}`.slice(0, 40);
}

async function sha256EmailHash(email: string): Promise<string> {
  const normalized = `email:${email.trim().toLowerCase()}`;
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function CitizenPortal({ lang, counters, tokens, settings }: CitizenPortalProps) {
  const t = getTranslations(lang);

  const [verified, setVerified] = useState<VerifiedContact | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CONTACT_KEY);
      return raw ? (JSON.parse(raw) as VerifiedContact) : null;
    } catch {
      return null;
    }
  });

  const [activeTokenId, setActiveTokenId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_TOKEN_KEY);
    } catch {
      return null;
    }
  });

  // Verification state
  const [verifyTab, setVerifyTab] = useState<'mobile' | 'email' | 'authenticator'>('mobile');
  const [method, setMethod] = useState<ContactMethod>('mobile');
  const [contactInput, setContactInput] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedPending, setMaskedPending] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [otpLoading, setOtpLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Authenticator (TOTP) state
  const [authMode, setAuthMode] = useState<'setup' | 'existing'>('setup');
  const [authContact, setAuthContact] = useState('');
  const [totpSetupId, setTotpSetupId] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);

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
  const [fallbackToken, setFallbackToken] = useState<Token | null>(null);
  const lastCalledRef = useRef<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const activeToken = useMemo(() => {
    if (activeTokenId) {
      const live = tokens.find((tok) => tok.id === activeTokenId);
      if (live) return live;
    }
    if (verified) {
      const mine = tokens
        .filter(
          (tok) =>
            tok.contactHash === verified.contactHash &&
            ['waiting', 'called', 'serving', 'hold'].includes(tok.status),
        )
        .sort((a, b) => (b.sequence || 0) - (a.sequence || 0))[0];
      if (mine) return mine;
    }
    return fallbackToken && activeTokenId === fallbackToken.id ? fallbackToken : null;
  }, [activeTokenId, tokens, verified, fallbackToken]);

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
    const infoWait =
      openInfo > 0
        ? Math.max(settings.avgInfoMinutes, Math.ceil((waitingInfo * settings.avgInfoMinutes) / openInfo))
        : waitingInfo * settings.avgInfoMinutes;

    return {
      openIssuing,
      openInfo,
      totalOpen: openIssuing + openInfo,
      waitingIssuing,
      waitingInfo,
      totalWaiting: waitingIssuing + waitingInfo,
      issuingWait,
      infoWait,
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

  const currentStep: 'verify' | 'service' | 'ticket' = activeToken
    ? 'ticket'
    : verified
      ? 'service'
      : 'verify';

  async function handleRequestOtp(e?: FormEvent) {
    if (e) e.preventDefault();
    setOtpError(null);
    setOtpLoading(true);
    try {
      const resp = await fetch('/api/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, contact: contactInput }),
      });
      const data = (await resp.json()) as {
        error?: string;
        challengeId?: string;
        maskedContact?: string;
        cooldownSeconds?: number;
        previewCode?: string;
      };
      if (!resp.ok || !data.challengeId) {
        setOtpError(data.error || t.errorGeneric);
        return;
      }
      setChallengeId(data.challengeId);
      setMaskedPending(data.maskedContact || null);
      setPreviewCode(data.previewCode || null);
      setCooldown(data.cooldownSeconds || 30);
      setOtpInput('');
    } catch {
      setOtpError(t.errorGeneric);
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setOtpError(null);
    setOtpLoading(true);
    try {
      const resp = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: otpInput }),
      });
      const data = (await resp.json()) as {
        error?: string;
        verified?: boolean;
        method?: ContactMethod;
        maskedContact?: string;
        contactHash?: string;
        verifiedAt?: string;
      };
      if (!resp.ok || !data.verified || !data.contactHash || !data.maskedContact || !data.method) {
        setOtpError(data.error || t.errorGeneric);
        return;
      }
      const nextVerified: VerifiedContact = {
        method: data.method,
        maskedContact: data.maskedContact,
        contactHash: data.contactHash,
        verifiedAt: data.verifiedAt || new Date().toISOString(),
      };
      setVerified(nextVerified);
      setChallengeId(null);
      setPreviewCode(null);
      setOtpInput('');
      try {
        localStorage.setItem(STORAGE_CONTACT_KEY, JSON.stringify(nextVerified));
      } catch {
        // ignore storage restrictions
      }
    } catch {
      setOtpError(t.errorGeneric);
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleGoogleCitizenSignIn() {
    setOtpError(null);
    setGoogleLoading(true);
    try {
      const cred = await signInWithGoogle();
      const email = cred.user.email?.trim().toLowerCase();
      if (!email) {
        setOtpError(t.googleSignInError);
        return;
      }
      const contactHash = await sha256EmailHash(email);
      const maskedContact = maskEmailAddress(email);
      const nextVerified: VerifiedContact = {
        method: 'email',
        maskedContact,
        contactHash,
        verifiedAt: new Date().toISOString(),
      };
      setVerified(nextVerified);
      setChallengeId(null);
      setPreviewCode(null);
      setOtpInput('');
      if (cred.user.displayName && !citizenName.trim()) {
        setCitizenName(cred.user.displayName.split(' ')[0].slice(0, 60));
      }
      try {
        localStorage.setItem(STORAGE_CONTACT_KEY, JSON.stringify(nextVerified));
      } catch {
        // ignore storage restrictions
      }
    } catch {
      setOtpError(t.googleSignInError);
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleMicrosoftCitizenSignIn() {
    setOtpError(null);
    setMicrosoftLoading(true);
    try {
      const cred = await signInWithMicrosoft();
      const email = cred.user.email?.trim().toLowerCase();
      if (!email) {
        setOtpError(t.microsoftSignInError);
        return;
      }
      const contactHash = await sha256EmailHash(email);
      const maskedContact = maskEmailAddress(email);
      const nextVerified: VerifiedContact = {
        method: 'email',
        maskedContact,
        contactHash,
        verifiedAt: new Date().toISOString(),
      };
      setVerified(nextVerified);
      setChallengeId(null);
      setPreviewCode(null);
      setOtpInput('');
      if (cred.user.displayName && !citizenName.trim()) {
        setCitizenName(cred.user.displayName.split(' ')[0].slice(0, 60));
      }
      try {
        localStorage.setItem(STORAGE_CONTACT_KEY, JSON.stringify(nextVerified));
      } catch {
        // ignore storage restrictions
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setOtpError(t.microsoftNotEnabled);
      } else {
        setOtpError(t.microsoftSignInError);
      }
    } finally {
      setMicrosoftLoading(false);
    }
  }

  async function handleStartTotpSetup(e: FormEvent) {
    e.preventDefault();
    setOtpError(null);
    setTotpLoading(true);
    try {
      const resp = await fetch('/api/totp/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: authContact }),
      });
      const data = (await resp.json()) as {
        error?: string;
        alreadyEnrolled?: boolean;
        setupId?: string;
        secretBase32?: string;
        otpauthUri?: string;
      };
      if (!resp.ok || !data.setupId || !data.otpauthUri || !data.secretBase32) {
        if (data.alreadyEnrolled) {
          setAuthMode('existing');
        }
        setOtpError(data.error || t.errorGeneric);
        return;
      }
      setTotpSetupId(data.setupId);
      setTotpSecret(data.secretBase32);
      setTotpUri(data.otpauthUri);
      setTotpCodeInput('');
      setKeyCopied(false);
    } catch {
      setOtpError(t.errorGeneric);
    } finally {
      setTotpLoading(false);
    }
  }

  async function handleVerifyTotp(e: FormEvent) {
    e.preventDefault();
    setOtpError(null);
    setTotpLoading(true);
    try {
      const isSetupVerify = authMode === 'setup' && totpSetupId;
      const resp = await fetch(isSetupVerify ? '/api/totp/verify-setup' : '/api/totp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSetupVerify
            ? { setupId: totpSetupId, code: totpCodeInput }
            : { contact: authContact, code: totpCodeInput },
        ),
      });
      const data = (await resp.json()) as {
        error?: string;
        verified?: boolean;
        method?: ContactMethod;
        maskedContact?: string;
        contactHash?: string;
        verifiedAt?: string;
      };
      if (!resp.ok || !data.verified || !data.contactHash || !data.maskedContact || !data.method) {
        setOtpError(data.error || t.errorGeneric);
        return;
      }
      const nextVerified: VerifiedContact = {
        method: data.method,
        maskedContact: data.maskedContact,
        contactHash: data.contactHash,
        verifiedAt: data.verifiedAt || new Date().toISOString(),
      };
      setVerified(nextVerified);
      setTotpSetupId(null);
      setTotpSecret(null);
      setTotpUri(null);
      setTotpCodeInput('');
      try {
        localStorage.setItem(STORAGE_CONTACT_KEY, JSON.stringify(nextVerified));
      } catch {
        // ignore storage restrictions
      }
    } catch {
      setOtpError(t.errorGeneric);
    } finally {
      setTotpLoading(false);
    }
  }

  async function handleCopyTotpKey() {
    if (!totpSecret) return;
    try {
      await navigator.clipboard.writeText(totpSecret);
      setKeyCopied(true);
      window.setTimeout(() => setKeyCopied(false), 2000);
    } catch {
      // ignore if clipboard unavailable
    }
  }

  function handleResetContact() {
    setVerified(null);
    setChallengeId(null);
    setPreviewCode(null);
    setOtpInput('');
    setTotpSetupId(null);
    setTotpSecret(null);
    setTotpUri(null);
    setTotpCodeInput('');
    setOtpError(null);
    try {
      localStorage.removeItem(STORAGE_CONTACT_KEY);
    } catch {
      // ignore
    }
  }

  async function handleIssueToken() {
    if (!verified) return;
    setIssueError(null);
    setIssuingBusy(true);
    try {
      const serviceType: ServiceType = t.reasons[selectedReason].group;
      const created = await issueDigitalToken({
        verified,
        serviceType,
        serviceReason: selectedReason,
        priority,
        citizenName,
        language: lang,
      });
      setFallbackToken(created);
      setActiveTokenId(created.id);
      setReleaseRequested(false);
      try {
        localStorage.setItem(STORAGE_TOKEN_KEY, created.id);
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
    if (!activeToken || !verified) return;
    setReleaseBusy(true);
    try {
      await requestTokenCancellation(activeToken, verified.contactHash);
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
    try {
      localStorage.removeItem(STORAGE_TOKEN_KEY);
    } catch {
      // ignore
    }
  }

  const shareUrl =
    typeof window !== 'undefined' && activeToken
      ? `${window.location.origin}/?token=${encodeURIComponent(activeToken.tokenNumber)}`
      : 'https://civicid.queue';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left editorial civic visual (desktop-first context, compact on mobile) */}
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

        {/* Right interactive Citizen Workflow */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Compact Mobile Headline */}
            <div className="lg:hidden mb-5">
              <div className="text-xs text-slate-500 mb-1">
                {settings.departmentName} <span aria-hidden="true">·</span> {settings.branchLocation}
              </div>
              <h1 className="text-2xl font-bold text-slate-900 leading-snug">{t.heroTitle}</h1>
            </div>

            {/* Clean Step Progress Bar */}
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4 mb-6 text-xs font-medium overflow-x-auto">
              {[
                { key: 'verify', label: t.stepVerify },
                { key: 'service', label: t.stepService },
                { key: 'ticket', label: t.stepTicket },
              ].map((step, idx) => {
                const isActive = currentStep === step.key;
                const isDone =
                  (step.key === 'verify' && (currentStep === 'service' || currentStep === 'ticket')) ||
                  (step.key === 'service' && currentStep === 'ticket');
                return (
                  <div key={step.key} className="flex items-center gap-2 whitespace-nowrap shrink-0">
                    {idx > 0 && <span className="text-slate-300" aria-hidden="true">/</span>}
                    <span
                      className={
                        isActive
                          ? 'text-[#1D4ED8] font-semibold'
                          : isDone
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* STEP 1: OTP Verification */}
            {currentStep === 'verify' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{t.verifyTitle}</h2>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{t.verifySubtitle}</p>
                </div>

                {/* 3-Way Verification Toggle: Mobile / Email (Google, Microsoft, OTP) / Authenticator */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyTab('mobile');
                      setMethod('mobile');
                      setChallengeId(null);
                      setPreviewCode(null);
                      setOtpError(null);
                    }}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap px-2 ${
                      verifyTab === 'mobile'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.methodMobile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyTab('email');
                      setMethod('email');
                      setChallengeId(null);
                      setPreviewCode(null);
                      setOtpError(null);
                    }}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap px-2 ${
                      verifyTab === 'email'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.methodEmail}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyTab('authenticator');
                      setChallengeId(null);
                      setPreviewCode(null);
                      setOtpError(null);
                    }}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap px-2 ${
                      verifyTab === 'authenticator'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.methodAuthenticator}</span>
                  </button>
                </div>

                {verifyTab === 'authenticator' ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('setup');
                          setOtpError(null);
                          setTotpCodeInput('');
                        }}
                        className={`flex-1 min-h-[38px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap px-2 ${
                          authMode === 'setup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.authSetupTab}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('existing');
                          setOtpError(null);
                          setTotpCodeInput('');
                        }}
                        className={`flex-1 min-h-[38px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap px-2 ${
                          authMode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.authExistingTab}
                      </button>
                    </div>

                    {authMode === 'setup' && !totpSetupId ? (
                      <form onSubmit={handleStartTotpSetup} className="space-y-4">
                        <p className="text-xs text-slate-600 leading-relaxed">{t.authMemoryNote}</p>
                        <div>
                          <label htmlFor="auth-contact" className="block text-sm font-medium text-slate-700 mb-1.5">
                            {t.authContactLabel}
                          </label>
                          <input
                            id="auth-contact"
                            type="text"
                            required
                            value={authContact}
                            onChange={(e) => setAuthContact(e.target.value)}
                            placeholder={t.authContactPlaceholder}
                            className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                          />
                        </div>

                        {otpError && (
                          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                            {otpError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={totpLoading || authContact.trim().length < 5}
                          className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
                        >
                          {totpLoading ? t.loading : t.authStartSetup}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyTotp} className="space-y-4">
                        {authMode === 'setup' && totpUri && totpSecret && (
                          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row items-center gap-4">
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shrink-0">
                              <QRCodeSVG value={totpUri} size={136} level="M" />
                            </div>
                            <div className="space-y-2 text-center sm:text-start flex-1 min-w-0">
                              <p className="text-xs text-slate-700 leading-relaxed">{t.authScanQrHint}</p>
                              <div className="font-mono text-xs text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-2 break-all select-all">
                                {totpSecret}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyTotpKey()}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                              >
                                {keyCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{keyCopied ? t.authKeyCopied : t.authCopyKey}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {authMode === 'existing' && (
                          <div>
                            <label htmlFor="auth-contact-existing" className="block text-sm font-medium text-slate-700 mb-1.5">
                              {t.authContactLabel}
                            </label>
                            <input
                              id="auth-contact-existing"
                              type="text"
                              required
                              value={authContact}
                              onChange={(e) => setAuthContact(e.target.value)}
                              placeholder={t.authContactPlaceholder}
                              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                            />
                          </div>
                        )}

                        <div>
                          <label htmlFor="totp-code" className="block text-sm font-medium text-slate-700 mb-1.5">
                            {t.authEnterCodeLabel}
                          </label>
                          <input
                            id="totp-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            pattern="\d{6}"
                            required
                            value={totpCodeInput}
                            onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="w-full min-h-[54px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-2xl font-mono tabular-nums tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                          />
                        </div>

                        {otpError && (
                          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                            {otpError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={totpLoading || totpCodeInput.length !== 6}
                          className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
                        >
                          {totpLoading ? t.verifyingOtp : t.authVerifyBtn}
                        </button>
                      </form>
                    )}
                  </div>
                ) : !challengeId ? (
                  <div className="space-y-4">
                    {verifyTab === 'email' && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={googleLoading || microsoftLoading || otpLoading}
                            onClick={() => void handleGoogleCitizenSignIn()}
                            className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40"
                          >
                            <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                            </svg>
                            <span className="truncate">{googleLoading ? t.signingInGoogle : t.continueWithGoogle}</span>
                          </button>

                          <button
                            type="button"
                            disabled={googleLoading || microsoftLoading || otpLoading}
                            onClick={() => void handleMicrosoftCitizenSignIn()}
                            className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40"
                          >
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                              <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                              <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                              <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                              <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                            </svg>
                            <span className="truncate">{microsoftLoading ? t.signingInMicrosoft : t.continueWithMicrosoft}</span>
                          </button>
                        </div>

                        <div className="relative flex items-center py-0.5">
                          <div className="flex-grow border-t border-slate-200" />
                          <span className="mx-3 text-xs text-slate-500 whitespace-nowrap shrink-0">
                            {t.orUseEmailOtp}
                          </span>
                          <div className="flex-grow border-t border-slate-200" />
                        </div>
                      </>
                    )}

                    <form onSubmit={handleRequestOtp} className="space-y-4">
                      <div>
                        <label htmlFor="citizen-contact" className="block text-sm font-medium text-slate-700 mb-1.5">
                          {method === 'mobile' ? t.methodMobile : t.methodEmail}
                        </label>
                        <input
                          id="citizen-contact"
                          type={method === 'mobile' ? 'tel' : 'email'}
                          inputMode={method === 'mobile' ? 'tel' : 'email'}
                          autoComplete={method === 'mobile' ? 'tel' : 'email'}
                          required
                          value={contactInput}
                          onChange={(e) => setContactInput(e.target.value)}
                          placeholder={method === 'mobile' ? t.mobilePlaceholder : t.emailPlaceholder}
                          className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                        />
                      </div>

                      {otpError && (
                        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                          {otpError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={otpLoading || googleLoading || microsoftLoading || contactInput.trim().length < 5}
                        className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                      >
                        <span>{otpLoading ? t.sendingOtp : t.sendOtp}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    </form>
                  </div>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="flex items-center justify-between text-sm text-slate-600">
                      <span>
                        {t.otpSentTo}{' '}
                        <strong className="font-mono text-slate-900">{maskedPending}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setChallengeId(null);
                          setPreviewCode(null);
                          setOtpError(null);
                        }}
                        className="text-[#1D4ED8] hover:underline font-medium whitespace-nowrap shrink-0"
                      >
                        {t.changeContact}
                      </button>
                    </div>

                    {previewCode && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center justify-between gap-4">
                        <div className="text-xs text-amber-900 space-y-1">
                          <div className="font-semibold">{t.otpPreviewTitle}</div>
                          <p className="text-amber-800">{t.otpPreviewNote}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOtpInput(previewCode)}
                          className="font-mono tabular-nums text-xl font-bold text-amber-950 bg-white border border-amber-300 px-3.5 py-2 rounded-lg hover:bg-amber-100 transition-colors shrink-0"
                          title="Tap to autofill code"
                        >
                          {previewCode}
                        </button>
                      </div>
                    )}

                    <div>
                      <label htmlFor="citizen-otp" className="block text-sm font-medium text-slate-700 mb-1.5">
                        {t.enterOtpLabel}
                      </label>
                      <input
                        id="citizen-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        pattern="\d{6}"
                        required
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full min-h-[54px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-2xl font-mono tabular-nums tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                      />
                    </div>

                    {otpError && (
                      <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                        {otpError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={otpLoading || otpInput.length !== 6}
                      className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
                    >
                      {otpLoading ? t.verifyingOtp : t.verifyOtp}
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={cooldown > 0 || otpLoading}
                        onClick={() => void handleRequestOtp()}
                        className="text-xs font-medium text-slate-600 hover:text-[#1D4ED8] disabled:text-slate-400"
                      >
                        {cooldown > 0 ? `${t.resendOtp} (${cooldown}s)` : t.resendOtp}
                      </button>
                    </div>
                  </form>
                )}

                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <strong className="text-slate-700">{t.lookupExistingTitle}</strong> {t.lookupExistingHint}
                </p>
              </div>
            )}

            {/* STEP 2: Service Selection */}
            {currentStep === 'service' && verified && (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{t.chooseServiceTitle}</h2>
                    <p className="text-sm text-slate-600 mt-1">{t.chooseServiceSubtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetContact}
                    className="text-xs text-slate-500 hover:text-slate-900 underline whitespace-nowrap shrink-0 mt-1"
                  >
                    {t.changeContact}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {t.verifiedAs}: <span className="font-mono">{verified.maskedContact}</span>
                  </span>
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
                  className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>{issuingBusy ? t.creatingToken : t.getTokenBtn}</span>
                </button>
              </div>
            )}

            {/* STEP 3: Digital Boarding-Pass Token */}
            {currentStep === 'ticket' && activeToken && (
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
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={
                          activeToken.status === 'called'
                            ? 'font-semibold text-[#1D4ED8]'
                            : activeToken.status === 'serving'
                              ? 'font-semibold text-emerald-700'
                              : activeToken.status === 'hold'
                                ? 'font-semibold text-amber-700'
                                : activeToken.status === 'completed'
                                  ? 'font-semibold text-emerald-700'
                                  : activeToken.status === 'noshow' || activeToken.status === 'cancelled'
                                    ? 'font-semibold text-red-700'
                                    : 'font-semibold text-slate-800'
                        }
                      >
                        {t.tokenStatuses[activeToken.status]}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600 font-mono text-xs">{activeToken.maskedContact}</span>
                      {activeToken.counterNumber && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-800 font-medium">
                            {formatCounterLabel(activeToken.counterNumber, activeToken.serviceType, lang)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <QRCodeSVG value={shareUrl} size={96} level="M" />
                    </div>
                    <span className="text-[11px] text-slate-500 text-center max-w-[120px] leading-tight">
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

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2"
                  >
                    {soundEnabled ? <Bell className="w-4 h-4 text-[#1D4ED8]" /> : <BellOff className="w-4 h-4 text-slate-400" />}
                    <span>{soundEnabled ? t.soundAlertOn : t.soundAlertOff}</span>
                  </button>

                  {['waiting', 'hold'].includes(activeToken.status) && !releaseRequested && (
                    <button
                      type="button"
                      disabled={releaseBusy}
                      onClick={() => void handleReleaseRequest()}
                      className="min-h-[44px] px-4 py-2 rounded-lg border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
                    >
                      {t.releaseTicket}
                    </button>
                  )}

                  {['completed', 'noshow', 'cancelled'].includes(activeToken.status) && (
                    <button
                      type="button"
                      onClick={handleTakeAnother}
                      className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{t.takeAnotherToken}</span>
                    </button>
                  )}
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
