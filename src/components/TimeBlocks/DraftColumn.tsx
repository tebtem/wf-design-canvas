import type { ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { breakMinutes, schedule, totalMinutes, totalWithBreaks } from '../../state/reducer';
import { newId, useCanvas } from '../../state/CanvasContext';
import { DayDivider } from './DayDivider';
import { PlusIcon } from '../Icons';
import { DRAFT_NAMES, hhmm, type DraftId, type TimeBlock } from '../../state/types';
import { TimeBlockCard } from './TimeBlockCard';
import { TimeField } from '../TimeField';
import { XIcon } from '../Icons';
import { draftDroppableId, type DragData } from './dnd';

interface Props {
  draftId: DraftId;
  blocks: TimeBlock[];
  announce: (msg: string) => void;
  /** Shown for drafts that can be removed. */
  onRemove?: () => void;
  footer?: ReactNode;
  /** Adds a "Day 2" divider to the end of this draft. */
  onAddDay?: () => void;
}

export function DraftColumn({ draftId, blocks, announce, onRemove, footer, onAddDay }: Props) {
  const { state, dispatch, readOnly } = useCanvas();
  const data: DragData = { type: 'draft', draftId };
  const { setNodeRef, isOver } = useDroppable({ id: draftDroppableId(draftId), data });
  const headingId = `draft-${draftId}-heading`;
  const total = totalMinutes(blocks);

  const { slots, days } = schedule(blocks, state.draftStart[draftId]);
  const multiDay = days.length > 1;
  return (
    <div ref={setNodeRef} className={`draft${isOver ? ' is-over' : ''}`} role="group" aria-labelledby={headingId}>
      <div className="draft__head">
        <h3 id={headingId} className="draft__title" tabIndex={-1}>
          {DRAFT_NAMES[draftId]}
        </h3>
        <p className="draft__total" aria-live="polite">
          {blocks.length
            ? `${multiDay ? `${days.length} days · ` : ''}Total ${totalWithBreaks(total, breakMinutes(blocks))}`
            : 'No blocks yet'}
        </p>
        {/* Time Blocks keeps its own clock; the Session Outline has a separate one. */}
        <p className="draft__start">
          {multiDay ? 'Day 1 starts' : 'Starts'}{' '}
          <TimeField
            kind="clock"
            value={state.draftStart[draftId]}
            label={`${DRAFT_NAMES[draftId]} start time`}
            readOnly={readOnly}
            onCommit={(t) => {
              dispatch({ type: 'setDraftStart', draftId, start: t });
              announce(`${DRAFT_NAMES[draftId]} starts at ${hhmm(t)}.`);
            }}
            onInvalid={announce}
          />
        </p>
        {onRemove && (
          <button
            type="button"
            className="icon-btn no-print"
            aria-label={`Remove ${DRAFT_NAMES[draftId]}`}
            title={`Remove ${DRAFT_NAMES[draftId]}`}
            onClick={onRemove}
          >
            <XIcon />
          </button>
        )}
      </div>
      <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
        <ol className="draft__list">
          {multiDay && (
            <li className="day-divider day-divider--first">
              <span className="day-divider__name">Day 1</span>
              <span className="day-divider__meta">
                {days[0].total > 0 ? totalWithBreaks(days[0].total, days[0].breaks) : 'No blocks yet'}
              </span>
            </li>
          )}
          {slots.map(({ block: b, day, start }, i) =>
            b.kind === 'day' ? (
              <DayDivider
                key={b.id}
                divider={b}
                draftId={draftId}
                day={day}
                start={start}
                total={days[day - 1].total}
                breaks={days[day - 1].breaks}
                index={i}
                count={blocks.length}
                announce={announce}
              />
            ) : (
              <TimeBlockCard
                key={b.id}
                block={b}
                draftId={draftId}
                index={i}
                count={blocks.length}
                start={start}
                announce={announce}
              />
            ),
          )}
        </ol>
      </SortableContext>
      {blocks.length === 0 && (
        <p className="draft__empty no-print">Drag blocks here from the Time Block Bank, or use Add block below.</p>
      )}
      {!readOnly && (
        <div className="draft__actions no-print">
          <button
            type="button"
            className="btn btn--small"
            onClick={() => {
              dispatch({ type: 'addBlock', draftId, id: newId(), minutes: 30 });
              announce(`30 minute block added to the end of ${DRAFT_NAMES[draftId]}. You can change its length.`);
            }}
          >
            <PlusIcon />
            Add block
          </button>
          {onAddDay && blocks.length > 0 && (
            <button type="button" className="btn btn--small" onClick={onAddDay}>
              <PlusIcon />
              Add next day
            </button>
          )}
        </div>
      )}
      {footer}
    </div>
  );
}
