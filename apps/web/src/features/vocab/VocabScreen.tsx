import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { RTL_LANGS } from '@lid/shared/constants';
import { GermanWord } from '@/components/vocab/GermanWord';
import { activeVocab, useStore } from '@lid/core/store';
import { GENDER_COLORS, genderOf, removeWord, splitArticle, type Gender, type VocabWord } from '@lid/core/vocab';
import { useProgressive } from '@/lib/useProgressive';
import { useT } from '@/i18n';

/** Personal dictionary: every word saved from the long-press translation popover. */
export function Vocab() {
  const t = useT();
  const vocab = useStore(activeVocab);
  const [showTr, setShowTr] = useState(true);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Gender | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [limit, sentinel] = useProgressive(60, `${q}|${filter}`);

  const words = useMemo(() => Object.values(vocab).filter((w) => !w.deleted).sort((a, b) => b.addedAt - a.addedAt), [vocab]);
  const visible = words.filter(
    (w) =>
      (filter === 'all' || genderOf(w.word, w.gender) === filter) &&
      (!q || splitArticle(w.word).base.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q)),
  );
  const genders: [Gender, string][] = [
    ['m', `der · ${t.genderM}`],
    ['f', `die · ${t.genderF}`],
    ['n', `das · ${t.genderN}`],
    ['pl', `die · ${t.genderPl}`],
  ];

  return (
    <div className="screen vocab">
      <h2>
        📖 {t.vocab} <span className="muted small">· {words.length} {t.wordsCount}</span>
      </h2>

      {words.length === 0 ? (
        <div className="card vocab-empty">
          <div className="vocab-empty-demo" aria-hidden>
            <span className="vocab-empty-word">Wahl</span>
            <span className="vocab-empty-finger">👆</span>
          </div>
          <h3>{t.vocabEmptyTitle}</h3>
          <p className="muted">{t.vocabEmpty}</p>
          <Link href="/catalog" className="btn btn-primary btn-block">
            {t.vocabEmptyAction}
          </Link>
        </div>
      ) : (
        <>
          <Link href="/vocab/cards" className="big-action purple">
            <span className="big-icon">🃏</span>
            <span>
              <b>{t.vocabCards}</b>
              <small>{t.flashcardsHint}</small>
            </span>
          </Link>

          <div className="catalog-head">
            <div className="row">
              <input className="input search" type="search" placeholder={t.searchWords} value={query} onChange={(e) => setQuery(e.target.value)} />
              <button
                className={`btn btn-icon ${showTr ? 'btn-ghost' : 'btn-primary'}`}
                title={showTr ? t.hideTranslation : t.showTranslation}
                onClick={() => {
                  setShowTr((v) => !v);
                  setRevealed({});
                }}
              >
                {showTr ? '🙈' : '👁️'}
              </button>
            </div>
            <div className="chips">
              <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
                {t.all}
              </button>
              {genders.map(([g, label]) => (
                <button key={g} className={`chip ${filter === g ? 'on' : ''}`} onClick={() => setFilter(g)}>
                  <span className="dot" style={{ background: GENDER_COLORS[g] }} /> {label}
                </button>
              ))}
            </div>
          </div>

          <ul className="vocab-list">
            {visible.slice(0, limit).map((w) => (
              <VocabRow
                key={w.id}
                w={w}
                shown={showTr || !!revealed[w.id]}
                onReveal={() => setRevealed((r) => ({ ...r, [w.id]: !r[w.id] }))}
                removeLabel={t.remove}
              />
            ))}
          </ul>
          <div ref={sentinel} className="list-sentinel" />
        </>
      )}
    </div>
  );
}

function VocabRow({ w, shown, onReveal, removeLabel }: { w: VocabWord; shown: boolean; onReveal: () => void; removeLabel: string }) {
  const g = genderOf(w.word, w.gender);
  return (
    <li className="vocab-row" style={g ? { borderInlineStartColor: GENDER_COLORS[g] } : undefined}>
      <button className="vocab-main" onClick={onReveal}>
        <GermanWord word={w.word} gender={w.gender} className="vocab-de" />
        <span className={`vocab-tr ${shown ? '' : 'hidden'}`} dir={RTL_LANGS.includes(w.lang) ? 'rtl' : 'ltr'} lang={w.lang}>
          {shown ? w.translation : '•••'}
        </span>
      </button>
      <button className="vocab-remove" aria-label={removeLabel} title={removeLabel} onClick={() => removeWord(w.id)}>
        ✕
      </button>
    </li>
  );
}
