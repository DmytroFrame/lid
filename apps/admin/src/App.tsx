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

const MIN_WIDTH = 900;

export function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [page, setPage] = useState<PageId>(() => (location.hash.slice(1) as PageId) || 'dashboard');
  const [wide, setWide] = useState(window.innerWidth >= MIN_WIDTH);

  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= MIN_WIDTH);
    window.addEventListener('resize', onResize);
    const onUnauthorized = () => setAuthed(false);
    window.addEventListener('admin-unauthorized', onUnauthorized);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('admin-unauthorized', onUnauthorized);
    };
  }, []);
  useEffect(() => {
    location.hash = page;
  }, [page]);

  if (!wide) {
    return (
      <div className="narrow">
        <h1>🖥️</h1>
        <p>Адмін-панель працює лише на комп'ютері. Відкрийте її у вікні шириною від {MIN_WIDTH}px.</p>
      </div>
    );
  }
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const Current = PAGES.find((p) => p.id === page)?.Component ?? Dashboard;
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">🇩🇪 LiD Admin</div>
        <nav>
          {PAGES.map((p) => (
            <button key={p.id} className={page === p.id ? 'active' : ''} onClick={() => setPage(p.id)}>
              <span>{p.icon}</span> {p.label}
            </button>
          ))}
        </nav>
        <p className="version muted small">
          v{__APP_VERSION__} ({__APP_COMMIT__})
          <br />
          {new Date(__BUILD_TIME__).toLocaleString('uk', { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
        <button
          className="logout"
          onClick={() => {
            setToken(null);
            setAuthed(false);
          }}
        >
          Вийти
        </button>
      </aside>
      <main className="content">
        <Current />
      </main>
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
      <h1>🇩🇪 LiD Admin</h1>
      <input type="password" placeholder="Пароль адміністратора" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || !password}>
        Увійти
      </button>
    </form>
  );
}
