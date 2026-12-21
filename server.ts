import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const OTP_SECRET = process.env.OTP_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_HOUR = 12;

type OtpMethod = 'mobile' | 'email';

interface OtpChallenge {
  id: string;
  method: OtpMethod;
  normalizedContact: string;
  maskedContact: string;
  contactHash: string;
  codeHmac: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

const challenges = new Map<string, OtpChallenge>();
const lastRequestByContact = new Map<string, number>();
const hourlyRequestsByContact = new Map<string, number[]>();

function normalizeContact(method: OtpMethod, raw: string): string {
  const trimmed = raw.trim();
  if (method === 'email') {
    return trimmed.toLowerCase();
  }
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : digits;
}

function validateContact(method: OtpMethod, normalized: string): boolean {
  if (method === 'email') {
    return normalized.length >= 5 && normalized.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  }
  const digits = normalized.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function maskContact(method: OtpMethod, normalized: string): string {
  if (method === 'email') {
    const [local, domain] = normalized.split('@');
    if (!local || !domain) return '***@***';
    const domainParts = domain.split('.');
    const host = domainParts[0] || '';
    const tld = domainParts.slice(1).join('.') || 'com';
    const maskedLocal = local.length <= 2 ? `${local[0]}*` : `${local[0]}***${local[local.length - 1]}`;
    const maskedHost = host.length <= 2 ? `${host[0]}*` : `${host[0]}***`;
    return `${maskedLocal}@${maskedHost}.${tld}`.slice(0, 40);
  }
  const digits = normalized.replace(/\D/g, '');
  const last4 = digits.slice(-4);
  return `•••• ${last4}`.slice(0, 40);
}

function hmacOtp(challengeId: string, code: string): string {
  return crypto.createHmac('sha256', OTP_SECRET).update(`${challengeId}:${code}`).digest('hex');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function cleanupExpired() {
  const now = Date.now();
  for (const [id, entry] of challenges.entries()) {
    if (entry.expiresAt < now) challenges.delete(id);
  }
  for (const [key, ts] of hourlyRequestsByContact.entries()) {
    const recent = ts.filter((t) => now - t < 60 * 60 * 1000);
    if (recent.length === 0) hourlyRequestsByContact.delete(key);
    else hourlyRequestsByContact.set(key, recent);
  }
}

setInterval(cleanupExpired, 60 * 1000).unref();

async function sendExternalSms(to: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) return false;

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const body = new URLSearchParams({
    To: to.startsWith('+') ? to : `+${to}`,
    From: from,
    Body: `CivicID Queue verification code: ${code}. Valid for 5 minutes.`,
  });

  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!resp.ok) {
    throw new Error('SMS gateway rejected delivery.');
  }
  return true;
}

async function sendExternalEmail(to: string, code: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const from = process.env.RESEND_FROM_EMAIL?.trim() || 'CivicID Queue <onboarding@resend.dev>';

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'CivicID Queue Verification Code',
      text: `Your Identity Card Department verification code is: ${code}\n\nThis code expires in 5 minutes.`,
    }),
  });

  if (!resp.ok) {
    const status = resp.status;
    console.error(`Resend email delivery rejected with HTTP ${status}.`);
    if (status === 403) {
      throw new Error('Resend rejected the recipient. With onboarding@resend.dev you can only send to your Resend account email until you verify a custom domain and set RESEND_FROM_EMAIL.');
    }
    throw new Error('Email gateway rejected delivery.');
  }
  return true;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/otp/request', async (req, res) => {
    try {
      const methodRaw = req.body?.method;
      const contactRaw = req.body?.contact;

      if (methodRaw !== 'mobile' && methodRaw !== 'email') {
        res.status(400).json({ error: 'Choose mobile or email verification.' });
        return;
      }
      if (typeof contactRaw !== 'string' || contactRaw.trim().length === 0) {
        res.status(400).json({ error: 'Enter a valid mobile number or email address.' });
        return;
      }

      const method: OtpMethod = methodRaw;
      const normalized = normalizeContact(method, contactRaw);
      if (!validateContact(method, normalized)) {
        res.status(400).json({
          error:
            method === 'mobile'
              ? 'Enter a valid mobile number (7 to 15 digits).'
              : 'Enter a valid email address.',
        });
        return;
      }

      const contactKey = `${method}:${normalized}`;
      const now = Date.now();
      const lastTs = lastRequestByContact.get(contactKey) || 0;
      if (now - lastTs < RESEND_COOLDOWN_MS) {
        const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - (now - lastTs)) / 1000);
        res.status(429).json({ error: `Please wait ${retryAfter}s before requesting another code.`, retryAfter });
        return;
      }

      const recentList = (hourlyRequestsByContact.get(contactKey) || []).filter((t) => now - t < 60 * 60 * 1000);
      if (recentList.length >= MAX_REQUESTS_PER_HOUR) {
        res.status(429).json({ error: 'Too many verification attempts. Please try again later.' });
        return;
      }

      const challengeId = crypto.randomBytes(16).toString('hex');
      const code = String(crypto.randomInt(100000, 1000000));
      const masked = maskContact(method, normalized);
      const contactHash = sha256Hex(contactKey);

      let sentExternally = false;
      try {
        sentExternally = method === 'mobile'
          ? await sendExternalSms(normalized, code)
          : await sendExternalEmail(normalized, code);
      } catch (err) {
        const message =
          err instanceof Error && err.message.startsWith('Resend rejected')
            ? err.message
            : 'Could not reach the messaging gateway. Please try again.';
        res.status(502).json({ error: message });
        return;
      }

      challenges.set(challengeId, {
        id: challengeId,
        method,
        normalizedContact: normalized,
        maskedContact: masked,
        contactHash,
        codeHmac: hmacOtp(challengeId, code),
        expiresAt: now + OTP_TTL_MS,
        attempts: 0,
        createdAt: now,
      });

      lastRequestByContact.set(contactKey, now);
      hourlyRequestsByContact.set(contactKey, [...recentList, now]);

      res.json({
        challengeId,
        method,
        maskedContact: masked,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
        deliveryMode: sentExternally ? 'gateway' : 'preview',
        ...(sentExternally ? {} : { previewCode: code }),
      });
    } catch {
      res.status(500).json({ error: 'Could not generate verification code.' });
    }
  });

  app.post('/api/otp/verify', (req, res) => {
    const challengeId = req.body?.challengeId;
    const codeRaw = req.body?.code;

    if (typeof challengeId !== 'string' || !/^[a-f0-9]{32}$/.test(challengeId)) {
      res.status(400).json({ error: 'Invalid verification session.' });
      return;
    }
    if (typeof codeRaw !== 'string' || !/^\d{6}$/.test(codeRaw.trim())) {
      res.status(400).json({ error: 'Enter the 6-digit verification code.' });
      return;
    }

    const challenge = challenges.get(challengeId);
    if (!challenge) {
      res.status(404).json({ error: 'Verification code expired. Please request a new one.' });
      return;
    }

    if (Date.now() > challenge.expiresAt) {
      challenges.delete(challengeId);
      res.status(410).json({ error: 'Verification code expired. Please request a new one.' });
      return;
    }

    if (challenge.attempts >= MAX_ATTEMPTS) {
      challenges.delete(challengeId);
      res.status(429).json({ error: 'Too many incorrect attempts. Please request a new code.' });
      return;
    }

    const expected = Buffer.from(challenge.codeHmac, 'hex');
    const actual = Buffer.from(hmacOtp(challengeId, codeRaw.trim()), 'hex');

    const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    if (!match) {
      challenge.attempts += 1;
      const remaining = MAX_ATTEMPTS - challenge.attempts;
      if (remaining <= 0) {
        challenges.delete(challengeId);
        res.status(429).json({ error: 'Too many incorrect attempts. Please request a new code.' });
        return;
      }
      res.status(401).json({ error: `Incorrect code. ${remaining} attempt(s) remaining.` });
      return;
    }

    challenges.delete(challengeId);

    res.json({
      verified: true,
      method: challenge.method,
      maskedContact: challenge.maskedContact,
      contactHash: challenge.contactHash,
      verifiedAt: new Date().toISOString(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicID Queue server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
