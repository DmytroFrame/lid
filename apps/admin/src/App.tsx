import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { Ai } from './pages/Ai';
import { Dashboard } from './pages/Dashboard';
import { Live } from './pages/Live';
import { Questions } from './pages/Questions';
import { Users } from './pages/Users';

const PAGES = [
  { id: 'dashboard', label: 'Огляд', icon: '📊', Component: Dashboard },
  { id: 'users', label: 'Учасники', icon: '👥', Component: Users },
  { id: 'questions', label: 'Питання', icon: '❓', Component: Questions },
  { id: 'live', label: 'Живий тест', icon: '🎤', Component: Live },
  { id: 'ai', label: 'AI та кеш', icon: '🤖', Component: Ai },
] as const;
type PageId = (typeof PAGES)[number]['id'];

export function App() {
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
    if (!confirm('Вийти з адмін-панелі на цьому пристрої?')) return;
    setToken(null);
    setAuthed(false);
  };
  const version = (
    <>
      v{__APP_VERSION__} ({__APP_COMMIT__}) ·{' '}
      {new Date(__BUILD_TIME__).toLocaleString('uk', { dateStyle: 'medium', timeStyle: 'short' })}
    </>
  );
  return (
    <div className="layout">
      {/* Phones: a top bar with brand and sign-out; the sidebar turns into a bottom tab bar. */}
      <header className="topbar">
        <Brand />
        <button className="small" onClick={logout}>
          Вийти
        </button>
      </header>
      <aside className="sidebar">
        <Brand />
        <nav>
          {PAGES.map((p) => (
            <button key={p.id} className={page === p.id ? 'active' : ''} onClick={() => setPage(p.id)}>
              <span className="nav-icon">{p.icon}</span> <span className="nav-label">{p.label}</span>
            </button>
          ))}
        </nav>
        <p className="version muted small">{version}</p>
        <button className="logout" onClick={logout}>
          Вийти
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

function Login({ onDone }: { onDone: () => void }) {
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
            (err as Error).message === 'too many attempts' ? 'Забагато спроб. Спробуйте за 15 хвилин.' : 'Неправильний пароль',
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
        placeholder="Пароль адміністратора"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
      />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || !password}>
        Увійти
      </button>
    </form>
  );
}
