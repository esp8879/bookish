import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type Tab = 'now' | 'queue' | 'stats' | 'settings';
/** Names used for back buttons, so "‹ Queue" says where it goes. */
export const TAB_NAMES: Record<Tab, string> = { now: 'Home', queue: 'Queue', stats: 'Stats', settings: 'Settings' };
export interface Finishing { bookId: string; readId: string; status?: 'finished' | 'dnf' }

interface UI {
  tab: Tab;
  setTab: (t: Tab) => void;
  /** Book page overlay. */
  bookId: string | null;
  /** Opens the book page; `edit` starts it with the title and author editor open. */
  openBook: (id: string | null, opts?: { edit?: boolean }) => void;
  editOnOpen: boolean;
  /** Add sheet (only reachable from the Queue tab). */
  adding: boolean;
  setAdding: (v: boolean) => void;
  /** Finish flow for one read. */
  finishing: Finishing | null;
  setFinishing: (f: Finishing | null) => void;
  toast: (msg: string, undo?: () => void) => void;
  /** A book was just finished: the main screen's count rolls over to the new number the next time it's in view. */
  ledgerTick: boolean;
  setLedgerTick: (v: boolean) => void;
}

const Ctx = createContext<UI | null>(null);
export const useUI = () => {
  const u = useContext(Ctx);
  if (!u) throw new Error('UIProvider missing');
  return u;
};

interface ToastState { msg: string; undo?: () => void; key: number }

export function UIProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('now');
  const [bookId, setBookId] = useState<string | null>(null);
  const [editOnOpen, setEditOnOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState<Finishing | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const [ledgerTick, setLedgerTick] = useState(false);
  const timer = useRef<number | null>(null);

  const toast = useCallback((msg: string, undo?: () => void) => {
    if (timer.current) window.clearTimeout(timer.current);
    setToastState({ msg, undo, key: Date.now() });
    timer.current = window.setTimeout(() => setToastState(null), undo ? 5000 : 3500);
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  // Each screen keeps its place: leaving one remembers how far it was scrolled, coming back restores it.
  const tabRef = useRef<Tab>('now');
  const scrolls = useRef<Partial<Record<Tab, number>>>({});
  const setTab = useCallback((t: Tab) => {
    setBookId(null);
    if (t === tabRef.current) return;
    scrolls.current[tabRef.current] = window.scrollY;
    tabRef.current = t;
    setTabState(t);
  }, []);
  useLayoutEffect(() => { window.scrollTo(0, scrolls.current[tab] ?? 0); }, [tab]);
  const openBook = useCallback((id: string | null, opts?: { edit?: boolean }) => { setEditOnOpen(!!opts?.edit); setBookId(id); }, []);

  return (
    <Ctx.Provider value={{ tab, setTab, bookId, openBook, editOnOpen, adding, setAdding, finishing, setFinishing, toast, ledgerTick, setLedgerTick }}>
      {children}
      {toastState && (
        <div className="toast" key={toastState.key} role="status">
          <span className="grow">{toastState.msg}</span>
          {toastState.undo && <button onClick={() => { toastState.undo?.(); setToastState(null); }}>Undo</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}
