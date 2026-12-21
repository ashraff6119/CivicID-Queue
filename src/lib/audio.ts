import { buildAnnouncementText, getLanguageMeta } from './i18n';
import type { LanguageCode, ServiceType } from '../types/queue';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Plays a gentle 3-tone civic hall chime (no external audio assets required).
 */
export async function playHallChime(volume = 0.25): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [
    { freq: 659.25, start: 0, duration: 0.35 },    // E5
    { freq: 554.37, start: 0.22, duration: 0.35 }, // C#5
    { freq: 440.0, start: 0.44, duration: 0.55 },  // A4
  ];

  const now = ctx.currentTime;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    gain.gain.setValueAtTime(0.0001, now + n.start);
    gain.gain.linearRampToValueAtTime(volume, now + n.start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + n.start);
    osc.stop(now + n.start + n.duration + 0.02);
  }

  await new Promise((resolve) => setTimeout(resolve, 950));
}

function speakOnce(text: string, speechLang: string, rate = 0.92): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = speechLang.split('-')[0].toLowerCase();
    const exactMatch = voices.find((v) => v.lang.toLowerCase() === speechLang.toLowerCase());
    const prefixMatch = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (exactMatch || prefixMatch) {
      utterance.voice = exactMatch || prefixMatch || null;
    }

    const timeout = window.setTimeout(resolve, 6500);
    utterance.onend = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    utterance.onerror = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    window.speechSynthesis.speak(utterance);
  });
}

let announcementQueue: Promise<void> = Promise.resolve();

export function announceTokenCall(options: {
  tokenNumber: string;
  counterNumber: number;
  serviceType: ServiceType;
  language: LanguageCode;
  bilingual?: boolean;
}): void {
  announcementQueue = announcementQueue.then(async () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    await playHallChime(0.28);

    const primaryMeta = getLanguageMeta(options.language);
    const primaryText = buildAnnouncementText(
      options.tokenNumber,
      options.counterNumber,
      options.serviceType,
      options.language,
    );
    await speakOnce(primaryText, primaryMeta.speechLang);

    if (options.bilingual && options.language !== 'en') {
      await new Promise((r) => setTimeout(r, 250));
      const englishText = buildAnnouncementText(
        options.tokenNumber,
        options.counterNumber,
        options.serviceType,
        'en',
      );
      await speakOnce(englishText, 'en-US');
    }
  });
}

export function playCitizenAlert(): void {
  void playHallChime(0.32);
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([220, 120, 220]);
    } catch {
      // ignore if unsupported
    }
  }
}
