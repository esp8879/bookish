import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PartialDate } from '../types';
import { isFullDate, today } from '../lib/dates';

/** Stop the page behind an overlay from scrolling; counted, since a sheet can open over the book page. */
let locks = 0;
export function useBodyLock() {
  useEffect(() => {
    if (locks++ === 0) document.body.classList.add('locked');
    return () => { if (--locks === 0) document.body.classList.remove('locked'); };
  }, []);
}

/**
 * Bottom sheet. On iOS the keyboard covers the bottom of the layout viewport, so the sheet follows
 * the visual viewport: it sits on top of the keyboard and never grows taller than what's visible.
 * With `action` (e.g. Save), the header becomes a Cancel / action bar that stays pinned while the body scrolls,
 * and on a phone the sheet is anchored to the top (see `.sheet.form`), so its fields never wait on the keyboard.
 * `closeButton={false}` drops the header's Close when the sheet ends in its own way out (Escape and the backdrop still close it).
 * `lead` comes before the title (the finish stamp); `showTitle={false}` keeps the title for screen readers only.
 */
export function Sheet({ title, onClose, children, action, closeButton = true, lead, showTitle = true }: { title: string; onClose: () => void; children: ReactNode; action?: ReactNode; closeButton?: boolean; lead?: ReactNode; showTitle?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    const fit = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.setProperty('--kb', `${kb}px`);
      el.style.setProperty('--vvh', `${vv.height}px`);
      el.style.setProperty('--vvtop', `${vv.offsetTop}px`);
      el.classList.toggle('kb', kb > 40);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  useBodyLock();
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet${action ? ' form' : ''}`} role="dialog" aria-label={title} ref={ref}>
        {action ? (
          <div className="sheet-bar"><button className="btn link" onClick={onClose}>Cancel</button>{action}</div>
        ) : null}
        {lead}
        {(showTitle || (!action && closeButton)) && <div className="sheet-head">{showTitle && <h2>{title}</h2>}{!action && closeButton && <button className="btn link" onClick={onClose}>Close</button>}</div>}
        {children}
      </div>
    </>
  );
}

/**
 * The top of every screen but the main one: a fixed nav row (a spacer keeps its spot in the flow) with the screen's
 * one action on the right and a soft fade beneath it once content is passing under. On the screens the island opens,
 * the title sits in that row; the book page, a step deeper, has back on the left (named for where it goes) and its title below.
 */
export function ScreenHeader({ back, action, sub, children }: { back?: { label: string; onClick: () => void }; action?: ReactNode; sub?: ReactNode; children: ReactNode }) {
  const nav = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    // Book pages scroll inside their own overlay; the other screens scroll the window.
    const box = nav.current?.closest('.page') as HTMLElement | null;
    const check = () => setScrolled((box ? box.scrollTop : window.scrollY) > 4);
    const target: HTMLElement | Window = box ?? window;
    check();
    target.addEventListener('scroll', check, { passive: true });
    return () => target.removeEventListener('scroll', check);
  }, []);
  const hasSub = !back && sub != null;
  return (
    <header className="screen-head">
      <div className={`screen-nav-space${hasSub ? ' has-sub' : ''}`} aria-hidden />
      <div ref={nav} className={`screen-nav${hasSub ? ' has-sub' : ''}${scrolled ? ' scrolled' : ''}`}>
        {hasSub ? (
          <>
            <div className="screen-nav-row"><div className="screen-nav-title">{children}</div>{action}</div>
            <div className="screen-nav-sub">{sub}</div>
          </>
        ) : (
          <>
            {back ? (
              <button className="nav-back" onClick={back.onClick}>
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M12.5 4L6.5 10l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {back.label}
              </button>
            ) : <div className="screen-nav-title">{children}</div>}
            {action}
          </>
        )}
      </div>
      {back && <div className="screen-title">{children}</div>}
    </header>
  );
}

/** Plus sign for add buttons. */
export const PlusIcon = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden><path d="M6.5 2v9M2 6.5h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);

/** The name, set like a dictionary headword: book·ish, the syllable dot in brass. On the main screen only as the mini mark. */
export function Wordmark({ size }: { size?: 'big' | 'small' | 'mini' }) {
  return <span className={`wordmark${size ? ` ${size}` : ''}`} aria-label="bookish">book<span className="wm-dot" aria-hidden>·</span>ish</span>;
}

/** Magnifier for search buttons. */
export const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M12.6 12.6L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);

/** The island's icons: one uniform line weight (1.65) and 24-unit grid so all four read as one crisp set. */
const IslandIcon = ({ children }: { children: ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
/** A clean architectural house. */
export const HomeIcon = () => <IslandIcon><path d="M3.75 10.5L12 3.75l8.25 6.75" /><path d="M6 9v10.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9" /><path d="M10 20.5v-5.75a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5.75" /></IslandIcon>;
/** An ordered list: crisp markers and lines for the reading queue. */
export const QueueIcon = () => <IslandIcon><circle cx="5" cy="6.5" r="1.15" fill="currentColor" stroke="none" /><circle cx="5" cy="12" r="1.15" fill="currentColor" stroke="none" /><circle cx="5" cy="17.5" r="1.15" fill="currentColor" stroke="none" /><path d="M9.5 6.5h10.5M9.5 12h10.5M9.5 17.5h7.5" /></IslandIcon>;
/** Three bars on a baseline, matching the monthly chart on Stats. */
export const StatsIcon = () => <IslandIcon><path d="M3.5 20h17" /><rect x="5.5" y="11.5" width="3" height="8.5" rx="1" /><rect x="10.5" y="4.5" width="3" height="15.5" rx="1" /><rect x="15.5" y="8.5" width="3" height="11.5" rx="1" /></IslandIcon>;
/** Two sliders. */
export const SettingsIcon = () => <IslandIcon><path d="M4 7.5h8.25M16.75 7.5H20M4 16.5h3.25M11.75 16.5H20" /><circle cx="14.5" cy="7.5" r="2.25" /><circle cx="9.5" cy="16.5" r="2.25" /></IslandIcon>;

/** Section label in the card-catalog style: small caps with a hairline running to the edge. */
export function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="label"><span>{children}</span><i />{right}</div>;
}

export function Seg<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

/** A calendar date. Year-only values (imported) show as such until a day is picked. */
export function DateField({ label, value, onChange, optional }: { label: string; value: PartialDate | null; onChange: (v: PartialDate | null) => void; optional?: boolean }) {
  const yearOnly = value && !isFullDate(value);
  return (
    <Field label={label} hint={yearOnly ? `Only the year is known (${value}). Pick a day to set it.` : undefined}>
      <div className="date-row">
        <input type="date" value={isFullDate(value) ? value : ''} max={today()} onChange={(e) => onChange(e.target.value || (optional ? null : value))} />
        {value !== today() && <button type="button" className="btn small" onClick={() => onChange(today())}>Today</button>}
        {optional && value && <button type="button" className="btn small" onClick={() => onChange(null)}>Clear</button>}
      </div>
    </Field>
  );
}

/** Textarea that grows with its content. */
export function Grow({ value, onChange, placeholder, autoFocus, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} className="note-input" rows={rows} value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />;
}
