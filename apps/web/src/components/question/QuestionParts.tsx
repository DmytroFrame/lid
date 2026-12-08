import { STATES } from '@lid/shared/constants';
import { useEffect, useState } from 'react';
import { noteTranslation } from '@lid/core/trUsage';
import { loadHint, questionNumber, useTranslation, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { isRtl, useT } from '@/i18n';

export function QuestionImage({ q }: { q: Question }) {
  if (!q.img) return null;
  return <img className="q-img" src={`/questions/${q.img}`} alt="" loading="lazy" decoding="async" />;
}

export function QuestionBadge({ q }: { q: Question }) {
  const numbering = useStore((s) => s.settings.numbering);
  if (q.st) return <span className="q-badge">{`${STATES[q.st]} · ${q.id.split('-')[1]}`}</span>;
  return (
    <span className="q-badge">
      #{questionNumber(q, numbering)}
      {numbering === '2014' && <small className="q-badge-alt"> · 2025: {q.id}</small>}
    </span>
  );
}

/**
 * Interlinear translation: a small, muted line placed right under the German text it translates
 * (the question when `part` is "q", otherwise the answer with that index into `q.a`).
 */
export function TrLine({ q, part }: { q: Question; part: 'q' | number }) {
  const lang = useStore((s) => s.settings.trLang);
  const t = useT();
  const { data, error } = useTranslation(lang, q.id, true);
  useEffect(() => {
    noteTranslation(q.id);
  }, [q.id]);
  const text = data ? (part === 'q' ? data.q : data.a[part]) : null;
  if (error && part !== 'q') return null;
  // Years, numbers and names translate to themselves; repeating them only adds noise.
  const norm = (x: string) => x.replace(/[\s.…]+/g, ' ').trim().toLowerCase();
  if (text && norm(text) === norm(part === 'q' ? q.q : q.a[part])) return null;
  return (
    <span className={`tr-line ${text ? '' : 'pending'}`} dir={isRtl(lang) ? 'rtl' : 'ltr'} lang={lang}>
      {text ?? (error ? t.translationFailed : '…')}
    </span>
  );
}

/** The explanation of the correct answer in the user's translation language. */
export function Explanation({ q }: { q: Question }) {
  const lang = useStore((s) => s.settings.trLang);
  const t = useT();
  const { data, error } = useTranslation(lang, q.id, true);
  if (error) return <div className="tr-expl muted">{t.translationFailed}</div>;
  if (!data) return <div className="tr-expl muted">{t.translating}</div>;
  if (!data.x) return null;
  return (
    <div className="tr-expl" dir={isRtl(lang) ? 'rtl' : 'ltr'} lang={lang}>
      {data.x}
    </div>
  );
}

/** AI memory aid, loaded on demand and cached on the server and on the device. */
export function MemoryHint({ q }: { q: Question }) {
  const lang = useStore((s) => s.settings.trLang);
  const t = useT();
  const [state, setState] = useState<{ text?: string; loading?: boolean; error?: boolean }>({});
  if (!state.text && !state.loading && !state.error) {
    return (
      <button
        className="chip hint-chip"
        onClick={() => {
          setState({ loading: true });
          loadHint(lang, q.id).then(
            (text) => setState({ text }),
            () => setState({ error: true }),
          );
        }}
      >
        💡 {t.memoryHint}
      </button>
    );
  }
  return (
    <div className="memory-hint" dir={isRtl(lang) ? 'rtl' : 'ltr'} lang={lang}>
      💡 {state.text ?? (state.error ? t.translationFailed : t.translating)}
    </div>
  );
}
