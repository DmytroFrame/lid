import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Avatar } from '@/components/profile/Avatar';
import { QuestionImage, TrLine } from '@/components/question/QuestionParts';
import { TranslatableText } from '@/components/question/WordTranslate';
import { haptic } from '@/lib/haptics';
import { liveSend, useLive } from '@lid/core/live';
import { answerOrder, useQuestions } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { useT } from '@/i18n';
import { VoteBars } from './VoteBars';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Takes over the screen for everyone online while a teacher runs a live test: waiting screen, then the
 * question with tappable answers, then the result. Can be minimised to a pill; a new question reopens it.
 */
export function LiveOverlay() {
  const t = useT();
  const [location, navigate] = useLocation();
  const { state } = useLive();
  const all = useQuestions();
  const numbering = useStore((s) => s.settings.numbering);
  const [minimized, setMinimized] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const lastKey = useRef('');

  const key = `${state?.phase}|${state?.qid}`;
  useEffect(() => {
    if (!state || key === lastKey.current) return;
    lastKey.current = key;
    // A new question always comes back to the front, with a nudge.
    if (state.phase === 'question') {
      setMinimized(false);
      setShowTr(false);
      haptic('tap');
    }
    if (state.phase === 'results' && state.myVote !== null) haptic(state.myVote === state.correct ? 'success' : 'error');
  }, [key, state]);

  if (!state || state.phase === 'idle' || location === '/teach') return null;

  if (state.canTeach || minimized) {
    return (
      <button className="live-pill" onClick={() => (state.canTeach ? navigate('/teach') : setMinimized(false))}>
        <span className="live-dot" /> {state.canTeach ? t.backToLive : t.liveTest}
      </button>
    );
  }

  const q = state.qid && all ? all.find((x) => x.id === state.qid) : undefined;
  return (
    <div className="live-overlay" role="dialog" aria-modal>
      <div className="screen live-screen">
        <header className="live-head">
          <span className="live-badge">
            <span className="live-dot" /> {t.liveTest}
          </span>
          {state.teacher && (
            <span className="live-teacher">
              <Avatar emoji={state.teacher.emoji} color={state.teacher.color} size={26} /> {state.teacher.name}
            </span>
          )}
          <button className="btn-close" onClick={() => setMinimized(true)} aria-label={t.minimize}>
            ⌄
          </button>
        </header>
        <p className="muted small live-online">
          👥 {state.online} {t.online}
        </p>

        {state.phase === 'waiting' && (
          <div className="live-waiting">
            <div className="big-emoji">⏳</div>
            <p>{t.waitingTeacher}</p>
          </div>
        )}

        {q && state.phase === 'question' && (
          <>
            <button className={`chip ${showTr ? 'on' : ''}`} onClick={() => setShowTr((v) => !v)}>
              🌐 {showTr ? t.hideTranslation : t.showTranslation}
            </button>
            <h2 className="q-text">
              <TranslatableText qid={q.id} text={q.q} />
              {showTr && <TrLine q={q} part="q" />}
            </h2>
            <QuestionImage q={q} />
            <div className="answers">
              {answerOrder(q, numbering).map((i, pos) => (
                <button
                  key={i}
                  className={`answer ${state.myVote === i ? 'selected' : ''}`}
                  onClick={() => {
                    haptic('tap');
                    liveSend({ t: 'vote', choice: i });
                  }}
                >
                  <span className="answer-letter">{LETTERS[pos]}</span>
                  <span className="answer-text">
                    <TranslatableText qid={q.id} text={q.a[i]} />
                    {showTr && <TrLine q={q} part={i} />}
                  </span>
                </button>
              ))}
            </div>
            {state.myVote !== null && <p className="hint">✓ {t.voteAccepted}</p>}
          </>
        )}

        {q && state.phase === 'results' && state.counts && (
          <>
            <div className={`live-verdict ${state.myVote === null ? '' : state.myVote === state.correct ? 'ok' : 'bad'}`}>
              {state.myVote === null ? t.noVote : state.myVote === state.correct ? `✅ ${t.liveCorrect}` : `❌ ${t.liveWrong}`}
            </div>
            <h2 className="q-text">
              <TranslatableText qid={q.id} text={q.q} />
            </h2>
            <VoteBars q={q} counts={state.counts} correct={state.correct} myVote={state.myVote} />
          </>
        )}
      </div>
    </div>
  );
}
