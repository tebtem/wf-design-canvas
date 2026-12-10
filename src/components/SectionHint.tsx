import { createContext, type PointerEvent as ReactPointerEvent, useContext, useEffect, useId, useRef, useState } from 'react';
import { track } from '../analytics';
import { LEARN_URL } from './Footer';
import { ExternalIcon } from './Icons';

/** Which mini course module teaches each canvas section, keyed by section title. */
const MODULES: Record<string, string> = {
  'Session Brief': 'Module 3: Session Brief',
  'Participants at the Center': 'Module 4: Participants at the Center',
  'Participant Before': 'Module 4: Participants at the Center',
  'Participant After': 'Module 4: Participants at the Center',
  'Facilitator at the Center': 'Module 5: Facilitator at the Center',
  'Time Blocks': 'Module 6: Time Blocks',
  'Flow, Function, and Form': 'Module 7: Flow, Function, Form, and Activities',
  'Activity Ideation': 'Module 7: Flow, Function, Form, and Activities',
  'Session Outline': 'Module 8: Session Outline',
};

/** On for the solo canvas only; workshops (often run in the courses themselves) leave it off. */
export const SectionHintsContext = createContext(false);

/** A "?" beside a section title that points to the mini course module teaching it. */
export function SectionHint({ section }: { section: string }) {
  const enabled = useContext(SectionHintsContext);
  const module = MODULES[section];
  // "hover" closes when the pointer leaves; "pinned" (click or keyboard) stays until dismissed.
  const [mode, setMode] = useState<'closed' | 'hover' | 'pinned'>('closed');
  const open = mode !== 'closed';
  const setOpen = (v: boolean) => setMode(v ? 'pinned' : 'closed');
  const timer = useRef<number | undefined>(undefined);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      btn.current?.focus();
    };
    const leave = (e: FocusEvent) => {
      if (!wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
    };
    const el = wrap.current;
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    el?.addEventListener('focusout', leave);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
      el?.removeEventListener('focusout', leave);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Short delays so the box does not flash open while the pointer passes by,
  // and stays open long enough to move onto it and use the link.
  const hoverIn = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    if (mode !== 'closed') return;
    timer.current = window.setTimeout(() => {
      setMode('hover');
      track('hint-opened', { section, via: 'hover' });
    }, 250);
  };
  const hoverOut = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMode((m) => (m === 'hover' ? 'closed' : m)), 400);
  };

  if (!enabled || !module) return null;

  return (
    <div className="hint no-print" ref={wrap} onPointerEnter={hoverIn} onPointerLeave={hoverOut}>
      <button
        ref={btn}
        type="button"
        className="hint__btn"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Help with ${section}`}
        onClick={() => {
          window.clearTimeout(timer.current);
          // A click while hover-open keeps it open; a second click closes it.
          if (mode === 'closed') track('hint-opened', { section, via: 'click' });
          setOpen(mode !== 'pinned');
        }}
      >
        ?
      </button>
      <div id={id} className="hint__pop" hidden={!open}>
        <p>
          Learn how to use this section in <strong>{module}</strong> of the mini course.
        </p>
        <a
          className="btn btn--small btn--pink"
          href={LEARN_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('learn-clicked', { from: 'section-hint', section })}
        >
          Take the mini course<span className="sr-only"> (opens in a new tab)</span>
          <ExternalIcon />
        </a>
      </div>
    </div>
  );
}
