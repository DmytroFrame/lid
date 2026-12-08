import { useEffect, useState, type ReactNode } from 'react';
import { api, getToken, setToken } from './api';
import { Ai } from './pages/Ai';
import { Dashboard } from './pages/Dashboard';
import { ADMIN_LANGS, setLang, useLang, useT, type AdminLang } from './i18n';
import { Live } from './pages/Live';
import { Push } from './pages/Push';
import { Questions } from './pages/Questions';
import { Users } from './pages/Users';

/** 24px line icons in the style of the learner app's tab bar; `.nf` parts are never filled when active. */
const ICONS: Record<string, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="8" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="2" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="2" />
      <rect x="3.5" y="14.5" width="7" height="6" rx="2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0z" />
      <path className="nf" d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6" />
    </>
  ),
  questions: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path className="nf" d="M9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8v.5M12 17h.01" />
    </>
  ),
  live: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path className="nf" d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </>
  ),
  push: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
      <path className="nf" d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  ai: (
    <>
      <path d="M12 3.5l1.9 5.1a2.5 2.5 0 0 0 1.5 1.5l5.1 1.9-5.1 1.9a2.5 2.5 0 0 0-1.5 1.5L12 20.5l-1.9-5.1a2.5 2.5 0 0 0-1.5-1.5L3.5 12l5.1-1.9a2.5 2.5 0 0 0 1.5-1.5z" />
      <path className="nf" d="M19 2.5v3.5M17.25 4.25h3.5" />
    </>
  ),
};

const PAGES = [
  { id: 'dashboard', label: 'navDashboard', Component: Dashboard },
  { id: 'users', label: 'navUsers', Component: Users },
  { id: 'questions', label: 'navQuestions', Component: Questions },
  { id: 'live', label: 'navLive', Component: Live },
  { id: 'push', label: 'navPush', Component: Push },
  { id: 'ai', label: 'navAi', Component: Ai },
] as const;
type PageId = (typeof PAGES)[number]['id'];

export function App() {
  const t = useT();
  const lang = useLang();
  const [authed, setAuthed] = useState(!!getToken());
  const [page, setPage] = useState<PageId>(() => (location.hash.slice(1) as PageId) || 'dashboard');

  useEffect(() => {
    const onUnauthorized = () => setAuthed(false);
    window.addEventListener('admin-unauthorized', onUnauthorized);
    return () => window.removeEventListener('admin-unauthorized', onUnauthorized);
  }, []);
  useEffect(() => {
    location.hash = page;
  }, [page]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const Current = PAGES.find((p) => p.id === page)?.Component ?? Dashboard;
  const logout = () => {
    if (!confirm(t.signOutConfirm)) return;
    setToken(null);
    setAuthed(false);
  };
  const version = (
    <>
      v{__APP_VERSION__} ({__APP_COMMIT__}) ·{' '}
      {new Date(__BUILD_TIME__).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}
    </>
  );
  return (
    <div className="layout">
      {/* Phones: a top bar with brand and sign-out; the sidebar turns into a floating pill tab bar. */}
      <header className="topbar">
        <Brand />
        <span className="row">
          <LangSelect />
          <button className="small" onClick={logout}>
            {t.signOut}
          </button>
        </span>
      </header>
      <aside className="sidebar">
        <Brand />
        <nav>
          {PAGES.map((p) => (
            <button
              key={p.id}
              className={page === p.id ? 'active' : ''}
              aria-current={page === p.id ? 'page' : undefined}
              onClick={() => setPage(p.id)}
            >
              <svg viewBox="0 0 24 24" className="nav-icon" aria-hidden>
                {ICONS[p.id]}
              </svg>
              <span className="nav-label">{t[p.label]}</span>
            </button>
          ))}
        </nav>
        <LangSelect />
        <p className="version muted small">{version}</p>
        <button className="logout" onClick={logout}>
          {t.signOut}
        </button>
      </aside>
      <main className="content">
        <Current />
        <p className="version-mobile muted small">{version}</p>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <img src="/icon.svg" alt="" width={28} height={28} /> LiD Admin
    </div>
  );
}

function LangSelect() {
  const t = useT();
  return (
    <select className="lang-select" aria-label={t.language} value={useLang()} onChange={(e) => setLang(e.target.value as AdminLang)}>
      {Object.entries(ADMIN_LANGS).map(([code, label]) => (
        <option key={code} value={code}>
          {label}
        </option>
      ))}
    </select>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="login"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const { token } = await api<{ token: string }>('/login', { method: 'POST', body: JSON.stringify({ password }) });
          setToken(token);
          onDone();
        } catch (err) {
          setError(
            (err as Error).message === 'too many attempts' ? t.tooManyAttempts : t.wrongPassword,
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <img src="/icon.svg" alt="" width={72} height={72} className="login-icon" />
      <h1>LiD Admin</h1>
      {/* Lets password managers (iOS Keychain etc.) store the admin password. */}
      <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
      <input
        type="password"
        autoComplete="current-password"
        placeholder={t.password}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
      />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || !password}>
        {t.signIn}
      </button>
      <LangSelect />
    </form>
  );
}
