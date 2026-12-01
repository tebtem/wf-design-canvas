/**
 * Saving a workshop canvas to a free account. Once saved, the account slot is linked to the workshop
 * (users/<uid>/canvases/cN with workshop: CODE): every change saves there too, it opens from
 * My canvases like any other canvas, and it stays after the workshop ends. Returning to the same
 * workshop keeps using the same slot. Firebase account code loads only for people who use it.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useCanvas } from '../state/CanvasContext';
import { parseState, readState, saveState } from '../state/persist';
import { initialState } from '../state/reducer';
import { LAST_STEP } from '../state/cells';
import type { CanvasState } from '../state/types';
import type { SavedCanvas, Slot } from '../account/api';
import { timeAgo } from './summary';
import { accountSignedInEmail, hasUnsent, setUnsent, workshopCanvasKey } from './session';
import type { RemoteCanvas } from './api';
import { track } from '../analytics';

const accountApi = () => import('../account/api');

/** In the account, the whole canvas shows (the workshop's guided reveal does not apply there). */
const forAccount = (s: CanvasState): CanvasState => ({ ...s, step: LAST_STEP });

// ---------- Small per-workshop flags in this browser ----------
const flagKey = (code: string, name: string) => `${workshopCanvasKey(code)}:${name}`;
const getFlag = (code: string, name: string) => {
  try {
    return window.localStorage.getItem(flagKey(code, name)) === '1';
  } catch {
    return false;
  }
};
const setFlag = (code: string, name: string, on: boolean) => {
  try {
    if (on) window.localStorage.setItem(flagKey(code, name), '1');
    else window.localStorage.removeItem(flagKey(code, name));
  } catch {
    // Storage blocked.
  }
};
/** "Not now" on the offer to save to the account. */
export const offerDismissed = (code: string) => getFlag(code, 'account-offer-dismissed');
export const dismissOffer = (code: string) => setFlag(code, 'account-offer-dismissed', true);
/** Asked to save to the account before signing in: finish once signed in. */
export const pendingSave = (code: string) => getFlag(code, 'account-save-pending');
export const setPendingSave = (code: string, on: boolean) => setFlag(code, 'account-save-pending', on);

export interface AccountLink {
  email: string;
  /** The account slot this workshop canvas saves to, or null if not saved to the account. */
  slot: Slot | null;
}

/**
 * On opening the workshop: if this canvas is saved to the signed-in account, the newer of the two
 * copies wins (the account copy may have been edited since the last session), and the other is
 * brought up to date. Runs before the canvas mounts. Returns null when not signed in.
 */
export async function reconcileAccountCopy(code: string, remote: RemoteCanvas | null): Promise<AccountLink | null> {
  if (!accountSignedInEmail()) return null;
  const a = await accountApi();
  const acct = await a.currentAccount().catch(() => null);
  if (!acct) return null;
  const list = await a.listCanvases().catch(() => null);
  const mine = list?.find((c) => c.workshop === code);
  if (!mine) return { email: acct.email, slot: null };
  const key = workshopCanvasKey(code);
  const theirs = parseState(mine.state);
  if (theirs && !hasUnsent(code) && mine.updatedAt > (remote?.updatedAt ?? 0)) {
    // Edited in the account since: use that, and send it to the workshop.
    const local = readState(key);
    saveState({ ...theirs, step: local?.step ?? theirs.step }, key);
    setUnsent(code, true);
  } else {
    const local = readState(key);
    if (local && JSON.stringify(forAccount(local)) !== mine.state) {
      await a.saveLinkedCanvas(mine.slot, forAccount(local), code).catch(() => {});
    }
  }
  return { email: acct.email, slot: mine.slot };
}

export type SaveResult = { kind: 'saved'; slot: Slot } | { kind: 'full'; canvases: SavedCanvas[] } | { kind: 'signedOut' };

/** Saves the workshop canvas to a free slot (or the one it is already linked to). Never replaces a canvas. */
export async function saveToAccount(code: string): Promise<SaveResult> {
  const a = await accountApi();
  if (!(await a.currentAccount().catch(() => null))) return { kind: 'signedOut' };
  const list = await a.listCanvases();
  const state = forAccount(readState(workshopCanvasKey(code)) ?? initialState());
  const linked = list.find((c) => c.workshop === code);
  if (linked) {
    await a.saveCanvas(linked.slot, state);
    return { kind: 'saved', slot: linked.slot };
  }
  const free = a.SLOTS.find((s) => !list.some((c) => c.slot === s));
  if (!free) return { kind: 'full', canvases: list };
  await a.saveWorkshopCanvas(free, state, code);
  track('workshop-saved-to-account');
  return { kind: 'saved', slot: free };
}

/** Replaces the chosen account canvas with this workshop canvas (after the person confirmed). */
export async function replaceWithWorkshop(code: string, slot: Slot): Promise<void> {
  const a = await accountApi();
  await a.saveWorkshopCanvas(slot, forAccount(readState(workshopCanvasKey(code)) ?? initialState()), code);
  track('workshop-saved-to-account');
}

export class UnlinkedError extends Error {
  name = 'UnlinkedError';
}

/** Sends the latest canvas to the account now (before leaving). */
export async function flushToAccount(code: string, slot: Slot): Promise<CanvasState> {
  const s = forAccount(readState(workshopCanvasKey(code)) ?? initialState());
  if (!(await (await accountApi()).saveLinkedCanvas(slot, s, code))) throw new UnlinkedError();
  return s;
}

/**
 * Keeps the account copy up to date: saves about 1.5 seconds after each change. Stops if the copy
 * was deleted or replaced from My canvases meanwhile.
 */
export function AccountMirror({ code, slot, onUnlinked }: { code: string; slot: Slot | null; onUnlinked: () => void }) {
  const { state } = useCanvas();
  const saved = useRef(state);
  useEffect(() => {
    if (!slot || state === saved.current) return;
    const t = window.setTimeout(async () => {
      const a = await accountApi();
      a.saveLinkedCanvas(slot, forAccount(state), code).then(
        (ok) => {
          if (ok) saved.current = state;
          else onUnlinked();
        },
        () => {},
      );
    }, 1500);
    return () => window.clearTimeout(t);
  }, [slot, state, code, onUnlinked]);
  return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type DialogMode =
  | { kind: 'email' }
  | { kind: 'sent'; email: string }
  | { kind: 'confirm' }
  | { kind: 'choose'; canvases: SavedCanvas[] };

interface DialogProps {
  mode: DialogMode | null;
  error: string;
  busy: boolean;
  onClose: () => void;
  onSendLink: (email: string) => void;
  onConfirm: (email: string) => void;
  onReplace: (slot: Slot) => void;
}

/** Signing in from a workshop, and choosing which canvas to replace when the account is full. */
export function SaveToAccountDialog({ mode, error, busy, onClose, onSendLink, onConfirm, onReplace }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState('');
  const [choice, setChoice] = useState<Slot | null>(null);
  const [now] = useState(() => Date.now());
  // A new step of the dialog starts fresh (adjusting state during render, not in an effect).
  const [shown, setShown] = useState(mode);
  if (shown !== mode) {
    setShown(mode);
    setInvalid('');
    setChoice(null);
  }

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (mode && !d.open) d.showModal();
    if (!mode && d.open) d.close();
  }, [mode]);

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setInvalid('Enter a valid email address.');
      document.getElementById(`${uid}-email`)?.focus();
      return;
    }
    setInvalid('');
    if (mode?.kind === 'confirm') onConfirm(email.trim());
    else onSendLink(email.trim());
  };

  const submitChoice = (e: FormEvent) => {
    e.preventDefault();
    if (!choice) {
      setInvalid('Choose the canvas to replace.');
      document.querySelector<HTMLInputElement>(`input[name="${uid}-slot"]`)?.focus();
      return;
    }
    onReplace(choice);
  };

  const message = invalid || error;
  const title = (c: SavedCanvas) => c.name || 'Untitled canvas';
  const chosen = mode?.kind === 'choose' ? mode.canvases.find((c) => c.slot === choice) : undefined;

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={`${uid}-h`} onClose={onClose}>
      <h2 id={`${uid}-h`}>{mode?.kind === 'choose' ? 'Your account is full' : 'Save to your account'}</h2>
      {message && (
        <p id={`${uid}-err`} className="ws-error" role="alert">
          {message}
        </p>
      )}

      {(mode?.kind === 'email' || mode?.kind === 'confirm') && (
        <form className="ws-form" noValidate onSubmit={submitEmail}>
          <p>
            {mode.kind === 'confirm'
              ? 'Confirm the email you used to request this link.'
              : 'Save this canvas to a free account so you can open it from My canvases, on any device, even after the workshop ends. Enter your email and we will send you a link to sign in. No password needed.'}
          </p>
          <label htmlFor={`${uid}-email`}>Email</label>
          <input
            id={`${uid}-email`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(invalid) || undefined}
            aria-describedby={message ? `${uid}-err` : undefined}
          />
          <p className="ws-hint">
            Creating an account does not sign you up for emails. See our <a href="./privacy.html">Privacy Notice</a>.
          </p>
          <div className="dialog__actions">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {mode.kind === 'confirm' ? 'Sign in' : 'Email me a link'}
            </button>
          </div>
        </form>
      )}

      {mode?.kind === 'sent' && (
        <>
          <p role="status">
            Check your email at <strong>{mode.email}</strong> and open the link on this device. Your canvas saves to
            your account once you are signed in. You can keep working in the meantime.
          </p>
          <div className="dialog__actions">
            <button type="button" className="btn btn--primary" onClick={() => ref.current?.close()}>
              Done
            </button>
          </div>
        </>
      )}

      {mode?.kind === 'choose' && (
        <form className="ws-form" noValidate onSubmit={submitChoice}>
          <p>
            A free account holds three canvases. To save this workshop canvas, choose one to replace. The canvas you
            replace is deleted from your account and cannot be recovered, so download a backup first if you want to keep
            it.
          </p>
          <fieldset className="ws-choice" aria-describedby={message ? `${uid}-err` : undefined}>
            <legend>Replace which canvas?</legend>
            {mode.canvases.map((c) => (
              <label key={c.slot}>
                <input
                  type="radio"
                  name={`${uid}-slot`}
                  checked={choice === c.slot}
                  onChange={() => setChoice(c.slot)}
                />
                {title(c)} <span className="ws-hint">(changed {timeAgo(c.updatedAt, now)})</span>
              </label>
            ))}
          </fieldset>
          <div className="dialog__actions">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {chosen ? `Replace "${title(chosen)}"` : 'Replace'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
