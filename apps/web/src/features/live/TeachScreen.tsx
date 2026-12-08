import { useDeferredValue, useState } from 'react';
import { Link, Redirect } from 'wouter';
import { QuestionBadge, QuestionImage } from '@/components/question/QuestionParts';
import { Loader } from '@/components/ui/Loader';
import { liveSend, useLive } from '@lid/core/live';
import { questionNumber, useQuestions, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { useProgressive } from '@/lib/useProgressive';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { fmt, useT } from '@/i18n';
import { VoteBars } from './VoteBars';

/** The teacher's console for a live test. Students follow on their phones (see LiveOverlay). */
export function Teach() {
  const t = useT();
  const { state, connected, error } = useLive();
  const all = useQuestions();
  const [confirming, setConfirming] = useState(false);

  if (!connected || !state || !all) return <Loader />;
  if (!state.canTeach) return <Redirect to="/" />;

  const q = state.qid ? all.find((x) => x.id === state.qid) : undefined;
  return (
    <div className="screen teach">
      <header className="teach-head">
        <h2>🎤 {t.liveTest}</h2>
        <span className="muted small">
          👥 {state.online} {t.online}
        </span>
        {/* In the header, not below the question list: it must stay reachable at any time. */}
        {state.phase !== 'idle' ? (
          <button className="btn btn-sm btn-danger teach-end" onClick={() => liveSend({ t: 'end' })}>
            {t.endLive}
          </button>
        ) : (
          <Link href="/" className="btn-close teach-end" aria-label={t.backHome}>
            ✕
          </Link>
        )}
      </header>
      {error === 'busy' && <p className="error">{t.liveBusy}</p>}

      {state.phase === 'idle' && (
        <div className="teach-idle">
          <p className="muted">{t.teachHint}</p>
          <button className="btn btn-primary btn-block" onClick={() => setConfirming(true)}>
            ▶ {t.startLive}
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          icon="📣"
          title={t.confirmLiveTitle}
          // The teacher is connected too, so the others are online - 1.
          text={fmt(t.confirmLiveText, { n: Math.max(0, state.online - 1) })}
          confirmLabel={t.confirmStart}
          cancelLabel={t.cancel}
          onConfirm={() => {
            setConfirming(false);
            liveSend({ t: 'start' });
          }}
          onCancel={() => setConfirming(false)}
        />
      )}

      {state.phase === 'waiting' && <QuestionPicker all={all} onPick={(qid) => liveSend({ t: 'ask', qid })} />}

      {q && (state.phase === 'question' || state.phase === 'results') && state.counts && (
        <section className="teach-round">
          <QuestionBadge q={q} />
          <h3 className="q-text-sm teach-q">{q.q}</h3>
          <QuestionImage q={q} />
          <p className="muted small">
            ✋ {state.answered} / {state.online} {t.voted}
          </p>
          <VoteBars
            q={q}
            counts={state.counts}
            correct={state.phase === 'results' ? state.correct : null}
            voters={state.phase === 'results' ? state.voters : null}
          />
          {state.phase === 'question' ? (
            <button className="btn btn-primary btn-block" onClick={() => liveSend({ t: 'close' })}>
              {t.endVoting}
            </button>
          ) : (
            <button className="btn btn-primary btn-block" onClick={() => liveSend({ t: 'next' })}>
              {t.nextQuestion} →
            </button>
          )}
        </section>
      )}

    </div>
  );
}

function QuestionPicker({ all, onPick }: { all: Question[]; onPick: (qid: string) => void }) {
  const t = useT();
  const numbering = useStore((s) => s.settings.numbering);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [limit, sentinel] = useProgressive(40, q);
  const visible = all.filter(
    (x) => !q || (/^\d+$/.test(q) ? questionNumber(x, numbering) === q : x.q.toLowerCase().includes(q) || x.id.toLowerCase() === q),
  );
  return (
    <section>
      <p className="muted">⏳ {t.waitingTeacher}</p>
      <div className="catalog-head">
        <input className="input search" type="search" placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>
      <h3>{t.chooseQuestion}</h3>
      <ul className="pick-list">
        {visible.slice(0, limit).map((x) => (
          <li key={x.id}>
            <button className="pick-row" onClick={() => onPick(x.id)}>
              <QuestionBadge q={x} />
              <span>{x.q}</span>
            </button>
          </li>
        ))}
      </ul>
      <div ref={sentinel} />
    </section>
  );
}
