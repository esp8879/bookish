import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { Book } from '../types';
import { lastRead, rankAt, UP_NEXT } from '../lib/books';
import { daysBetween, fmtDate, isFullDate } from '../lib/dates';
import { useStore } from '../data/store';
import { useUI } from '../ui';

/** How far the list's scroll container has scrolled: the main screen scrolls itself (if it ever overflows), other screens scroll the page. */
const scrollTop = (el: HTMLElement) => (el.closest('.screen.home') as HTMLElement | null)?.scrollTop ?? window.scrollY;

/** How long a press on a handle-less row must hold before the row lifts, and how far the finger may wander meanwhile. */
const HOLD_MS = 350;
const HOLD_SLOP = 8;

interface Drag { id: string; from: number; to: number; startY: number; scrollY: number; dy: number; tops: number[]; heights: number[] }

/** "Didn't finish · Aug 20 · 3 days in" for a queued book that was set aside before. */
export function SetAside({ book }: { book: Book }) {
  const r = lastRead(book);
  if (r?.status !== 'dnf') return null;
  const days = isFullDate(r.started) && isFullDate(r.ended) ? daysBetween(r.started, r.ended) : null;
  return (
    <>
      <span className="set-aside">Didn't finish{r.ended && ` · ${fmtDate(r.ended)}`}{days != null && days > 0 && ` · ${days} ${days === 1 ? 'day' : 'days'} in`}</span>
      {r.note && <span className="note clamp one">{r.note}</span>}
    </>
  );
}

/**
 * The queue, or its first rows (Up Next on Home), reordered by dragging the handle.
 * `queue` is the whole queue in order, so a move on Home lands in the right place in the full list.
 * `numbered` marks the Up Next rows with a small numeral.
 * `handles={false}` (Home) drops the handles: a row lifts after a press-and-hold instead, so a glance at Up Next isn't an editing screen.
 */
export function QueueList({ books, queue, sortable = true, numbered = false, handles = true }: { books: Book[]; queue: Book[]; sortable?: boolean; numbered?: boolean; handles?: boolean }) {
  const { update } = useStore();
  const { openBook } = useUI();
  const list = useRef<HTMLOListElement>(null);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragging = useRef(false);
  dragging.current = drag != null;
  /** A press on a handle-less row, waiting to become a drag. */
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  /** A drag just ended on this row: swallow the click that follows so it doesn't open the book. */
  const dropped = useRef(false);

  // Once a row is lifted, the finger moving must drag it rather than scroll the screen (iOS ignores touch-action set mid-gesture).
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const stop = (e: TouchEvent) => { if (dragging.current) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, []);

  const begin = (el: HTMLElement, pointerId: number, y: number, i: number) => {
    // After a hold the pointer may already be gone (lifted just as the timer fired); the drag then simply ends on the next up.
    try { el.setPointerCapture(pointerId); } catch { /* no active pointer */ }
    const rects = rows.current.slice(0, books.length).map((r) => r!.getBoundingClientRect());
    setDrag({ id: books[i].id, from: i, to: i, startY: y, scrollY: scrollTop(el), dy: 0, tops: rects.map((r) => r.top), heights: rects.map((r) => r.height) });
  };
  const down = (e: PointerEvent, i: number) => {
    e.preventDefault();
    begin(e.currentTarget as HTMLElement, e.pointerId, e.clientY, i);
  };
  const cancelHold = () => { if (hold.current) { clearTimeout(hold.current.timer); hold.current = null; } };
  const holdDown = (e: PointerEvent, i: number) => {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement, id = e.pointerId, x = e.clientX, y = e.clientY;
    cancelHold();
    dropped.current = false;
    hold.current = { x, y, timer: window.setTimeout(() => { hold.current = null; dropped.current = true; begin(el, id, y, i); }, HOLD_MS) };
  };
  const holdMove = (e: PointerEvent) => {
    if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_SLOP) cancelHold();
    move(e);
  };
  const holdUp = () => { cancelHold(); up(); };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    // Row positions were measured in page terms at the start; if the page scrolls mid-drag, follow it.
    const dy = e.clientY - drag.startY + (scrollTop(e.currentTarget as HTMLElement) - drag.scrollY);
    const center = drag.tops[drag.from] + dy + drag.heights[drag.from] / 2;
    let to = 0;
    for (let i = 0; i < drag.tops.length; i++) if (center > drag.tops[i] + drag.heights[i] / 2) to = i;
    if (center < drag.tops[0] + drag.heights[0] / 2) to = 0;
    setDrag({ ...drag, dy, to });
  };
  const up = () => {
    if (!drag) return;
    if (drag.to !== drag.from) update(drag.id, { rank: rankAt(queue.filter((b) => b.id !== drag.id), drag.to) });
    setDrag(null);
  };

  /** Keyboard reordering: arrow keys on a focused handle move the book one place in the whole queue. */
  const key = (e: KeyboardEvent, b: Book) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const from = queue.findIndex((x) => x.id === b.id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= queue.length) return;
    update(b.id, { rank: rankAt(queue.filter((x) => x.id !== b.id), to) });
  };

  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    const h = drag.heights[drag.from];
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -h;
    if (drag.from > drag.to && i < drag.from && i >= drag.to) return h;
    return 0;
  };
  /** Where a row will sit once the drag drops, so the Up Next numerals follow along. */
  const position = (i: number) => {
    if (!drag) return i;
    if (i === drag.from) return drag.to;
    const s = shift(i);
    return s < 0 ? i - 1 : s > 0 ? i + 1 : i;
  };

  return (
    <ol ref={list} className={`list shelf${drag ? ' dragging' : ''}${numbered ? ' numbered' : ''}${handles ? '' : ' hold'}`}>
      {books.map((b, i) => {
        const pos = position(i);
        const isCutoff = numbered && books.length > UP_NEXT && pos === UP_NEXT - 1;
        return (
          <li key={b.id} ref={(el) => { rows.current[i] = el; }}
            className={`${drag?.id === b.id ? 'lifted' : ''}${isCutoff ? ' cutoff' : ''}`.trim()}
            style={{ transform: `translateY(${drag?.id === b.id ? drag.dy : shift(i)}px)` }}>
            {numbered && <span className={`pos${pos < UP_NEXT ? ' on' : ''}`} aria-hidden>{String(pos + 1).padStart(2, '0')}</span>}
            <button className="row-main"
              onClick={() => { if (dropped.current) { dropped.current = false; return; } openBook(b.id); }}
              {...(sortable && !handles && {
                onPointerDown: (e: PointerEvent) => holdDown(e, i), onPointerMove: holdMove, onPointerUp: holdUp, onPointerCancel: holdUp,
                onContextMenu: (e: MouseEvent) => e.preventDefault(),
              })}>
              <span className="title">{b.title}</span>
              {b.author && <span className="author">{b.author}</span>}
              <SetAside book={b} />
            </button>
            {sortable && handles && <button type="button" className="handle" aria-label={`Reorder ${b.title}`} title="Drag, or use the arrow keys, to reorder"
              onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => key(e, b)}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M4 6.75h10M4 11.25h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>}
          </li>
        );
      })}
    </ol>
  );
}
