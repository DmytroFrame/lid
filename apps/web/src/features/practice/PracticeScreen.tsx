import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { DAILY_GOAL } from '@lid/shared/constants';
import { Explanation, MemoryHint, QuestionBadge, QuestionImage, TrLine } from '@/components/question/QuestionParts';
import { TranslatableText } from '@/components/question/WordTranslate';
import { pickExam, pickLesson, pickMistakes } from '@lid/core/learn';
import { answerOrder, poolFor, inQuestionTopic, useQuestions, type Question } from '@lid/core/questions';
import { activeProgress, getState, updateSettings, useStore } from '@lid/core/store';
import { displayStats, flush, recordAnswer, recordExam } from '@lid/core/sync';
import { Burst } from '@/components/feedback/Burst';
import { haptic } from '@/lib/haptics';
import { scrollDown, useMoreBelow } from '@/lib/useMoreBelow';
import { Loader } from '@/components/ui/Loader';
import { useT } from '@/i18n';

export type Mode = 'lesson' | 'exam' | 'mistakes';
const EXAM_SECONDS = 60 * 60;
const EXAM_PASS = 17;
const LETTERS = ['A', 'B', 'C', 'D'];

export function Practice({ mode, topic }: { mode: Mode; topic: string | null }) {
  const all = useQuestions();
  const state = useStore((s) => s.settings.state);
  const numbering = useStore((s) => s.settings.numbering);
  const [round, setRound] = useState(0);
  // Pick once per session; later progress updates must not reshuffle the running lesson.
  const questions = useMemo(() => {
    if (!all) return null;
    const full = poolFor(all, state);
    const pool = topic && mode !== 'exam' ? full.filter((q) => inQuestionTopic(q, topic, numbering)) : full;
    const progress = activeProgress(getState());
    if (mode === 'exam') return pickExam(pool);
    if (mode === 'mistakes') return pickMistakes(pool, progress);
    return pickLesson(pool, progress);
  }, [all, state, numbering, mode, topic, round]);

  if (!questions) return <Loader />;
  return <Session key={round} questions={questions} mode={mode} onRestart={() => setRound((r) => r + 1)} />;
}

type Result = { q: Question; choice: number };

function Session({ questions, mode, onRestart }: { questions: Question[]; mode: Mode; onRestart: () => void }) {
  const t = useT();
  const [, navigate] = useLocation();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const translateAll = useCallback(() => setShowTr(true), []);
  const [results, setResults] = useState<Result[]>([]);
  const [startedAt] = useState(() => Date.now());
  const deadline = startedAt + EXAM_SECONDS * 1000;
  const saved = useRef(false);
  const hintSeen = useStore((s) => s.settings.hintSeen);
  const exam = mode === 'exam';
  const done = index >= questions.length;
  const q = questions[index];
  const numbering = useStore((s) => s.settings.numbering);
  const order = q ? answerOrder(q, numbering) : [];
  const [endRef, moreBelow] = useMoreBelow([index, showTr, checked]);

  useEffect(() => {
    if (!done) return;
    if (exam && !saved.current) {
      saved.current = true;
      recordExam(
        results.map((r) => ({ qid: r.q.id, choice: r.choice, correct: r.choice === r.q.s })),
        Math.round((Date.now() - startedAt) / 1000),
      );
    }
    flush();
  }, [done, exam, results, startedAt]);

  if (questions.length === 0) {
    return (
      <div className="screen center">
        <p className="big-emoji">🎉</p>
        <p>{t.noMistakes}</p>
        <button className="btn btn-primary" onClick={() => navigate('/')}>
          {t.backHome}
        </button>
      </div>
    );
  }

  if (done) return <Summary results={results} mode={mode} onRestart={onRestart} />;

  const commit = () => {
    if (selected === null) return;
    const correct = selected === q.s;
    recordAnswer(q.id, selected, correct);
    setResults((r) => [...r, { q, choice: selected }]);
    if (!hintSeen) updateSettings({ hintSeen: true });
    if (exam) return advance();
    haptic(correct ? 'success' : 'error');
    setChecked(true);
  };

  const advance = () => {
    setIndex((i) => i + 1);
    setSelected(null);
    setChecked(false);
    setShowTr(false);
  };

  const correct = selected === q.s;
  return (
    <div className="screen practice">
      <header className="practice-top">
        <button className="btn-close" onClick={() => navigate('/')} aria-label={t.quit}>
          ✕
        </button>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${(index / questions.length) * 100}%` }} />
        </div>
        {exam ? <Timer deadline={deadline} onEnd={() => setIndex(questions.length)} /> : <span className="muted small">{index + 1}/{questions.length}</span>}
      </header>

      <div className="practice-body">
        <div className="q-meta">
          <QuestionBadge q={q} />
          <button className={`chip ${showTr ? 'on' : ''}`} onClick={() => setShowTr((v) => !v)}>
            🌐 {showTr ? t.hideTranslation : t.showTranslation}
          </button>
        </div>
        <h2 className="q-text">
          <TranslatableText qid={q.id} text={q.q} onTranslateAll={translateAll} />
          {showTr && <TrLine q={q} part="q" />}
        </h2>
        <QuestionImage q={q} />
        {!hintSeen && index === 0 && <p className="hint">💡 {t.longPressHint}</p>}

        <div className="answers">
          {order.map((i, pos) => {
            const a = q.a[i];
            let cls = 'answer';
            if (checked && i === q.s) cls += ` correct${correct ? ' pop' : ''}`;
            else if (checked && i === selected) cls += ' wrong shake';
            else if (i === selected) cls += ' selected';
            return (
              <button key={i} className={cls} disabled={checked} onClick={() => setSelected(i)}>
                <span className="answer-letter">{LETTERS[pos]}</span>
                <span className="answer-text">
                  <TranslatableText qid={q.id} text={a} onTranslateAll={translateAll} />
                  {showTr && <TrLine q={q} part={i} />}
                </span>
                {checked && correct && i === q.s && <Burst />}
              </button>
            );
          })}
        </div>
        <div ref={endRef} />
      </div>

      {checked ? (
        <footer className={`feedback ${correct ? 'ok' : 'bad'}`}>
          <div className="feedback-title">{correct ? `✅ ${t.correct}` : `❌ ${t.wrong}`}</div>
          {!correct && (
            <div className="feedback-answer" lang="de" dir="ltr">
              {LETTERS[order.indexOf(q.s)]}. {q.a[q.s]}
            </div>
          )}
          <details className="feedback-expl">
            <summary>{t.explanation}</summary>
            <Explanation q={q} />
          </details>
          <MemoryHint key={q.id} q={q} />
          <button className={`btn btn-block ${correct ? 'btn-success' : 'btn-danger'}`} onClick={advance}>
            {t.next}
          </button>
        </footer>
      ) : (
        <footer className={`practice-foot ${moreBelow ? 'more' : ''}`}>
          {moreBelow && (
            <button className="more-hint" onClick={scrollDown} aria-label="scroll">
              ↓
            </button>
          )}
          <button className="btn btn-primary btn-block" disabled={selected === null} onClick={commit}>
            {exam ? t.next : t.check}
          </button>
        </footer>
      )}
    </div>
  );
}

function Timer({ deadline, onEnd }: { deadline: number; onEnd: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.round((deadline - now) / 1000));
  useEffect(() => {
    if (left === 0) onEnd();
  }, [left, onEnd]);
  return (
    <span className={`timer ${left < 300 ? 'low' : ''}`}>
      ⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

function Summary({ results, mode, onRestart }: { results: Result[]; mode: Mode; onRestart: () => void }) {
  const t = useT();
  const [, navigate] = useLocation();
  const stats = useStore(displayStats);
  const right = results.filter((r) => r.choice === r.q.s).length;
  const wrong = results.filter((r) => r.choice !== r.q.s);
  const exam = mode === 'exam';
  const passed = right >= EXAM_PASS;
  const goalReached = stats.todayCount >= DAILY_GOAL;
  useEffect(() => {
    if (exam ? passed : goalReached) haptic('celebrate');
    // Only once, when the summary appears.
  }, []);

  return (
    <div className="screen summary">
      <div className="summary-hero">
        <div className="big-emoji">{exam ? (passed ? '🏆' : '📚') : stats.todayCount >= DAILY_GOAL ? '🔥' : '⭐️'}</div>
        <h1>{exam ? (passed ? t.examPassed : t.examFailed) : t.sessionDone}</h1>
        <p className="summary-score">
          {t.score}: <b>{right}</b> / {exam ? 33 : results.length}
        </p>
        {!exam && (
          <p className="muted">
            🔥 {stats.streak} {t.dayStreak} · {t.dailyGoal}: {Math.min(stats.todayCount, DAILY_GOAL)}/{DAILY_GOAL}
          </p>
        )}
      </div>

      {wrong.length > 0 && (
        <div className="review">
          <h3>{t.mistakes}</h3>
          {wrong.map(({ q, choice }) => (
            <div key={q.id} className="card review-item">
              <QuestionBadge q={q} />
              <p className="q-text-sm">
                <TranslatableText qid={q.id} text={q.q} />
              </p>
              <p className="ans-wrong" lang="de">
                ✗ {q.a[choice]}
              </p>
              <p className="ans-right" lang="de">
                ✓ {q.a[q.s]}
              </p>
            </div>
          ))}
        </div>
      )}

      <footer className="practice-foot">
        {!exam && (
          <button className="btn btn-primary btn-block" onClick={onRestart}>
            {t.learn} +10
          </button>
        )}
        <button className="btn btn-ghost btn-block" onClick={() => navigate('/')}>
          {t.backHome}
        </button>
      </footer>
    </div>
  );
}
