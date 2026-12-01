/**
 * Free accounts: up to three canvases saved online (users/<uid>/canvases/c1..c3). Loaded on demand,
 * so people who never sign in never download Firebase. Rules: database.rules.json ("users").
 */
import { get, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import type { CanvasState } from '../state/types';
import { currentAccount, fb } from '../workshop/firebase';
import { isAllowedHostEmail } from '../workshop/config';

export {
  completeHostSignIn as completeEmailSignIn,
  currentAccount,
  deleteSignedInUser,
  isHostLink as isEmailLink,
  sendAccountLink,
  signOutHost as signOut,
} from '../workshop/firebase';

export const SLOTS = ['c1', 'c2', 'c3'] as const;
export type Slot = (typeof SLOTS)[number];
export const MAX_CANVASES = SLOTS.length;

export interface SavedCanvas {
  slot: Slot;
  name: string;
  state: string;
  updatedAt: number;
  /** Set when this is a workshop canvas saved to the account: the workshop code it stays linked to. */
  workshop?: string;
}

const path = (uid: string, slot?: Slot) => `users/${uid}/canvases${slot ? `/${slot}` : ''}`;

async function uid(): Promise<string> {
  const a = await currentAccount();
  if (!a) throw new Error('Not signed in');
  return a.uid;
}

/** The account's saved canvases, most recently changed first. */
export async function listCanvases(): Promise<SavedCanvas[]> {
  const snap = await get(ref(fb().db, path(await uid())));
  const all = (snap.val() as Record<string, Omit<SavedCanvas, 'slot'>> | null) ?? {};
  return Object.entries(all)
    .filter(([slot]) => (SLOTS as readonly string[]).includes(slot))
    .map(([slot, c]) => ({
      slot: slot as Slot,
      name: c.name ?? '',
      state: c.state,
      updatedAt: c.updatedAt,
      ...(c.workshop ? { workshop: c.workshop } : {}),
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

const fields = (state: CanvasState) => ({
  state: JSON.stringify(state),
  name: state.details.title.trim().slice(0, 120),
  updatedAt: serverTimestamp(),
});

/** Saves changes, keeping the canvas's workshop link (if any). */
export async function saveCanvas(slot: Slot, state: CanvasState): Promise<void> {
  await update(ref(fb().db, path(await uid(), slot)), fields(state));
}

/**
 * Saves a workshop canvas's changes, but only while the slot is still linked to that workshop (it may
 * have been deleted or replaced from My canvases on another device). Returns false if not.
 */
export async function saveLinkedCanvas(slot: Slot, state: CanvasState, workshop: string): Promise<boolean> {
  const base = path(await uid(), slot);
  const linked = await get(ref(fb().db, `${base}/workshop`));
  if (linked.val() !== workshop) return false;
  await update(ref(fb().db, base), fields(state));
  return true;
}

/**
 * Saves a workshop canvas into a slot, replacing whatever was there, and links the slot to the
 * workshop so its changes keep saving there, every time the person returns to the workshop.
 */
export async function saveWorkshopCanvas(slot: Slot, state: CanvasState, workshop: string): Promise<void> {
  await set(ref(fb().db, path(await uid(), slot)), { ...fields(state), workshop });
}

export const deleteCanvas = async (slot: Slot) => remove(ref(fb().db, path(await uid(), slot)));

/** Removes all saved canvases, then the account itself. */
export async function deleteAccount(): Promise<void> {
  const { deleteSignedInUser } = await import('../workshop/firebase');
  const a = await currentAccount();
  // Facilitators: delete the canvases they own and leave the ones shared with them.
  if (a && isAllowedHostEmail(a.email)) await (await import('./team')).removeAllTeamCanvases();
  await remove(ref(fb().db, `users/${await uid()}`));
  await deleteSignedInUser();
}

/** Adds a confirmed email to the MailerLite "Canvas" group (only if they ticked the box). */
export async function subscribeToUpdates(email: string): Promise<void> {
  await fetch('/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  }).catch(() => {});
}
