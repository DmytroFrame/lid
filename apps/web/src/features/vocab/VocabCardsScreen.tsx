import { useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { RTL_LANGS } from '@lid/shared/constants';
import { GermanWord } from '@/components/vocab/GermanWord';
import { activeVocab, getState, useStore } from '@lid/core/store';
import { reviewWord, type VocabWord } from '@lid/core/vocab';
import { useT } from '@/i18n';

const DECK_SIZE = 20;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Quick flashcards for dictionary words: German (coloured by gender) → translation. */
export function VocabCards() {
  const [round, setRound] = useState(0);
  const [all, setAll] = useState(false);
  const deck = useMemo(() => {
    const now = Date.now();
    const words = Object.values(activeVocab(getState())).filter((w) => !w.deleted);
    // Normally only due words, most overdue first; "practise all" takes a random selection instead.
    return all ? shuffle(words).slice(0, DECK_SIZE) : words.filter((w) => w.due <= now).sort((a, b) => a.due - b.due).slice(0, DECK_SIZE);
  }, [round, all]);
  return (
    <Deck
      key={`${round}-${all}`}
      initial={deck}
      onRestart={(everything) => {
        setAll(everything);
        setRound((r) => r + 1);
      }}
    />
  );
}

function Deck({ initial, onRestart }: { initial: VocabWord[]; onRestart: (all: boolean) => void }) {
  const t = useT();
  const [, navigate] = useLocation();
  const vocab = useStore(activeVocab);
  const [queue, setQueue] = useState(initial.map((w) => w.id));
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState({ knew: 0, missed: 0 });
  const w = queue.length ? vocab[queue[0]] : undefined;

  if (!w) {
    return (
      <div className="screen summary">
        <div className="summary-hero">
          <div className="big-emoji">📖</div>
          <h2>{initial.length ? t.cardsDone : t.vocabDone}</h2>
          {initial.length > 0 && (
            <p className="summary-score">
              ✅ {stats.knew} · ❌ {stats.missed}
            </p>
          )}
        </div>
        <footer className="practice-foot">
          <button className="btn btn-primary btn-block" onClick={() => onRestart(true)}>
            {t.practiceAll}
          </button>
          <button className="btn btn-ghost btn-block" onClick={() => navigate('/vocab')}>
            {t.vocab}
          </button>
        </footer>
      </div>
    );
  }

  const answer = (knew: boolean) => {
    reviewWord(w.id, knew);
    setStats((s) => (knew ? { ...s, knew: s.knew + 1 } : { ...s, missed: s.missed + 1 }));
    // A missed word comes back at the end of this session.
    setQueue(([head, ...rest]) => (knew ? rest : [...rest, head]));
    setFlipped(false);
  };

  return (
    <div className="screen practice">
      <header className="practice-top">
        <button className="btn-close" onClick={() => navigate('/vocab')} aria-label={t.quit}>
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
        <div className={`flashcard word-card ${flipped ? 'flipped' : ''}`} key={`${w.id}-${flipped}`} onClick={() => !flipped && setFlipped(true)}>
          <GermanWord word={w.word} gender={w.gender} className={`word-card-de ${longestWord(w.word) > 14 ? 'long' : ''}`} />
          {flipped ? (
            <div className="word-card-tr" dir={RTL_LANGS.includes(w.lang) ? 'rtl' : 'ltr'} lang={w.lang}>
              {w.translation}
            </div>
          ) : (
            <p className="muted center small">{t.flashcardsHint}</p>
          )}
        </div>
      </div>

      <footer className="practice-foot">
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

/** Length of the longest single word, to shrink long compounds so they fit without too many breaks. */
const longestWord = (s: string) => Math.max(...s.split(/\s+/).map((x) => x.length));
