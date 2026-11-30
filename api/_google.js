// Small Google API helpers for Vercel functions, with no packages: firebase-admin does not load in
// Vercel's runtime (one of its parts is ES-module only). Signs in as the service account, creates
// email sign-in links, and reads/writes the Realtime Database.
// For local tests, FIREBASE_AUTH_EMULATOR_HOST and FIREBASE_DATABASE_EMULATOR_HOST point at the emulators.
import { createSign } from 'node:crypto';

const SCOPES = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

let cached = null; // { token, expires }

const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

/** An OAuth access token for the service account (cached until shortly before it expires). */
export async function accessToken(sa) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIREBASE_DATABASE_EMULATOR_HOST) return 'owner';
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({
    iss: sa.client_email,
    scope: SCOPES,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) throw new Error(`google token ${res.status} ${await res.text().catch(() => '')}`);
  const { access_token, expires_in } = await res.json();
  cached = { token: access_token, expires: Date.now() + expires_in * 1000 };
  return access_token;
}

/** Creates an email sign-in link (the same call firebase-admin's generateSignInWithEmailLink makes). */
export async function signInLink(sa, email, continueUrl) {
  const emu = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = emu ? `http://${emu}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';
  const res = await fetch(`${base}/v1/projects/${sa.project_id}/accounts:sendOobCode`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(sa)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestType: 'EMAIL_SIGNIN',
      email,
      continueUrl,
      canHandleCodeInApp: true,
      returnOobLink: true,
    }),
  });
  if (!res.ok) throw new Error(`firebase link ${res.status} ${await res.text().catch(() => '')}`);
  const { oobLink } = await res.json();
  if (!oobLink) throw new Error('firebase link missing');
  return oobLink;
}

/** The Realtime Database REST address for a path, or null when no database is configured. */
function dbUrl(sa, path) {
  const emu = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  if (emu) return `http://${emu}/${path}.json?ns=${sa.project_id}`;
  const root = process.env.FIREBASE_DATABASE_URL || process.env.VITE_FIREBASE_DATABASE_URL;
  return root ? `${root.replace(/\/$/, '')}/${path}.json` : null;
}

export async function dbGet(sa, path) {
  const url = dbUrl(sa, path);
  if (!url) return undefined;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken(sa)}` } });
  if (!res.ok) throw new Error(`database read ${res.status}`);
  return res.json();
}

export async function dbSet(sa, path, value) {
  const url = dbUrl(sa, path);
  if (!url) return;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${await accessToken(sa)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`database write ${res.status}`);
}
