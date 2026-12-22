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

// RFC 6238 TOTP (compatible with Google Authenticator, Microsoft Authenticator, Authy)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_ISSUER = 'CivicID Queue';
const TOTP_SETUP_TTL_MS = 10 * 60 * 1000;

interface PendingTotpSetup {
  id: string;
  method: OtpMethod;
  normalizedContact: string;
  maskedContact: string;
  contactHash: string;
  secretBase32: string;
  expiresAt: number;
  attempts: number;
}

interface EnrolledTotp {
  method: OtpMethod;
  maskedContact: string;
  contactHash: string;
  secretBase32: string;
  enrolledAt: number;
  failedAttempts: number;
  lockUntil: number;
}

const pendingTotpSetups = new Map<string, PendingTotpSetup>();
const enrolledTotps = new Map<string, EnrolledTotp>();

// Staff Portal Authentication (scrypt-hashed credentials + in-memory Bearer sessions)
type StaffRole = 'admin' | 'agent';

interface FixedStaffDefinition {
  username: string;
  displayName: string;
  role: StaffRole;
  assignedCounterId: string | null;
}

const FIXED_STAFF_ACCOUNTS: FixedStaffDefinition[] = [
  { username: 'admin', displayName: 'Department Admin', role: 'admin', assignedCounterId: null },
  { username: 'counter1', displayName: 'Counter 1', role: 'agent', assignedCounterId: 'counter-1' },
  { username: 'counter2', displayName: 'Counter 2', role: 'agent', assignedCounterId: 'counter-2' },
  { username: 'counter3', displayName: 'Counter 3', role: 'agent', assignedCounterId: 'counter-3' },
  { username: 'counter4', displayName: 'Counter 4', role: 'agent', assignedCounterId: 'counter-4' },
  { username: 'counter5', displayName: 'Counter 5', role: 'agent', assignedCounterId: 'counter-5' },
  { username: 'counter6', displayName: 'Counter 6', role: 'agent', assignedCounterId: 'counter-6' },
  { username: 'info', displayName: 'Information Desk', role: 'agent', assignedCounterId: 'counter-info' },
];

const FIXED_STAFF_MAP = new Map<string, FixedStaffDefinition>(
  FIXED_STAFF_ACCOUNTS.map((a) => [a.username, a]),
);

interface StaffUserRecord {
  username: string;
  displayName: string;
  role: StaffRole;
  assignedCounterId: string | null;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
}

interface StaffSession {
  token: string;
  username: string;
  displayName: string;
  role: StaffRole;
  assignedCounterId: string | null;
  expiresAt: number;
}

const STAFF_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const staffUsers = new Map<string, StaffUserRecord>();
const staffSessions = new Map<string, StaffSession>();
const loginFailures = new Map<string, { count: number; lockUntil: number }>();

function hashPasswordScrypt(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return { saltHex: salt.toString('hex'), hashHex: hash.toString('hex') };
}

function verifyPasswordScrypt(password: string, saltHex: string, expectedHashHex: string): boolean {
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function getEnvAdminConfig(): { username: string; password: string } | null {
  const u = process.env.STAFF_ADMIN_USERNAME?.trim();
  const p = process.env.STAFF_ADMIN_PASSWORD;
  if (u && p && p.length >= 4) {
    return { username: u.toLowerCase(), password: p };
  }
  return null;
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  const maxLen = Math.max(ab.length, bb.length, 1);
  const ap = Buffer.alloc(maxLen);
  const bp = Buffer.alloc(maxLen);
  ab.copy(ap);
  bb.copy(bp);
  return ab.length === bb.length && crypto.timingSafeEqual(ap, bp);
}

function createStaffSession(user: {
  username: string;
  displayName: string;
  role: StaffRole;
  assignedCounterId: string | null;
}): StaffSession {
  const token = crypto.randomBytes(32).toString('hex');
  const session: StaffSession = {
    token,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    assignedCounterId: user.assignedCounterId,
    expiresAt: Date.now() + STAFF_SESSION_TTL_MS,
  };
  staffSessions.set(token, session);
  return session;
}

function extractStaffSession(req: express.Request): StaffSession | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const session = staffSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    staffSessions.delete(token);
    return null;
  }
  return session;
}

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(encoded: string): Buffer {
  const clean = encoded.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpAtCounter(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(secretBase32: string, userCode: string): boolean {
  const clean = userCode.trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const actualBuf = Buffer.from(clean, 'utf8');
  const currentStep = Math.floor(Date.now() / 30000);
  let matched = false;
  for (let delta = -1; delta <= 1; delta++) {
    const expected = generateTotpAtCounter(secretBase32, currentStep + delta);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      matched = true;
    }
  }
  return matched;
}

function inferContactMethod(raw: string): OtpMethod {
  return raw.includes('@') ? 'email' : 'mobile';
}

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
  for (const [id, setup] of pendingTotpSetups.entries()) {
    if (setup.expiresAt < now) pendingTotpSetups.delete(id);
  }
  for (const [token, session] of staffSessions.entries()) {
    if (session.expiresAt < now) staffSessions.delete(token);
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

  // Google Authenticator / Microsoft Authenticator (RFC 6238 TOTP)
  app.post('/api/totp/setup', (req, res) => {
    const contactRaw = req.body?.contact;
    if (typeof contactRaw !== 'string' || contactRaw.trim().length < 5) {
      res.status(400).json({ error: 'Enter your email address or mobile number.' });
      return;
    }

    const method = inferContactMethod(contactRaw.trim());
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
    const contactHash = sha256Hex(contactKey);
    const maskedContact = maskContact(method, normalized);

    if (enrolledTotps.has(contactHash)) {
      res.status(409).json({
        error: 'An Authenticator app is already linked to this contact. Switch to "Already set up" to enter your 6-digit code.',
        alreadyEnrolled: true,
      });
      return;
    }

    const setupId = crypto.randomBytes(16).toString('hex');
    const secretBase32 = base32Encode(crypto.randomBytes(20));
    const label = encodeURIComponent(`${TOTP_ISSUER}:${maskedContact}`);
    const issuerEnc = encodeURIComponent(TOTP_ISSUER);
    const otpauthUri = `otpauth://totp/${label}?secret=${secretBase32}&issuer=${issuerEnc}&algorithm=SHA1&digits=6&period=30`;

    pendingTotpSetups.set(setupId, {
      id: setupId,
      method,
      normalizedContact: normalized,
      maskedContact,
      contactHash,
      secretBase32,
      expiresAt: Date.now() + TOTP_SETUP_TTL_MS,
      attempts: 0,
    });

    res.json({
      setupId,
      secretBase32,
      otpauthUri,
      maskedContact,
      issuer: TOTP_ISSUER,
      expiresInSeconds: Math.floor(TOTP_SETUP_TTL_MS / 1000),
    });
  });

  app.post('/api/totp/verify-setup', (req, res) => {
    const setupId = req.body?.setupId;
    const codeRaw = req.body?.code;

    if (typeof setupId !== 'string' || !/^[a-f0-9]{32}$/.test(setupId)) {
      res.status(400).json({ error: 'Invalid setup session.' });
      return;
    }
    if (typeof codeRaw !== 'string' || !/^\d{6}$/.test(codeRaw.trim())) {
      res.status(400).json({ error: 'Enter the 6-digit code from your Authenticator app.' });
      return;
    }

    const setup = pendingTotpSetups.get(setupId);
    if (!setup || Date.now() > setup.expiresAt) {
      pendingTotpSetups.delete(setupId);
      res.status(410).json({ error: 'Setup expired. Generate a new QR code and try again.' });
      return;
    }

    if (setup.attempts >= MAX_ATTEMPTS) {
      pendingTotpSetups.delete(setupId);
      res.status(429).json({ error: 'Too many incorrect attempts. Generate a new QR code.' });
      return;
    }

    if (!verifyTotpCode(setup.secretBase32, codeRaw)) {
      setup.attempts += 1;
      const remaining = MAX_ATTEMPTS - setup.attempts;
      if (remaining <= 0) {
        pendingTotpSetups.delete(setupId);
        res.status(429).json({ error: 'Too many incorrect attempts. Generate a new QR code.' });
        return;
      }
      res.status(401).json({ error: `Incorrect Authenticator code. ${remaining} attempt(s) remaining.` });
      return;
    }

    pendingTotpSetups.delete(setupId);
    enrolledTotps.set(setup.contactHash, {
      method: setup.method,
      maskedContact: setup.maskedContact,
      contactHash: setup.contactHash,
      secretBase32: setup.secretBase32,
      enrolledAt: Date.now(),
      failedAttempts: 0,
      lockUntil: 0,
    });

    res.json({
      verified: true,
      method: setup.method,
      maskedContact: setup.maskedContact,
      contactHash: setup.contactHash,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/totp/verify', (req, res) => {
    const contactRaw = req.body?.contact;
    const codeRaw = req.body?.code;

    if (typeof contactRaw !== 'string' || contactRaw.trim().length < 5) {
      res.status(400).json({ error: 'Enter the email address or mobile number linked to your app.' });
      return;
    }
    if (typeof codeRaw !== 'string' || !/^\d{6}$/.test(codeRaw.trim())) {
      res.status(400).json({ error: 'Enter the 6-digit code from your Authenticator app.' });
      return;
    }

    const method = inferContactMethod(contactRaw.trim());
    const normalized = normalizeContact(method, contactRaw);
    if (!validateContact(method, normalized)) {
      res.status(400).json({ error: 'Enter a valid email address or mobile number.' });
      return;
    }

    const contactHash = sha256Hex(`${method}:${normalized}`);
    const enrolled = enrolledTotps.get(contactHash);
    if (!enrolled) {
      res.status(404).json({ error: 'No Authenticator app is linked to this contact yet. Switch to "First-time setup".' });
      return;
    }

    const now = Date.now();
    if (enrolled.lockUntil > now) {
      const waitSec = Math.ceil((enrolled.lockUntil - now) / 1000);
      res.status(429).json({ error: `Too many failed codes. Try again in ${waitSec}s.` });
      return;
    }

    if (!verifyTotpCode(enrolled.secretBase32, codeRaw)) {
      enrolled.failedAttempts += 1;
      if (enrolled.failedAttempts >= MAX_ATTEMPTS) {
        enrolled.lockUntil = now + 60 * 1000;
        enrolled.failedAttempts = 0;
        res.status(429).json({ error: 'Too many failed codes. Please wait 60 seconds and try again.' });
        return;
      }
      res.status(401).json({ error: `Incorrect Authenticator code. ${MAX_ATTEMPTS - enrolled.failedAttempts} attempt(s) remaining.` });
      return;
    }

    enrolled.failedAttempts = 0;
    enrolled.lockUntil = 0;

    res.json({
      verified: true,
      method: enrolled.method,
      maskedContact: enrolled.maskedContact,
      contactHash: enrolled.contactHash,
      verifiedAt: new Date().toISOString(),
    });
  });

  // Staff Portal Auth Routes
  app.get('/api/staff/status', (_req, res) => {
    const hasEnvAdmin = Boolean(getEnvAdminConfig());
    const hasBootstrappedAdmin = Array.from(staffUsers.values()).some((u) => u.role === 'admin');
    const configuredUsernames = FIXED_STAFF_ACCOUNTS
      .filter((a) => staffUsers.has(a.username) || (a.username === 'admin' && hasEnvAdmin))
      .map((a) => a.username);
    res.json({
      needsSetup: !hasEnvAdmin && !hasBootstrappedAdmin,
      configuredUsernames,
    });
  });

  app.post('/api/staff/bootstrap', (req, res) => {
    const hasEnvAdmin = Boolean(getEnvAdminConfig());
    const hasBootstrappedAdmin = Array.from(staffUsers.values()).some((u) => u.role === 'admin');
    if (hasEnvAdmin || hasBootstrappedAdmin) {
      res.status(409).json({ error: 'Admin account is already configured. Please sign in.' });
      return;
    }

    const passwordRaw = req.body?.password;
    const displayNameRaw = req.body?.displayName;

    if (typeof passwordRaw !== 'string' || passwordRaw.length < 4 || passwordRaw.length > 128) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const username = 'admin';
    const displayName =
      typeof displayNameRaw === 'string' && displayNameRaw.trim().length > 0
        ? displayNameRaw.trim().slice(0, 60)
        : 'Department Admin';
    const { saltHex, hashHex } = hashPasswordScrypt(passwordRaw);

    staffUsers.set(username, {
      username,
      displayName,
      role: 'admin',
      assignedCounterId: null,
      saltHex,
      passwordHashHex: hashHex,
      createdAt: new Date().toISOString(),
    });

    const session = createStaffSession({
      username,
      displayName,
      role: 'admin',
      assignedCounterId: null,
    });
    res.status(201).json({
      token: session.token,
      user: {
        username: session.username,
        displayName: session.displayName,
        role: session.role,
        assignedCounterId: session.assignedCounterId,
      },
    });
  });

  app.post('/api/staff/login', (req, res) => {
    const usernameRaw = req.body?.username;
    const passwordRaw = req.body?.password;

    if (typeof usernameRaw !== 'string' || typeof passwordRaw !== 'string') {
      res.status(400).json({ error: 'Select a staff account and enter your password.' });
      return;
    }

    const username = usernameRaw.trim().toLowerCase();
    if (!FIXED_STAFF_MAP.has(username) || !passwordRaw) {
      res.status(400).json({ error: 'Select a valid staff account and enter your password.' });
      return;
    }

    const now = Date.now();
    const failRecord = loginFailures.get(username);
    if (failRecord && failRecord.lockUntil > now) {
      const waitSec = Math.ceil((failRecord.lockUntil - now) / 1000);
      res.status(429).json({ error: `Too many failed attempts. Try again in ${waitSec}s.` });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    if (
      username === 'admin' &&
      envAdmin &&
      timingSafeTextEqual(passwordRaw, envAdmin.password)
    ) {
      loginFailures.delete(username);
      const session = createStaffSession({
        username: 'admin',
        displayName: 'Department Admin',
        role: 'admin',
        assignedCounterId: null,
      });
      res.json({
        token: session.token,
        user: {
          username: session.username,
          displayName: session.displayName,
          role: session.role,
          assignedCounterId: session.assignedCounterId,
        },
      });
      return;
    }

    const record = staffUsers.get(username);
    if (record && verifyPasswordScrypt(passwordRaw, record.saltHex, record.passwordHashHex)) {
      loginFailures.delete(username);
      const session = createStaffSession({
        username: record.username,
        displayName: record.displayName,
        role: record.role,
        assignedCounterId: record.assignedCounterId,
      });
      res.json({
        token: session.token,
        user: {
          username: session.username,
          displayName: session.displayName,
          role: session.role,
          assignedCounterId: session.assignedCounterId,
        },
      });
      return;
    }

    const nextCount = (failRecord?.count || 0) + 1;
    if (nextCount >= MAX_ATTEMPTS) {
      loginFailures.set(username, { count: 0, lockUntil: now + 60 * 1000 });
    } else {
      loginFailures.set(username, { count: nextCount, lockUntil: 0 });
    }
    res.status(401).json({
      error: !record && !(username === 'admin' && envAdmin)
        ? 'Password not configured for this counter account yet. Ask the admin to set it in Counter Management.'
        : 'Invalid username or password.',
    });
  });

  app.get('/api/staff/me', (req, res) => {
    const session = extractStaffSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({
      user: {
        username: session.username,
        displayName: session.displayName,
        role: session.role,
        assignedCounterId: session.assignedCounterId,
      },
    });
  });

  app.post('/api/staff/logout', (req, res) => {
    const session = extractStaffSession(req);
    if (session) {
      staffSessions.delete(session.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/staff/users', (req, res) => {
    const session = extractStaffSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const list = Array.from(staffUsers.values()).map((u) => ({
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      assignedCounterId: u.assignedCounterId,
      createdAt: u.createdAt,
    }));
    res.json({ users: list });
  });

  app.post('/api/staff/users', (req, res) => {
    const session = extractStaffSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const usernameRaw = req.body?.username;
    const passwordRaw = req.body?.password;
    const displayNameRaw = req.body?.displayName;

    if (typeof usernameRaw !== 'string') {
      res.status(400).json({ error: 'Choose a valid counter account.' });
      return;
    }
    const username = usernameRaw.trim().toLowerCase();
    const fixedDef = FIXED_STAFF_MAP.get(username);
    if (!fixedDef) {
      res.status(400).json({ error: 'Only admin, counter1–counter6, and info accounts are allowed.' });
      return;
    }
    if (typeof passwordRaw !== 'string' || passwordRaw.length < 4 || passwordRaw.length > 128) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const displayName =
      typeof displayNameRaw === 'string' && displayNameRaw.trim().length > 0
        ? displayNameRaw.trim().slice(0, 60)
        : fixedDef.displayName;
    const { saltHex, hashHex } = hashPasswordScrypt(passwordRaw);

    staffUsers.set(username, {
      username,
      displayName,
      role: fixedDef.role,
      assignedCounterId: fixedDef.assignedCounterId,
      saltHex,
      passwordHashHex: hashHex,
      createdAt: new Date().toISOString(),
    });

    // Revoke existing sessions for this counter account when password changes
    if (username !== session.username) {
      for (const [tok, sess] of staffSessions.entries()) {
        if (sess.username === username) {
          staffSessions.delete(tok);
        }
      }
    }

    res.status(201).json({
      user: {
        username,
        displayName,
        role: fixedDef.role,
        assignedCounterId: fixedDef.assignedCounterId,
      },
    });
  });

  app.delete('/api/staff/users/:username', (req, res) => {
    const session = extractStaffSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const target = req.params.username.trim().toLowerCase();
    if (target === session.username || target === 'admin') {
      res.status(400).json({ error: 'You cannot delete the active admin account.' });
      return;
    }
    staffUsers.delete(target);
    for (const [tok, sess] of staffSessions.entries()) {
      if (sess.username === target) {
        staffSessions.delete(tok);
      }
    }
    res.json({ ok: true });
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
