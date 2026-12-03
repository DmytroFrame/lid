import { Link, useLocation } from 'wouter';
import { useT } from '@/i18n';

/** Line icons in the style of SF Symbols; the active tab gets a light fill. */
const ICONS = {
  home: <path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.8H9.2v5.8H5A1.5 1.5 0 0 1 3.5 19z" />,
  catalog: (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="3" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </>
  ),
  vocab: (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 8h6" />
    </>
  ),
  leaderboard: (
    <>
      <path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z" />
      <path d="M7.5 6H4.5v1a3 3 0 0 0 3 3M16.5 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20.5h7l-1-3.5h-5z" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0z" />
    </>
  ),
};

const TABS = [
  { href: '/', key: 'home' },
  { href: '/catalog', key: 'catalog' },
  { href: '/vocab', key: 'vocab' },
  { href: '/leaderboard', key: 'leaderboard' },
  { href: '/profile', key: 'profile' },
] as const;

export function TabBar() {
  const t = useT();
  const [loc] = useLocation();
  return (
    <nav className="tabbar">
      {TABS.map((tab) => {
        const active = loc === tab.href;
        return (
          <Link key={tab.href} href={tab.href} className={`tab ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" className="tab-icon" aria-hidden>
              {ICONS[tab.key]}
            </svg>
            <span className="tab-label">{t[tab.key]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
