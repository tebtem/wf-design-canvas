// Vercel function: emails a sign-in link with our own template, sent through Mailtrap.
// Firebase creates the sign-in codes; the emailed link goes straight to our site; Mailtrap delivers it.
// If this is not set up, it answers 503 and the app falls back to Firebase's built-in email.
// Settings (Vercel > Project > Environment Variables):
//   MAILTRAP_API_TOKEN        required, a Mailtrap Email Sending API token (keep it a Secret)
//   FIREBASE_SERVICE_ACCOUNT  required, the service account JSON (the same one the daily cleanup uses)
//   MAIL_FROM                 optional, default noreply@canvas.womenfacilitating.com (must be on a verified Mailtrap domain)
//   MAIL_FROM_NAME            optional, default "Facilitation Design Canvas"
//   MAIL_REPLY_TO             optional, an inbox people reach if they reply
// Rate limit: 5 links per email per hour, kept in the Realtime Database (FIREBASE_DATABASE_URL or
// VITE_FIREBASE_DATABASE_URL). Without a database URL the limit is skipped.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { signInEmail } from './_sign-in-email.js';

const require = createRequire(import.meta.url);
const allowlist = require('../src/workshop/host-allowlist.json');

const MAILTRAP = 'https://send.api.mailtrap.io/api/send';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;

const allowedHost = (host) =>
  host === 'womenfacilitating.com' || host.endsWith('.womenfacilitating.com') || host.endsWith('.vercel.app');

const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

const isAllowedHostEmail = (email) =>
  allowlist.emails.includes(email) || allowlist.domains.includes(email.split('@')[1] ?? '');

function admin() {
  if (getApps().length) return getApps()[0];
  const databaseURL = process.env.FIREBASE_DATABASE_URL || process.env.VITE_FIREBASE_DATABASE_URL;
  return initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL });
}

/** True if this email may get another link now. Counts per email (hashed, so no address is stored). */
async function underLimit(app, email) {
  if (!app.options.databaseURL) return true;
  const key = createHash('sha256').update(email).digest('hex');
  const now = Date.now();
  const { committed } = await getDatabase(app)
    .ref(`mailThrottle/${key}`)
    .transaction((cur) => {
      if (!cur || now - cur.start > WINDOW_MS) return { start: now, count: 1 };
      if (cur.count >= LIMIT) return; // abort: over the limit
      return { start: cur.start, count: cur.count + 1 };
    });
  return committed;
}

/**
 * Firebase's link goes to its own page (<project>.firebaseapp.com/__/auth/action), which then redirects
 * to our site with the same codes. Linking straight to our site skips that page; the app reads the codes
 * from its own address either way. Falls back to Firebase's link if it ever lacks what the app needs.
 */
export function directLink(firebaseLink, continueUrl) {
  const src = new URL(firebaseLink).searchParams;
  if (src.get('mode') !== 'signIn' || !src.get('oobCode') || !src.get('apiKey')) return firebaseLink;
  const out = new URL(continueUrl);
  for (const k of ['apiKey', 'oobCode', 'mode', 'lang']) if (src.has(k)) out.searchParams.set(k, src.get(k));
  return out.toString();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const origin = hostOf(req.headers.origin ?? '');
  if (!allowedHost(origin)) return res.status(403).json({ error: 'Not allowed.' });

  const token = process.env.MAILTRAP_API_TOKEN;
  if (!token || !process.env.FIREBASE_SERVICE_ACCOUNT) return res.status(503).json({ error: 'Not set up.' });

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  } catch {
    return res.status(400).json({ error: 'Bad request.' });
  }
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });

  // The link may only return to this site: the page that asked, at ?host or ?account.
  let url;
  try {
    url = new URL(String(body.url ?? ''));
  } catch {
    return res.status(400).json({ error: 'Bad request.' });
  }
  if (url.protocol !== 'https:' || url.hostname !== origin || !['?host', '?account'].includes(url.search)) {
    return res.status(400).json({ error: 'Bad request.' });
  }
  const facilitator = url.search === '?host';
  if (facilitator && !isAllowedHostEmail(email)) {
    return res.status(403).json({ error: 'This email is not set up to host workshops. Contact Women Facilitating to be added.' });
  }

  try {
    const app = admin();
    if (!(await underLimit(app, email))) {
      return res.status(429).json({ error: 'Too many sign-in links were sent to this email. Wait an hour, then try again.' });
    }
    const fbLink = await getAuth(app).generateSignInWithEmailLink(email, { url: url.toString(), handleCodeInApp: true });
    const link = directLink(fbLink, url.toString());
    const { subject, text, html } = signInEmail({ link, email, facilitator });
    const replyTo = process.env.MAIL_REPLY_TO;
    const sent = await fetch(MAILTRAP, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: {
          email: process.env.MAIL_FROM || 'noreply@canvas.womenfacilitating.com',
          name: process.env.MAIL_FROM_NAME || 'Facilitation Design Canvas',
        },
        to: [{ email }],
        ...(replyTo ? { headers: { 'Reply-To': replyTo } } : {}),
        subject,
        text,
        html,
        category: facilitator ? 'facilitator-sign-in' : 'account-sign-in',
      }),
    });
    if (!sent.ok) throw new Error(`mailtrap ${sent.status} ${await sent.text().catch(() => '')}`);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('send-link', err.message);
    return res.status(502).json({ error: 'Could not send the sign-in link right now. Please try again in a few minutes.' });
  }
}
