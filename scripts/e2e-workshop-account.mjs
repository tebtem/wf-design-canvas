// Saving a workshop canvas to a free account, end to end, against the Firebase emulators.
//   npm run emulators                                  (terminal 1)
//   npx vite build --mode emulator --outDir dist-emu
//   npx vite preview --outDir dist-emu --port 4174     (terminal 2)
//   npm run e2e:workshop-account
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const APP_URL = process.env.URL ?? 'http://localhost:4174/';
const AUTH_EMU = 'http://127.0.0.1:9099/emulator/v1/projects/demo-wf-canvas/oobCodes';
const DB_EMU = 'http://127.0.0.1:9000';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const fail = (m) => {
  console.error('FAIL:', m);
  process.exitCode = 1;
};
const step = (m) => console.log('-', m);
const newPage = async () => (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
const axe = async (page, label) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  for (const v of res.violations) console.log('AXE', label, v.id, v.impact, v.nodes.length, v.nodes[0]?.target);
  if (res.violations.length) fail(`${res.violations.length} axe violations on ${label}`);
};
const until = async (fn, label, ms = 10000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await fn()) return;
    } catch {
      // keep waiting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  fail(`timed out: ${label}`);
};
/** Reads the database as an admin (emulator only). */
const dbGet = async (path) =>
  (await fetch(`${DB_EMU}/${path}.json?ns=demo-wf-canvas`, { headers: { Authorization: 'Bearer owner' } })).json();
const accountOf = async (email) => {
  const users = (await dbGet('users')) ?? {};
  const uid = await email2uid(email);
  return users[uid]?.canvases ?? {};
};
async function email2uid(email) {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-wf-canvas/accounts:query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ returnUserInfo: true }),
  });
  const { userInfo = [] } = await res.json();
  return userInfo.find((u) => u.email === email)?.localId;
}
async function linkFor(email) {
  const { oobCodes } = await (await fetch(AUTH_EMU)).json();
  const latest = oobCodes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN').pop();
  return `${APP_URL}?account&apiKey=demo-key&oobCode=${latest.oobCode}&mode=signIn&lang=en`;
}
const title = (page) => page.getByRole('textbox', { name: 'Working Title', exact: true });
const client = (page) => page.getByRole('textbox', { name: 'Client Name', exact: true });
const snooze = (page) => page.evaluate(() => localStorage.setItem('wf-design-canvas:backup-snooze', String(Date.now() + 864e5)));

// A solo account with some canvases already saved.
async function soloAccount(page, email, titles) {
  await page.goto(APP_URL);
  await snooze(page);
  await title(page).fill(titles[0]);
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await page.getByText('Check your inbox').waitFor();
  await page.goto(await linkFor(email));
  await page.getByRole('heading', { name: 'My canvases' }).waitFor();
  await until(async () => (await page.locator('.ws-host__list li').count()) === 1, 'first canvas saved');
  for (const t of titles.slice(1)) {
    await page.getByRole('button', { name: 'Start a new canvas' }).click();
    await until(async () => (await title(page).inputValue()) === '', 'new canvas');
    await title(page).fill(t);
    await page.waitForTimeout(2200);
    await page.getByRole('button', { name: 'Account', exact: true }).click();
  }
  await page.keyboard.press('Escape');
}

async function join(page, code, name) {
  await page.goto(`${APP_URL}?join=${code}`);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join' }).click();
  await page.getByRole('heading', { name: 'Account test' }).waitFor();
}

// Host starts a workshop with every section showing.
const host = await newPage();
await host.goto(`${APP_URL}?host`);
await host.getByLabel('Facilitator email').fill('host@womenfacilitating.com');
await host.getByRole('button', { name: 'Email me a sign-in link' }).click();
await host.getByText('Check your inbox').waitFor();
{
  const { oobCodes } = await (await fetch(AUTH_EMU)).json();
  const latest = oobCodes.filter((c) => c.email === 'host@womenfacilitating.com').pop();
  await host.goto(`${APP_URL}?apiKey=demo-key&oobCode=${latest.oobCode}&mode=signIn&lang=en`);
}
await host.getByLabel('Workshop name').fill('Account test');
await host.getByRole('button', { name: 'Start workshop' }).click();
await host.getByRole('heading', { level: 1, name: 'Account test' }).waitFor();
const code = (await host.locator('.ws-code [aria-hidden]').textContent()).replace('-', '');
await host.getByRole('button', { name: 'Reveal all' }).click().catch(() => {});
step(`workshop ${code}`);

// 1. Signed out: "Save to my account" signs in by email link, then saves and keeps saving.
const sam = await newPage();
await join(sam, code, 'Sam');
await snooze(sam);
if (await sam.getByText('Save this canvas to your account?').count()) fail('signed-out participants should not get the offer');
await title(sam).fill('Sam plan');
await sam.waitForTimeout(600);
await sam.getByRole('button', { name: 'Save to my account' }).click();
await sam.getByRole('heading', { name: 'Save to your account' }).waitFor();
await axe(sam, 'save to account: email');
await sam.getByRole('button', { name: 'Email me a link' }).click();
await until(async () => (await sam.getByRole('alert').textContent()).includes('valid email'), 'email required');
await sam.getByRole('dialog').getByLabel('Email').fill('sam@example.com');
await sam.getByRole('button', { name: 'Email me a link' }).click();
await sam.getByText('Check your email at').waitFor();
await sam.getByRole('button', { name: 'Done' }).click();
await sam.goto(await linkFor('sam@example.com'));
await sam.getByText('Also saving to your account (sam@example.com)').waitFor();
if (new URL(sam.url()).search) fail('sign-in link parameters should be removed');
if ((await title(sam).inputValue()) !== 'Sam plan') fail('workshop canvas should be unchanged after signing in');
await client(sam).fill('Sam client');
await until(async () => {
  const c = Object.values(await accountOf('sam@example.com'));
  return c.length === 1 && c[0].workshop === code && c[0].state.includes('Sam client');
}, 'changes save to the account');
await until(async () => (await sam.locator('.ws-bar__sync').textContent()).startsWith('Live'), 'still live in the workshop');
await axe(sam, 'workshop bar, saved to account');
step('signed out: sign in and save works');

// 2. Leave and open it: the account copy is what shows.
await sam.getByRole('button', { name: 'Leave workshop' }).click();
await sam.getByLabel('Open this canvas when I leave (it stays saved in your account)').check();
await sam.getByRole('button', { name: 'Leave', exact: true }).click();
await until(async () => (await title(sam).inputValue()) === 'Sam plan', 'opens after leaving');
await sam.waitForTimeout(2500); // account sync settles
if ((await title(sam).inputValue()) !== 'Sam plan') fail('account sync should not replace the opened canvas');
if ((await client(sam).inputValue()) !== 'Sam client') fail('latest change should come along');
step('leave and open works');

// 3. Edit in the account, then return to the workshop: the newer account copy wins, same slot.
await client(sam).fill('Edited between sessions');
await until(async () => Object.values(await accountOf('sam@example.com'))[0]?.state.includes('Edited between sessions'), 'solo edit saved');
await join(sam, code, 'Sam');
await sam.getByText('Also saving to your account').waitFor();
if (await sam.getByText('Save this canvas to your account?').count()) fail('a saved canvas should not get the offer again');
await until(async () => (await client(sam).inputValue()) === 'Edited between sessions', 'account edits come into the workshop');
const samUid = await email2uid('sam@example.com');
await until(async () => (await dbGet(`sessions/${code}/canvases/${samUid}`))?.state.includes('Edited between sessions'), 'and reach the facilitator');
if (Object.keys(await accountOf('sam@example.com')).length !== 1) fail('returning should reuse the same slot');
step('returning to the workshop reuses the slot, newest copy wins');

// 4. Signed in with a full account: offered, asks which to replace.
const fay = await newPage();
await soloAccount(fay, 'fay@example.com', ['Fay one', 'Fay two', 'Fay three']);
if (Object.keys(await accountOf('fay@example.com')).length !== 3) fail('fay should have three canvases');
await join(fay, code, 'Fay');
await fay.getByText('Save this canvas to your account?').waitFor();
await axe(fay, 'workshop bar with offer');
await title(fay).fill('Fay workshop');
await fay.waitForTimeout(600);
await fay.locator('.ws-notice').getByRole('button', { name: 'Save to my account' }).click();
await fay.getByRole('heading', { name: 'Your account is full' }).waitFor();
await axe(fay, 'replace dialog');
await fay.getByRole('button', { name: 'Replace', exact: true }).click();
await until(async () => (await fay.getByRole('alert').textContent()).includes('Choose the canvas'), 'choice required');
await fay.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
if (Object.values(await accountOf('fay@example.com')).some((c) => c.workshop)) fail('cancel should not save');
await fay.locator('.ws-notice').getByRole('button', { name: 'Save to my account' }).click();
await fay.getByRole('radio', { name: /Fay two/ }).check();
await fay.getByRole('button', { name: 'Replace "Fay two"' }).click();
await fay.getByText('Also saving to your account').waitFor();
{
  const c = Object.values(await accountOf('fay@example.com'));
  const names = c.map((x) => x.name).sort().join('|');
  if (names !== 'Fay one|Fay three|Fay workshop') fail(`replace should swap only the chosen canvas: ${names}`);
}
step('full account asks which canvas to replace');

// 5. "Not now" hides the offer but keeps the button.
const ned = await newPage();
await soloAccount(ned, 'ned@example.com', ['Ned one']);
await join(ned, code, 'Ned');
await ned.getByRole('button', { name: 'Not now' }).click();
if (await ned.getByText('Save this canvas to your account?').count()) fail('offer should hide');
await ned.reload();
await ned.getByRole('heading', { name: 'Account test' }).waitFor();
await ned.waitForTimeout(1000);
if (await ned.getByText('Save this canvas to your account?').count()) fail('offer should stay hidden');
await ned.getByRole('button', { name: 'Save to my account' }).click();
await ned.getByText('Also saving to your account').waitFor();
step('not now works');

// 6. Joined anonymously, then signs in to an account that already exists: keeps their place.
const kim = await newPage();
await soloAccount(kim, 'kim@example.com', ['Kim solo']);
const kim2 = await newPage();
await join(kim2, code, 'Kim');
await snooze(kim2);
await title(kim2).fill('Kim workshop');
await kim2.waitForTimeout(1500);
const kimPid = await kim2.evaluate(() => JSON.parse(localStorage.getItem('wf-design-canvas:workshop')).uid);
await kim2.getByRole('button', { name: 'Save to my account' }).click();
await kim2.getByRole('dialog').getByLabel('Email').fill('kim@example.com');
await kim2.getByRole('button', { name: 'Email me a link' }).click();
await kim2.getByText('Check your email at').waitFor();
await kim2.getByRole('button', { name: 'Done' }).click();
await kim2.goto(await linkFor('kim@example.com'));
await kim2.getByText('Also saving to your account (kim@example.com)').waitFor({ timeout: 15000 });
if ((await title(kim2).inputValue()) !== 'Kim workshop') fail('workshop canvas should survive signing in to an existing account');
await client(kim2).fill('After sign in');
await until(async () => (await dbGet(`sessions/${code}/canvases/${kimPid}`))?.state.includes('After sign in'), 'still syncs to the workshop as the same participant');
{
  const names = Object.values(await accountOf('kim@example.com')).map((c) => c.name).sort().join('|');
  if (names !== 'Kim solo|Kim workshop') fail(`existing account keeps its canvas and adds this one: ${names}`);
}
step('signing in to an existing account mid-workshop works');

// 7. Signed out: Leave still copies to the personal canvas as before.
const lou = await newPage();
await lou.goto(APP_URL);
await title(lou).fill('Lou personal');
await lou.waitForTimeout(600);
await join(lou, code, 'Lou');
await title(lou).fill('Lou workshop');
await lou.waitForTimeout(600);
await lou.getByRole('button', { name: 'Leave workshop' }).click();
await lou.getByLabel('Copy this canvas to my personal canvas (replaces what is there now)').check();
await lou.getByRole('button', { name: 'Leave', exact: true }).click();
await until(async () => (await title(lou).inputValue()) === 'Lou workshop', 'signed-out copy still works');
step('signed-out leave copy unchanged');

await browser.close();
console.log(process.exitCode ? 'FAILED' : 'All workshop account checks passed');
