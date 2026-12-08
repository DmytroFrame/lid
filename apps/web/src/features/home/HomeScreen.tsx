import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { DAILY_GOAL, STATES } from '@lid/shared/constants';
import { Avatar } from '@/components/profile/Avatar';
import { isMastered } from '@lid/core/learn';
import { poolFor, useQuestions } from '@lid/core/questions';
import { activeCards, activeProfile, activeProgress, useStore } from '@lid/core/store';
import { accuracy, displayStats, refreshStats } from '@lid/core/sync';
import { useT } from '@/i18n';
import { PushPrompt } from '@/features/notifications/NotificationSettings';

type InstallEvent = Event & { prompt: () => Promise<void> };
let deferredInstall: InstallEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e as InstallEvent;
});

export function Home() {
  const t = useT();
  const profile = useStore(activeProfile)!;
  const progress = useStore(activeProgress);
  const cards = useStore(activeCards);
  const state = useStore((s) => s.settings.state);
  const stats = useStore(displayStats);
  const all = useQuestions();
  const pool = all ? poolFor(all, state) : [];
  const mastered = pool.filter((q) => isMastered(progress[q.id])).length;
  const mistakes = pool.filter((q) => progress[q.id]?.w && !isMastered(progress[q.id])).length;
  const goalPct = Math.min(1, stats.todayCount / DAILY_GOAL);
  const now = Date.now();
  const dueCards = pool.filter((q) => cards[q.id] && cards[q.id].due <= now).length;

  useEffect(() => {
    refreshStats();
  }, []);

  return (
    <div className="screen home">
      <header className="topbar">
        <Link href="/profile" className="topbar-avatar">
          <Avatar emoji={profile.emoji} color={profile.color} size={36} />
        </Link>
        <span className="state-chip">
          {state && <img src={`/states/${STATES[state]}.svg`} alt="" width={18} height={18} />}
          {state ? STATES[state] : ''}
        </span>
        <span className={`streak ${stats.streak > 0 ? 'on' : ''}`} title={t.dayStreak}>
          🔥 {stats.streak}
        </span>
      </header>

      <section className="card goal-card">
        <Ring pct={goalPct} />
        <div>
          <div className="goal-title">{t.dailyGoal}</div>
          <div className="goal-count">
            {Math.min(stats.todayCount, DAILY_GOAL)} / {DAILY_GOAL}
          </div>
          <div className="muted small">
            🔥 {stats.streak} {t.dayStreak}
          </div>
        </div>
      </section>

      {/* Offered once the learner has started, not on the first screen they ever see. */}
      <PushPrompt show={stats.streak > 0 || Object.keys(progress).length >= 10} />

      {stats.role === 'teacher' && (
        <Link href="/teach" className="big-action teach">
          <span className="big-icon">🎤</span>
          <span>
            <b>{t.teach}</b>
            <small>{t.teachHint}</small>
          </span>
        </Link>
      )}
      <Link href="/learn/lesson" className="big-action primary">
        <span className="big-icon">🎯</span>
        <span>
          <b>{t.learn}</b>
          <small>{t.learnHint}</small>
        </span>
      </Link>
      <Link href="/learn/cards" className="big-action purple">
        <span className="big-icon">🃏</span>
        <span>
          <b>
            {t.flashcards}
            {dueCards > 0 && ` · ${dueCards}`}
          </b>
          <small>{t.flashcardsHint}</small>
        </span>
      </Link>
      <Link href="/learn/exam" className="big-action blue">
        <span className="big-icon">📝</span>
        <span>
          <b>{t.exam}</b>
          <small>{t.examHint}</small>
        </span>
      </Link>
      {mistakes > 0 && (
        <Link href="/learn/mistakes" className="big-action red">
          <span className="big-icon">🔁</span>
          <span>
            <b>
              {t.mistakes} · {mistakes}
            </b>
            <small>{t.mistakesHint}</small>
          </span>
        </Link>
      )}

      <section className="card stats-row">
        <Stat value={`${mastered}/${pool.length || 310}`} label={t.mastered} />
        <Stat value={stats.total} label={t.answered} />
        <Stat value={accuracy(stats.total, stats.wrong)} label={t.accuracy} />
      </section>

      {stats.pending > 0 && !navigator.onLine && <p className="muted small center">{t.offline}</p>}
      <InstallHint />
    </div>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" className="ring">
      <circle cx="38" cy="38" r={r} className="ring-bg" />
      <circle cx="38" cy="38" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      <text x="38" y="44" textAnchor="middle" fontSize="20">
        {pct >= 1 ? '✅' : '⚡️'}
      </text>
    </svg>
  );
}

function InstallHint() {
  const t = useT();
  const [canPrompt, setCanPrompt] = useState(!!deferredInstall);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  useEffect(() => {
    const on = () => setCanPrompt(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (standalone) return null;
  if (canPrompt && deferredInstall) {
    return (
      <button className="btn btn-ghost btn-block" onClick={() => deferredInstall?.prompt()}>
        📲 {t.install}
      </button>
    );
  }
  if (ios) return <p className="muted small center">📲 {t.installIos}</p>;
  return null;
}
