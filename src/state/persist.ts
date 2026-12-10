import { draftSignature, emptyDetails, initialState } from './reducer';
import { clampStep, FLOW_MAX, FLOW_ROW, isValidFlowOrder } from './cells';
import { clampMinutes, DEFAULT_START, DRAFT_IDS, STICKY_COLORS, type CanvasDetails, type DraftId, type Outline, type CanvasState, type Cell, type TimeBlock } from './types';

/** Blocks saved before notes existed get an empty notes field. */
const migrateBlocks = (blocks: TimeBlock[] = []) =>
  blocks.map((b) =>
    b.kind === 'day'
      ? { id: b.id, kind: 'day' as const, minutes: 0, label: '', notes: '', ...(typeof b.start === 'number' ? { start: b.start } : {}) }
      : (({ isBreak, ...rest }) => ({
          ...rest,
          minutes: clampMinutes(b.minutes),
          notes: b.notes ?? '',
          ...(isBreak === true ? { isBreak: true } : {}),
        }))(b),
  );

/**
 * Keep stickies saved with a color that no longer exists (e.g. the old "green") readable, and turn
 * text typed into a cell before cells became sticky-only into the cell's first sticky note.
 */
function migrateCells(cells: Record<string, Cell>): Record<string, Cell> {
  return Object.fromEntries(
    Object.entries(cells).map(([id, c]) => {
      const stickies = (c.stickies ?? []).map((st) => (STICKY_COLORS.includes(st.color) ? st : { ...st, color: 'orange' as const }));
      const text = (c.text ?? '').trim();
      if (text) stickies.unshift({ id: `text-${id}`, text, color: 'yellow' });
      return [id, c.title ? { text: '', stickies, title: str(c.title) } : { text: '', stickies }];
    }),
  );
}

/**
 * The outline's own blocks. Canvases saved before the outline kept a copy followed their draft, so
 * they start with a copy of it and look the same as before.
 */
function migrateOutlineBlocks(o: Partial<Outline> | undefined, drafts: Record<DraftId, TimeBlock[]>, draft: DraftId) {
  if (Array.isArray(o?.blocks)) return migrateBlocks(o.blocks);
  if (o?.blocks === null) return null;
  return drafts[draft].length ? drafts[draft].map((b) => ({ ...b })) : null;
}

function migrateOutline(o: Partial<Outline> | undefined, draftCount: number, drafts: Record<DraftId, TimeBlock[]>): Outline {
  const draft = o?.draft && DRAFT_IDS.slice(0, draftCount).includes(o.draft) ? o.draft : 'd1';
  const rows = Object.fromEntries(
    Object.entries(o?.rows ?? {}).map(([id, r]) => [id, { activities: str(r?.activities), moves: str(r?.moves) }]),
  );
  const start = typeof o?.start === 'number' && o.start >= 0 && o.start < 1440 ? Math.round(o.start) : DEFAULT_START;
  const blocks = migrateOutlineBlocks(o, drafts, draft);
  const sourceSig = typeof o?.sourceSig === 'string' ? o.sourceSig : undefined;
  return { draft, start, rows, blocks, ...(sourceSig ? { sourceSig } : {}) };
}

/**
 * Each draft's start time. Before drafts had their own, they used the outline's. An empty draft still
 * at the old midnight default moves to the new 9:00 AM default.
 */
function migrateDraftStart(
  parsed: Partial<CanvasState>,
  outlineStart: number,
  drafts: Record<DraftId, TimeBlock[]>,
): Record<DraftId, number> {
  const saved = parsed.draftStart;
  const ok = (id: DraftId) => {
    const v = saved?.[id];
    const n = typeof v === 'number' && v >= 0 && v < 1440 ? Math.round(v) : outlineStart;
    return n === 0 && !drafts[id].length ? DEFAULT_START : n;
  };
  return { d1: ok('d1'), d2: ok('d2'), d3: ok('d3') };
}

/** A saved column order, with the column count it implies; null for canvases saved before reordering. */
function migrateFlowOrder(parsed: Partial<CanvasState>): number[] | null {
  const saved = parsed.flowOrder;
  return Array.isArray(saved) && saved.length >= FLOW_ROW && saved.length % FLOW_ROW === 0 && isValidFlowOrder(saved, saved.length) ? saved : null;
}

/** Rows of six; never hide a column that has something in it (older canvases had nine columns). */
function migrateFlowColumns(parsed: Partial<CanvasState>): number {
  const used = Object.entries(parsed.cells ?? {})
    .filter(([id, c]) => id.startsWith('flow.') && ((c.stickies?.length ?? 0) > 0 || (c.text ?? '').trim() || (c.title ?? '').trim()))
    .map(([id]) => Number(id.slice(5)) + 1);
  const saved = typeof parsed.flowColumns === 'number' ? parsed.flowColumns : FLOW_ROW;
  const needed = Math.max(saved, ...used, FLOW_ROW);
  return Math.min(FLOW_MAX, Math.ceil(needed / FLOW_ROW) * FLOW_ROW);
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const migrateDetails = (d: Partial<CanvasDetails> | undefined): CanvasDetails =>
  d ? { title: str(d.title), client: str(d.client), participants: str(d.participants) } : emptyDetails();

export const STORAGE_KEY = 'wf-design-canvas:v1';

/** Parse saved canvas JSON. Returns null when it is missing or not a canvas. */
export function parseState(raw: string | null | undefined): CanvasState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CanvasState>;
    if (parsed?.version !== 1 || typeof parsed.cells !== 'object' || !parsed.drafts) return null;
    const d2 = migrateBlocks(parsed.drafts.d2);
    const d3 = migrateBlocks(parsed.drafts.d3);
    const old = parsed as { showDraft2?: boolean };
    const saved = typeof parsed.draftCount === 'number' ? parsed.draftCount : old.showDraft2 ? 2 : 1;
    // Never hide a draft that has blocks in it.
    const order = migrateFlowOrder(parsed);
    const draftCount = Math.max(1, Math.min(3, Math.floor(saved)), d3.length ? 3 : d2.length ? 2 : 1);
    const drafts = { d1: migrateBlocks(parsed.drafts.d1), d2, d3 };
    const outline = migrateOutline(parsed.outline, draftCount, drafts);
    const draftStart = migrateDraftStart(parsed, outline.start, drafts);
    // Older canvases followed their draft, so the copy they start with matches it.
    if (outline.blocks && !outline.sourceSig && !Array.isArray(parsed.outline?.blocks)) {
      outline.sourceSig = draftSignature(drafts[outline.draft], draftStart[outline.draft]);
    }
    return {
      version: 1,
      details: migrateDetails(parsed.details),
      cells: migrateCells(parsed.cells ?? {}),
      drafts,
      draftStart,
      draftCount,
      outline,
      ...(order ? { flowColumns: order.length, flowOrder: order } : { flowColumns: migrateFlowColumns(parsed) }),
      // Canvases saved before the guide existed open fully revealed.
      step: clampStep(parsed.step),
    };
  } catch {
    return null;
  }
}

/** The saved canvas for this key, or null if there is none. */
export function readState(key = STORAGE_KEY): CanvasState | null {
  try {
    return parseState(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function loadState(key = STORAGE_KEY): CanvasState {
  return readState(key) ?? initialState();
}

/** Returns true when the save succeeded. */
export function saveState(state: CanvasState, key = STORAGE_KEY): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
