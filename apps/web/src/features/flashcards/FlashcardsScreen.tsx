import { haptic } from '@/lib/haptics';
import { scrollDown, useMoreBelow } from '@/lib/useMoreBelow';
import { useCallback, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { Explanation, MemoryHint, QuestionBadge, QuestionImage, TrLine } from '@/components/question/QuestionParts';
import { TranslatableText } from '@/components/question/WordTranslate';
import { poolFor, inQuestionTopic, useQuestions, type Question } from '@lid/core/questions';
import { activeCards, getState, useStore, type CardState, type Numbering } from '@lid/core/store';
import { reviewCard } from '@lid/core/sync';
import { Loader } from '@/components/ui/Loader';
import { useT } from '@/i18n';

const DECK_SIZE = 20;

/** Due cards first (most overdue first), then new ones in catalogue order. */
function buildDeck(pool: Question[], cards: Record<string, CardState>, topic: string | null, numbering: Numbering): Question[] {
  const now = Date.now();
  const list = topic ? pool.filter((q) => inQuestionTopic(q, topic, numbering)) : pool;
  const due = list.filter((q) => cards[q.id] && cards[q.id].due <= now).sort((a, b) => cards[a.id].due - cards[b.id].due);
  const fresh = list.filter((q) => !cards[q.id]);
  return [...due, ...fresh].slice(0, DECK_SIZE);
}

export function Flashcards({ topic }: { topic: string | null }) {
  const all = useQuestions();
  const state = useStore((s) => s.settings.state);
  const numbering = useStore((s) => s.settings.numbering);
  const [round, setRound] = useState(0);
  const deck = useMemo(
    () => (all ? buildDeck(poolFor(all, state), activeCards(getState()), topic, numbering) : null),
    [all, state, topic, numbering, round],
  );
  if (!deck) return <Loader />;
  return <Deck key={round} initial={deck} onRestart={() => setRound((r) => r + 1)} />;
}

function Deck({ initial, onRestart }: { initial: Question[]; onRestart: () => void }) {
  const t = useT();
  const [, navigate] = useLocation();
  const [queue, setQueue] = useState(initial);
  const [flipped, setFlipped] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const translateAll = useCallback(() => setShowTr(true), []);
  const [stats, setStats] = useState({ knew: 0, missed: 0 });
  const q = queue[0];
  const [endRef, moreBelow] = useMoreBelow([q?.id, flipped, showTr]);

  if (!q) {
    return (
      <div className="screen summary">
        <div className="summary-hero">
          <div className="big-emoji">🃏</div>
          <h2>{t.cardsDone}</h2>
          <p className="summary-score">
            ✅ {stats.knew} · ❌ {stats.missed}
          </p>
        </div>
        <footer className="practice-foot">
          <button className="btn btn-primary btn-block" onClick={onRestart}>
            {t.flashcards} +{DECK_SIZE}
          </button>
          <button className="btn btn-ghost btn-block" onClick={() => navigate('/')}>
            {t.backHome}
          </button>
        </footer>
      </div>
    );
  }

  const answer = (knew: boolean) => {
    haptic(knew ? 'success' : 'tap');
    reviewCard(q.id, knew);
    setStats((s) => (knew ? { ...s, knew: s.knew + 1 } : { ...s, missed: s.missed + 1 }));
    // A missed card comes back at the end of this session.
    setQueue(([head, ...rest]) => (knew ? rest : [...rest, head]));
    setFlipped(false);
    setShowTr(false);
  };

  return (
    <div className="screen practice">
      <header className="practice-top">
        <button className="btn-close" onClick={() => navigate('/')} aria-label={t.quit}>
          ✕
        </button>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${(stats.knew / initial.length) * 100}%` }} />
        </div>
        <span className="muted small">
          {queue.length} {t.cardsLeft}
        </span>
      </header>

      <div className="practice-body">
        <div className={`flashcard ${flipped ? 'flipped' : ''}`} key={`${q.id}-${flipped}`} onClick={() => !flipped && setFlipped(true)}>
          <div className="q-meta">
            <QuestionBadge q={q} />
          </div>
          <h2 className="q-text">
            <TranslatableText qid={q.id} text={q.q} onTranslateAll={translateAll} />
            {showTr && <TrLine q={q} part="q" />}
          </h2>
          <QuestionImage q={q} />
          {flipped ? (
            <div className="card-answer" lang="de" dir="ltr">
              ✅ <TranslatableText qid={q.id} text={q.a[q.s]} />
              {showTr && <TrLine q={q} part={q.s} />}
            </div>
          ) : (
            <p className="muted center small">{t.flashcardsHint}</p>
          )}
        </div>

        {flipped && (
          <div className="quick-tools">
            <button className={`chip ${showTr ? 'on' : ''}`} onClick={() => setShowTr((v) => !v)}>
              🌐 {showTr ? t.hideTranslation : t.showTranslation}
            </button>
            <MemoryHint key={q.id} q={q} />
          </div>
        )}
        {showTr && flipped && <Explanation q={q} />}
        <div ref={endRef} />
      </div>

      <footer className={`practice-foot ${moreBelow ? 'more' : ''}`}>
        {moreBelow && (
          <button className="more-hint" onClick={scrollDown} aria-label="scroll">
            ↓
          </button>
        )}
        {flipped ? (
          <div className="row">
            <button className="btn btn-danger btn-block" onClick={() => answer(false)}>
              {t.didntKnow}
            </button>
            <button className="btn btn-primary btn-block" onClick={() => answer(true)}>
              {t.knew}
            </button>
          </div>
        ) : (
          <button className="btn btn-primary btn-block" onClick={() => setFlipped(true)}>
            {t.showAnswer}
          </button>
        )}
      </footer>
    </div>
  );
}
