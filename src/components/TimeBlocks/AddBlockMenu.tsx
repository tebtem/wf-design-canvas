import { useEffect, useId, useRef, useState } from 'react';
import { newId, useCanvas } from '../../state/CanvasContext';
import { BANK_MINUTES, BREAK_MINUTES, DRAFT_NAMES, type BlockMinutes, type DraftId } from '../../state/types';
import { CupIcon, PlusIcon } from '../Icons';

const CHOICES: { minutes: BlockMinutes; isBreak: boolean }[] = [
  ...BANK_MINUTES.map((minutes) => ({ minutes, isBreak: false })),
  { minutes: BREAK_MINUTES, isBreak: true },
];

/** "Add block" at the bottom of a draft: pick a length and it goes on the end, no dragging needed. */
export function AddBlockMenu({ draftId, announce }: { draftId: DraftId; announce: (msg: string) => void }) {
  const { dispatch } = useCanvas();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // Opening moves focus to the first choice; Escape or a click elsewhere closes it.
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLButtonElement>('.add-block__menu button')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const add = (minutes: BlockMinutes, isBreak: boolean) => {
    dispatch({ type: 'addBlock', draftId, id: newId(), minutes, isBreak });
    announce(`${minutes} minute ${isBreak ? 'break' : 'block'} added to the end of ${DRAFT_NAMES[draftId]}.`);
    setOpen(false);
    toggle.current?.focus();
  };

  return (
    <div ref={wrap} className="add-block no-print">
      <button
        ref={toggle}
        type="button"
        className="btn btn--small"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        <PlusIcon />
        Add block
      </button>
      {open && (
        <div id={menuId} className="add-block__menu" role="group" aria-label={`Add to the end of ${DRAFT_NAMES[draftId]}`}>
          {CHOICES.map(({ minutes, isBreak }) => (
            <button
              key={isBreak ? 'break' : minutes}
              type="button"
              className="chip-btn"
              aria-label={isBreak ? `Add a ${minutes} minute break` : `Add a ${minutes} minute block`}
              onClick={() => add(minutes, isBreak)}
            >
              {isBreak ? (
                <>
                  <CupIcon /> Break
                </>
              ) : (
                `${minutes} min`
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
