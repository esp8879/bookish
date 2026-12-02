import { useEffect, useState } from 'react';
import { applyUpdate, updateReady } from './sw';
import { StoreProvider } from './data/store';
import { createLibrary, DEMO_PATH, openLibrary, resolveLid } from './library';
import { TAB_NAMES, UIProvider, useUI, type Tab } from './ui';
import { Home } from './screens/Home';
import { Stats } from './screens/Stats';
import { Queue } from './screens/Queue';
import { Settings } from './screens/Settings';
import { BookPage } from './components/BookPage';
import { AddBook } from './components/AddBook';
import { FinishFlow } from './components/FinishFlow';
import { HomeIcon, QueueIcon, SettingsIcon, StatsIcon, Wordmark } from './components/common';

/**
 * Paper band under the island on the drawer screens and the book page, so nothing shows around or below it.
 * Its fade turns on only while content is scrolled under it. The book page scrolls inside its own overlay, the other screens the window.
 */
function BottomBand({ tab, overPage }: { tab: string; overPage: boolean }) {
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    const box = overPage ? document.querySelector<HTMLElement>('.page') : null;
    const check = () => setCovering(box
      ? box.scrollTop + box.clientHeight < box.scrollHeight - 2
      : window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 2);
    check();
    const ro = new ResizeObserver(check);
    if (box) Array.from(box.children).forEach((c) => ro.observe(c)); else ro.observe(document.body);
    const target: HTMLElement | Window = box ?? window;
    target.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => { ro.disconnect(); target.removeEventListener('scroll', check); window.removeEventListener('resize', check); };
  }, [tab, overPage]);
  return <div className={`bottom-band${overPage ? ' over-page' : ''}${covering ? ' covering' : ''}`} aria-hidden><div /></div>;
}

/** Icons rather than words, so all four tabs are the same size; each still says its name to VoiceOver and on hover. */
const ISLAND: { tab: Tab; Icon: typeof HomeIcon }[] = [
  { tab: 'now', Icon: HomeIcon }, { tab: 'queue', Icon: QueueIcon }, { tab: 'stats', Icon: StatsIcon }, { tab: 'settings', Icon: SettingsIcon },
];

/**
 * The island: every screen one tap from every other, floating at the bottom where the thumb already is.
 * Tapping the screen you're on goes back to its top, or closes the book page open over it.
 */
function Island() {
  const { tab, setTab, bookId, openBook } = useUI();
  const go = (t: Tab) => {
    if (t !== tab) return setTab(t);
    if (bookId) return openBook(null);
    const home = document.querySelector<HTMLElement>('.screen.home');
    (home ?? window).scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <nav className="island" aria-label="Screens">
      {ISLAND.map(({ tab: t, Icon }) => (
        <button key={t} className={t === tab ? 'on' : ''} aria-current={t === tab ? 'page' : undefined} aria-label={TAB_NAMES[t]} title={TAB_NAMES[t]} onClick={() => go(t)}><Icon /></button>
      ))}
    </nav>
  );
}

function UpdatePrompt() {
  const [ready, setReady] = useState(updateReady);
  const [updating, setUpdating] = useState(false);
  useEffect(() => { const on = () => setReady(true); window.addEventListener('books:update', on); return () => window.removeEventListener('books:update', on); }, []);
  if (!ready) return null;
  return (
    <div className="update-scrim" role="dialog" aria-label="Update available">
      <div className="update-card">
        <h2>A new version is ready</h2>
        <p className="muted">Update to get the latest version of book·ish.</p>
        <button className="btn primary block" disabled={updating} onClick={() => { setUpdating(true); void applyUpdate(); }}>{updating ? 'Updating…' : 'Update now'}</button>
      </div>
    </div>
  );
}

function Shell() {
  const { tab, bookId, adding, finishing } = useUI();
  return (
    <div className="app">
      {tab === 'now' && <Home />}
      {tab === 'queue' && <Queue />}
      {tab === 'stats' && <Stats />}
      {tab === 'settings' && <Settings />}
      {/* Drawer screens and the book page end in a paper band under the island, that content scrolls behind. */}
      {(tab !== 'now' || bookId) && <BottomBand tab={tab} overPage={!!bookId} />}
      {bookId && <BookPage key={bookId} id={bookId} />}
      <Island />
      {adding && <AddBook />}
      {finishing && <FinishFlow {...finishing} />}
      <UpdatePrompt />
    </div>
  );
}

function Welcome({ onCreate }: { onCreate: () => void }) {
  const [opening, setOpening] = useState(false);
  const [link, setLink] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <main className="welcome">
      <span className="welcome-kicker">Personal reading log</span>
      <h1><Wordmark size="big" /></h1>
      <div className="welcome-rule" aria-hidden />
      <p className="lede">A reading log that belongs to you. What you read, what you thought, what's next.</p>
      <p className="muted small">No account. Your library lives at a private link; keep it safe and it opens on any device.</p>
      <div className="stack">
        <button className="btn primary block" onClick={onCreate}>Start a library</button>
        <a className="btn block" href={DEMO_PATH}>Look around a demo first</a>
        {!opening ? (
          <button className="btn link" onClick={() => setOpening(true)}>I have my library link</button>
        ) : (
          <div className="stack">
            <input type="text" inputMode="url" placeholder="https://…/l/…" value={link} onChange={(e) => { setLink(e.target.value); setBad(false); }} autoFocus />
            {bad && <p className="red small">That doesn't look like a library link.</p>}
            <button className="btn block" disabled={!link.trim()} onClick={() => { if (!openLibrary(link)) setBad(true); }}>Open library</button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function App() {
  const [lid, setLid] = useState<string | null>(resolveLid);
  if (!lid) return <><Welcome onCreate={() => setLid(createLibrary())} /><UpdatePrompt /></>;
  return <StoreProvider lid={lid}><UIProvider><Shell /></UIProvider></StoreProvider>;
}
