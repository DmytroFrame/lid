import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { STATES } from '@lid/shared/constants';
import { AREAS, STATE_TOPIC_ID, topicsFor, type Area } from '@lid/shared/topics';
import { catalogSession, useCatalogCollapsed, type CatalogArea } from '@lid/core/catalogView';
import { Explanation, MemoryHint, QuestionBadge, QuestionImage, TrLine } from '@/components/question/QuestionParts';
import { TranslatableText } from '@/components/question/WordTranslate';
import { isMastered } from '@lid/core/learn';
import { answerOrder, poolFor, questionNumber, useQuestions, type Question } from '@lid/core/questions';
import { activeProgress, useStore, type QProgress } from '@lid/core/store';
import { recordAnswer } from '@lid/core/sync';
import { Burst } from '@/components/feedback/Burst';
import { haptic } from '@/lib/haptics';
import { useProgressive } from '@/lib/useProgressive';
import { Loader } from '@/components/ui/Loader';
import { useT } from '@/i18n';

const LETTERS = ['A', 'B', 'C', 'D'];
const PAGE = 30;
type Section = { id: string; area: Area | 'land'; name: string; questions: Question[] };

/** All questions grouped by topic; answers can be tapped right in the list. */
export function Catalog() {
  const t = useT();
  const all = useQuestions();
  const state = useStore((s) => s.settings.state);
  const progress = useStore(activeProgress);
  const numbering = useStore((s) => s.settings.numbering);
  // Search, filter and scroll come back while the app stays open; open/closed sections are a setting.
  const [query, setQuery] = useState(catalogSession.query);
  const [area, setArea] = useState<CatalogArea>(catalogSession.area);
  const [reveal, setReveal] = useState(catalogSession.reveal);
  const [collapsed, toggleCollapsed] = useCatalogCollapsed();
  const q = useDeferredValue(query.trim().toLowerCase());
  // ~40 DOM nodes per card (every word is long-pressable): render in pages, not all 310 at once.
  const [limit, sentinel] = useProgressive(PAGE, `${q}|${area}`, catalogSession.rendered);

  useEffect(() => {
    Object.assign(catalogSession, { query, area, reveal, rendered: limit });
  }, [query, area, reveal, limit]);

  const loaded = !!all;
  // Layout effect: its cleanup runs before the next screen shrinks the page, so that scroll isn't recorded.
  useLayoutEffect(() => {
    if (!loaded) return;
    // After App's scroll reset for the new route has run.
    const frame = requestAnimationFrame(() => window.scrollTo(0, catalogSession.offset));
    const onScroll = () => (catalogSession.offset = window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [loaded]);

  const sections = useMemo<Section[]>(() => {
    if (!all) return [];
    const pool = poolFor(all, state);
    // Topics and their question numbers follow the edition the learner's materials use.
    const byNumber = new Map(pool.filter((x) => !x.st).map((x) => [questionNumber(x, numbering), x]));
    const list: Section[] = topicsFor(numbering).map((topic) => ({
      id: topic.id,
      area: topic.area,
      name: topic.name,
      questions: topic.ids.map((n) => byNumber.get(String(n))!).filter(Boolean),
    }));
    if (state) {
      list.push({ id: STATE_TOPIC_ID, area: 'land', name: STATES[state], questions: pool.filter((x) => x.st) });
    }
    return list;
  }, [all, state, numbering]);

  if (!all) return <Loader />;

  const matches = (x: Question) =>
    !q ||
    // A plain number searches by question number (in the chosen numbering), not by text.
    (/^\d+$/.test(q) ? questionNumber(x, numbering) === q : x.q.toLowerCase().includes(q) || x.a.some((a) => a.toLowerCase().includes(q)));
  const visible = sections
    .filter((s) => area === 'all' || s.area === area)
    .map((s) => ({ ...s, questions: s.questions.filter(matches) }))
    .filter((s) => s.questions.length);
  // A few questions sit in two topics on the 2013 sheet; count them once.
  const total = new Set(visible.flatMap((s) => s.questions.map((x) => x.id))).size;

  return (
    <div className="screen catalog">
      <div className="catalog-head">
        <div className="row">
          <input className="input search" type="search" placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className={`btn btn-icon ${reveal ? 'btn-primary' : 'btn-ghost'}`} title={reveal ? t.hideAnswers : t.showAnswers} onClick={() => setReveal((v) => !v)}>
            {reveal ? '🙈' : '👁️'}
          </button>
        </div>
        <div className="chips">
          <button className={`chip ${area === 'all' ? 'on' : ''}`} onClick={() => setArea('all')}>
            {t.all} · {total}
          </button>
          {(Object.keys(AREAS) as Area[]).map((a) => (
            <button key={a} className={`chip ${area === a ? 'on' : ''}`} onClick={() => setArea(a)}>
              <span className="dot" style={{ background: AREAS[a].color }} /> {AREAS[a].name}
            </button>
          ))}
          {state && (
            <button className={`chip ${area === 'land' ? 'on' : ''}`} onClick={() => setArea('land')}>
              {t.stateQuestions}: {STATES[state]}
            </button>
          )}
        </div>
      </div>

      {visible.map((s, i) => {
        // Sections after the current page are not rendered yet (they appear as the user scrolls).
        const offset = visible.slice(0, i).reduce((n, v) => n + (!collapsed[v.id] || q ? v.questions.length : 0), 0);
        if (offset >= limit) return null;
        const showArea = i === 0 || visible[i - 1].area !== s.area;
        const open = !collapsed[s.id] || !!q;
        const known = s.questions.filter((x) => progress[x.id]?.lastOk).length;
        const color = s.area === 'land' ? '#ce82ff' : AREAS[s.area].color;
        return (
          <section key={s.id} className="topic" style={{ '--topic': color } as React.CSSProperties}>
            {showArea && <h3 className="area-title">{s.area === 'land' ? t.stateQuestions : AREAS[s.area].name}</h3>}
            <button className="topic-head" onClick={() => toggleCollapsed(s.id)}>
              <span className="topic-caret">{open ? '▾' : '▸'}</span>
              <span className="topic-name">{s.name}</span>
              <span className="topic-count">
                {known}/{s.questions.length}
              </span>
            </button>
            <div className="topic-bar">
              <div style={{ width: `${(known / s.questions.length) * 100}%` }} />
            </div>
            {open && (
              <>
                <Link href={`/learn/lesson?topic=${s.id}`} className="topic-learn">
                  🎯 {t.learnTopic}
                </Link>
                {s.questions.slice(0, limit - offset).map((x) => (
                  <QuickItem key={x.id} q={x} p={progress[x.id]} reveal={reveal} />
                ))}
              </>
            )}
          </section>
        );
      })}
      <div ref={sentinel} className="list-sentinel" />
    </div>
  );
}

const QuickItem = memo(function QuickItem({ q, p, reveal }: { q: Question; p?: QProgress; reveal: boolean }) {
  const t = useT();
  const numbering = useStore((s) => s.settings.numbering);
  const [picked, setPicked] = useState<number | null>(null);
  const [showTr, setShowTr] = useState(false);
  const translateAll = useCallback(() => setShowTr(true), []);
  // Once the correct answer has been shown (reveal toggle, previous attempt or translation with
  // explanation), further taps are practice only and are not recorded.
  const [peeked, setPeeked] = useState(reveal);
  if (reveal && !peeked) setPeeked(true);
  const answered = picked !== null;
  const status = p ? (isMastered(p) ? 'mastered' : p.lastOk ? 'ok' : 'bad') : 'new';

  return (
    <article className={`card quick-item status-${status}`}>
      <div className="q-meta">
        <QuestionBadge q={q} />
        {p && (
          <span className="small muted">
            ✓{p.c} ✗{p.w}
          </span>
        )}
      </div>
      <p className="q-text-sm">
        <TranslatableText qid={q.id} text={q.q} onTranslateAll={translateAll} />
        {showTr && <TrLine q={q} part="q" />}
      </p>
      <QuestionImage q={q} />
      <div className="quick-answers">
        {answerOrder(q, numbering).map((i, pos) => {
          const a = q.a[i];
          let cls = 'quick-answer';
          if ((answered || reveal) && i === q.s) cls += ` correct${answered && picked === q.s ? ' pop' : ''}`;
          else if (answered && i === picked) cls += ' wrong shake';
          return (
            <button
              key={i}
              className={cls}
              disabled={answered || reveal}
              onClick={() => {
                setPicked(i);
                if (!peeked) recordAnswer(q.id, i, i === q.s);
                setPeeked(true);
                haptic(i === q.s ? 'success' : 'error');
              }}
            >
              <span className="answer-letter">{LETTERS[pos]}</span>
              <span className="answer-text">
                <TranslatableText qid={q.id} text={a} onTranslateAll={translateAll} />
                {showTr && <TrLine q={q} part={i} />}
              </span>
              {answered && picked === q.s && i === q.s && <Burst />}
            </button>
          );
        })}
      </div>
      <div className="quick-tools">
        {answered && (
          <button className="chip" onClick={() => setPicked(null)}>
            ↻ {t.tryAgain}
          </button>
        )}
        <button className={`chip ${showTr ? 'on' : ''}`} onClick={() => setShowTr((v) => !v)}>
          🌐 {showTr ? t.hideTranslation : t.showTranslation}
        </button>
        {(answered || reveal) && <MemoryHint q={q} />}
      </div>
      {showTr && (answered || reveal) && <Explanation q={q} />}
    </article>
  );
});
