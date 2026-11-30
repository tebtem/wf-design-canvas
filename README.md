# Facilitation Design Canvas

An interactive version of the "Designing Facilitated Experiences" canvas!

- Fill in the Working Title, Client Name and Number of Participants at the top.
- Every section collects sticky notes (change color, delete). Drag a sticky by its grip to reorder it or move it to another section, or use its Move button to pick a section and position. Text typed into sections in older versions becomes a sticky note automatically.
- The canvas is stacked by default. On wide screens a Stacked / Canvas toggle in the toolbar switches to the original two-column canvas; the choice is remembered on that device. Phones and tablets stay stacked.
- Sections, in order: Session Brief, Participants at the Center, Participant Before, Participant After, Facilitator at the Center, Time Blocks, Flow, Function, and Form (six columns reading left to right; Add more columns adds another row of six, up to four rows, and Remove last row takes one away; type a name for each column where it says Name this function; drag a column by the grip at its top to reorder functions, and its notes and facilitator comments move with it), Activity Ideation, Session Outline.
- **Formatting:** sticky notes, Activities and Moves + Materials support bold (Ctrl/Cmd+B), italic (Ctrl/Cmd+I) and bullets (start a line with "- "). Activities also take a title (start a line with "# "). There is no toolbar. Notes show as formatted text and switch into the editor when clicked; the editor downloads the first time someone heads for a note. Only those styles are kept, so pasted or synced content cannot carry anything else. Block details keep their simple automatic bullets.
- **Breaks:** add a Break from the bank (15 min, resizable) or mark any block as a break with its cup button. Breaks are striped with a cup icon in Time Blocks and the outline, where their two text columns merge into one notes cell. Totals show break time separately ("3 hr · 45 min of breaks").
- **Multi-day sessions:** Add next day puts a Day 2 divider in a draft; blocks after it are the next day and the clock starts again. Each day has its own start time (typed on its first row in the outline) and total. Dividers move and remove like blocks. The outline groups rows by day, and each day prints on its own page.
- **Session Outline** is a run-of-show table built from a copy of a session draft: Bring in Session Draft 1 (or pick another draft) copies its time blocks in as rows, each with its start and end time and length, plus Activities and Moves + Materials to fill in. From then on the outline is its own: type the first start time of a day, or any end time, length or block name, and only the outline changes. Time Blocks stays the play space and keeps its original draft for reference, with its own start times (typed at the top of each draft and on each day divider). Changes in Time Blocks do not reach the outline. When the draft it came from has changed (order, lengths, names, breaks, days or start times), a notice above the table says so. Choosing Replace with Session Draft N (in the notice or next to the draft picker) which asks first, matches the outline to the draft again, and keeps Activities and Moves + Materials notes for blocks still in the draft. It shows the Working Title. Canvases saved before this start with a copy of the draft they followed.
- A **backup reminder** appears in the corner once a solo canvas has real work in it (8+ notes, blocks or details) and no backup in the last week; Remind me later waits 3 days. Workshop canvases are saved online, so they do not show it.
- **Sharing:** link previews (title, description, image in `public/og-image.png`) for LinkedIn, Slack and email, and every printout ends with "Made with the Facilitation Design Canvas™ · canvas.womenfacilitating.com".
- The **More** menu holds Save as PDF, Download backup, Restore backup and Clear canvas. **Download backup** saves the canvas as a file; **Restore backup** loads it on any device (it replaces the current canvas after confirming).
- A new canvas guides you step by step: it starts with Session Brief, Participants at the Center and Participant Before and After, and Next adds Facilitator at the Center, then Time Blocks, then Flow, Function, and Form with Activity Ideation, then Session Outline. Show full canvas skips ahead. Canvases saved before the guide existed open in full, Clear canvas starts the guide over, and printing always shows the full canvas.
- Drag starter time blocks (15, 30, 60 min) from the Time Block Bank into Session Draft 1. Change a block's length by typing in the number on its side (arrow keys step by 5) or dragging its bottom edge; lengths go in 5-minute steps from 5 to 180 minutes, and the color follows the length. Use Add another draft for up to three drafts; only the last draft can be removed. With three drafts, a block's move button asks which draft to move it to. Name them, add bullet-point notes (Enter starts a new bullet; Enter on an empty bullet ends the list), reorder, move between drafts, or remove them. Drafts show running times and totals.
- Everything autosaves in your browser. **Save as PDF** opens the print dialog. Print uses landscape pages in your chosen paper size (Letter or A4), keeps each section whole so pages never break mid-section, and leaves out the Time Block Bank.

## Free accounts

Anyone can create a free account (or sign in) from **Account** in the toolbar (or the backup reminder): an email link signs them in, no password. Signed-in canvases save online automatically and open on any device; **My canvases** lists up to three, with Start a new canvas, Open and Delete, plus Sign out (clears that browser's copy) and Delete my account. A canvas made before signing up moves into the account. Participants who sign up keep their workshop access (their anonymous identity is upgraded). An unchecked "Email me about upcoming facilitation courses and bootcamps" box adds confirmed emails to the MailerLite **Canvas** group via `api/subscribe.js`. Facilitators are simply accounts on the host allowlist.

### Facilitator canvases (shared, unlimited)

Anyone on the host allowlist (`src/workshop/host-allowlist.json`) gets unlimited canvases and can share them with other facilitators.

- **Unlimited:** Start a new canvas in My canvases has no limit for facilitators. Their new canvases are saved as facilitator canvases (`team/<id>` in the database). Older canvases in the three account slots still open as before; sharing one moves it into facilitator canvases.
- **Share:** My canvases > Share on a canvas you own. Enter another facilitator's email (only allowlisted emails are accepted, and the database rules enforce the same list). Stop sharing removes them. People it is shared with see "Shared by …" in their list and can Remove it from their canvases. Only the owner can share or delete.
- **One editor at a time:** a bar above a shared canvas says who is editing and who else has it open. Everyone else sees the canvas view only, updating live (well under a second after each change). Edit takes over when nobody is editing, Done editing hands it back, and opening a shared canvas nobody else has open starts editing straight away. If the editor has no keyboard, mouse or touch activity for 30 to 40 seconds, others see Take over editing. Closing the tab lets go too. Changes of editor are announced to screen readers.
- If the owner stops sharing or deletes a canvas someone has open, they are told, and what is on screen stays only in their browser.
- Test it with `npm run e2e:share` (same setup as the workshop end-to-end check below).

## Workshop mode

Facilitators can host a live workshop and see every participant's canvas as they work.

- **Facilitators only:** hosting is limited to approved emails (any @womenfacilitating.com address plus the list in `src/workshop/host-allowlist.json`; the database rules enforce the same list). Facilitators open the private link `https://canvas.womenfacilitating.com/?host`, enter their email and click the sign-in link they receive. After that, Workshop shows Host a workshop on that device, with **Your workshops** to reopen any of them from any device. Participants never see the Host option. **Co-facilitating:** any approved facilitator can open a workshop's host view by entering its code under Co-facilitating? in their facilitator panel (or in Join while signed in); it then appears in their Your workshops list too. To change who can host, edit the allowlist, run `python3 scripts/build-rules.py`, and publish the new rules.
- **Host:** You get a 6-character code and a join link. The host view shows a live card for each participant. Open one to see their canvas (view only), send private comments tied to a section, or spotlight it so everyone can open it. A toggle lets participants see each other's canvases.
- **Join:** More > Workshop > Join a workshop, enter the code and your name. Your workshop canvas is saved separately from your personal one, and you can copy it to your personal canvas when you leave.
- **Guided reveal:** by default participants start with the Session Brief group (Session Brief, Participants at the Center, Participant Before and After). The host reveals Facilitator at the Center, then Time Blocks, then Flow, Function, and Form together with Activity Ideation, then Session Outline, or everything at once, and can hide the last step again. Participants get a notice with a Go to it button. Uncheck the guided option when hosting to show the full canvas from the start.
- **Notifications:** participants see newly revealed sections, new facilitator comments and spotlights as cards in the bottom-right corner, wherever they have scrolled. Comment cards show the text and a button to jump to that section; cards stay until dismissed.
- **Rejoin codes:** every participant gets a personal 8-character rejoin code, shown in their workshop bar and on their card in the host view. On another device (or after clearing their browser) they choose More > Workshop > Return on a new device and enter the workshop code plus their rejoin code to get their canvas and comments back. A device opening the workshop loads the newest online copy, so an older device never overwrites newer work. Use one device at a time.
- Ending a workshop deletes it online. Workshops expire after 90 days (long enough for an 8-week course): they become unreadable straight away and are deleted by a daily cleanup job.
- The Workshop button only appears when the build has Firebase settings.

### Free plan usage

The free Firebase plan (Spark) allows about 10 GB of downloads a month and 100 people connected at once; over that, Firebase pauses the database until the next month (no charge). The app keeps usage low: participants send changes about once a second while typing, and only download someone else's canvas when they open it. The host view shows how many participants are online. A typical 30-person, 3-hour workshop should use well under 1 GB. Check usage in the Firebase console under Realtime Database > Usage.

### Set up Firebase (one time)

1. Create a project at console.firebase.google.com (the free Spark plan is enough).
2. Build > Authentication > Get started > enable **Anonymous** sign-in, and **Email/Password** with **Email link (passwordless sign-in)** turned on.
3. Build > Realtime Database > Create database (locked mode).
4. Publish the rules in `database.rules.json` (generated by `python3 scripts/build-rules.py`; edit that script, not the JSON): paste them in the Rules tab, or run `firebase deploy --only database`.
5. Project settings > Your apps > add a Web app and copy its config.
6. In Vercel, Project Settings > Environment Variables, add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` for Production, then redeploy. These are safe to publish: access is controlled by the rules.
7. For the 90-day cleanup: Project settings > Service accounts > Generate new private key, and save the whole JSON as the **secret** `FIREBASE_SERVICE_ACCOUNT`. `.github/workflows/cleanup.yml` runs daily.
8. Add `canvas.womenfacilitating.com` and `dice-mu-neon.vercel.app` under Authentication > Settings > Authorized domains, and turn on App Check to limit abuse.

For local development put the same `VITE_FIREBASE_*` values in `.env.local`.

### Test workshop mode locally

Needs Java (for the database emulator) and `npm i -g firebase-tools`.

```bash
npm run test:rules          # 146 security rule checks against the emulator
npm run emulators           # terminal 1
npm run dev:emulator        # terminal 2: app wired to the emulators
```

End to end with three browsers (host and two participants):

```bash
npx vite build --mode emulator --outDir dist-emu && npx vite preview --outDir dist-emu --port 4174
npm run e2e:workshop
npm run e2e:share           # shared facilitator canvases (two browsers)
```

## Privacy, terms and analytics

- `privacy.html` and `terms.html` are plain pages built alongside the canvas (see `vite.config.ts`), linked from the footer and the workshop join dialog. They are drafts written for Women Facilitating to review; they are not legal advice.
- Analytics uses [Umami](https://umami.is) (Women Facilitating's site ID is built in): no cookies, no personal data, so no consent banner is needed. It never runs on localhost. Set `VITE_UMAMI_WEBSITE_ID=off` in Vercel to turn it off (for example on previews). It counts page views plus a few actions: `guide-next`, `guide-skipped`, `pdf-saved`, `backup-downloaded`, `backup-restored`, `workshop-joined`, `workshop-hosted`, `waitlist-shown`, `waitlist-joined`, `account-created` (new accounts), `account-signed-in` (returning), `updates-opt-in`, `learn-clicked` (with `from`: `learn-button` or `wordmark`). It never sends what people type, and query strings (like workshop codes) are excluded.

## Sign-in emails (Mailtrap)

Sign-in link emails use our own template, sent from our domain through Mailtrap by `api/send-link.js` (a Vercel function). Firebase still creates the sign-in codes, but the link goes straight to canvas.womenfacilitating.com (no firebaseapp.com page in between). Edit the wording in `api/_sign-in-email.js`. Until this is set up (and in local dev), the app falls back to Firebase's built-in email.

1. In Mailtrap, Sending Domains > add the subdomain `canvas.womenfacilitating.com` (not the main domain, so the main domain's email setup is untouched), and add the DNS records it shows (SPF, DKIM, DMARC) at the DNS provider for womenfacilitating.com. They are all named under `canvas`, alongside the existing record that points the site to Vercel. Wait until it shows verified.
2. Mailtrap > API Tokens > create a token with access to that domain.
3. In Vercel, Project Settings > Environment Variables (Production), add the secrets `MAILTRAP_API_TOKEN` and `FIREBASE_SERVICE_ACCOUNT` (the same JSON as the cleanup), then redeploy.
4. Optional: `MAIL_FROM` (default `noreply@canvas.womenfacilitating.com`), `MAIL_FROM_NAME` (default "Facilitation Design Canvas") and `MAIL_REPLY_TO` (an inbox replies go to).

Each email can get 5 links an hour (counted in the database under `mailThrottle`, hashed; the daily cleanup clears old entries). Facilitator links are only sent to allowlisted emails, and links only return to this site.

## Waitlist (MailerLite)

After someone finishes the guided steps or saves a PDF, a corner card asks "Want to uplevel your facilitation design skills?" with an email field and Join the waitlist. It shows once per device. Sign-ups go through `api/subscribe.js` (a Vercel function) into the MailerLite group **Canvas**. In Vercel, add the secret `MAILERLITE_API_KEY` (MailerLite > Integrations > API). Optionally set `MAILERLITE_GROUP_ID`; otherwise the group is found by name. For EU visitors, turn on double opt-in for API sign-ups in MailerLite.

## Accessibility

Built to WCAG 2.2 AA (workshop views included): full keyboard use (Space to pick up a block, arrow keys to move, Space to drop, Escape to cancel), button alternatives for every drag action, screen reader announcements, labeled fields, AA contrast, 24px minimum targets, reflow down to 320px, and reduced motion support.

## Develop

```bash
npm install
npm run dev       # local dev server
npm run lint
npm test          # unit tests
npm run build
npm run preview   # serve the build, then in another shell:
npm run e2e       # Playwright smoke test + axe scan (set CHROMIUM_PATH if needed)
```

## Deploy

Hosted on Vercel, which builds `main` with `npm run build` and serves `dist/`. Workshop mode needs the `VITE_FIREBASE_*` values set in Vercel under Project Settings > Environment Variables (see below), then a redeploy.

## Brand

- Colors live in `src/styles/tokens.css` (navy `#252a5c`, blue `#708bd6`, yellows `#fbd36b` / `#ffdc83`, pink `#e875c2`, magenta `#d755b3`, orange `#f27c22`).
- Be Vietnam Pro (Regular, SemiBold, Bold, ExtraBold, Black) is self-hosted in `src/assets/fonts` for all text. Section headings use Bold.
- The "Designing Facilitated Experiences" wordmark is `src/assets/designing-facilitated-experiences.png`, extracted from the brand SVG with a transparent background.
