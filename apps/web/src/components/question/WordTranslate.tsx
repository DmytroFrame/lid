import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '@lid/core/api';
import { cachedFetch, persistentCache } from '@lid/core/cache';
import { GermanWord } from '@/components/vocab/GermanWord';
import { addWord, removeWord, vocabId, type Gender, type VocabWord } from '@lid/core/vocab';
import { activeVocab, useStore } from '@lid/core/store';
import { haptic } from '@/lib/haptics';
import { noteTranslation } from '@lid/core/trUsage';
import { useT } from '@/i18n';
import { isRtl } from '@/i18n';

const LONG_PRESS_MS = 420;
const MOVE_TOLERANCE = 8;
const WORD_RE = /([\p{L}\p{N}][\p{L}\p{N}'’-]*)/u;

type Target = { word: string; qid: string; rect: DOMRect; onTranslateAll?: () => void };
type Ctx = { open: (t: Target) => void };
const PopoverCtx = createContext<Ctx>({ open: () => {} });

/** Swallows the click that follows a long press, so holding an answer to translate it doesn't select it. */
function suppressNextClick() {
  const stop = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
    cleanup();
  };
  const cleanup = () => window.removeEventListener('click', stop, true);
  window.addEventListener('click', stop, true);
  setTimeout(cleanup, 700);
}

/**
 * German text from question `qid` whose words can be long-pressed (or right-clicked) to show a translation.
 * Pass `onTranslateAll` to offer "translate the whole question" in the popover.
 */
// Memoised: a question renders ~40 word spans, and parents re-render on every tap.
export const TranslatableText = memo(function TranslatableText({
  text,
  qid,
  onTranslateAll,
}: {
  text: string;
  qid: string;
  onTranslateAll?: () => void;
}) {
  const { open } = useContext(PopoverCtx);
  const press = useRef<{ timer: number; x: number; y: number; el: HTMLElement } | null>(null);
  const parts = useMemo(() => text.split(WORD_RE), [text]);

  const fire = (el: HTMLElement) => {
    haptic('tap');
    el.classList.add('word-active');
    open({ word: el.dataset.w!, qid, rect: el.getBoundingClientRect(), onTranslateAll });
  };
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  return (
    <span
      className="tt"
      lang="de"
      dir="ltr"
      onPointerDown={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-w]');
        if (!el || e.button > 0) return;
        cancel();
        press.current = {
          el,
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => {
            press.current = null;
            suppressNextClick();
            fire(el);
          }, LONG_PRESS_MS),
        };
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE) cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => {
        e.preventDefault();
        // Desktop right-click. On touch the long-press timer usually fires first; skip the duplicate.
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-w]');
        if (!el || el.classList.contains('word-active')) return;
        cancel();
        fire(el);
      }}
    >
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} data-w={p} className="w">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </span>
  );
});

type Result = { t?: string; lemma?: string; g?: Gender; error?: boolean };
// "word3": entries include the validated noun gender (older ones are ignored).
const wordStore = persistentCache<{ t: string; lemma?: string; g?: Gender }>('word3', 3000);

export function WordPopoverProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [result, setResult] = useState<Result>({});
  const trLang = useStore((s) => s.settings.trLang);
  const vocab = useStore(activeVocab);
  const t = useT();
  const boxRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    document.querySelectorAll('.word-active').forEach((el) => el.classList.remove('word-active'));
    setTarget(null);
  }, []);

  const open = useCallback(
    (next: Target) => {
      noteTranslation(next.qid);
      document.querySelectorAll('.word-active').forEach((el) => {
        if (el.getAttribute('data-w') !== next.word) el.classList.remove('word-active');
      });
      setTarget(next);
      setResult({});
      cachedFetch(wordStore, `${trLang}|${next.qid}|${next.word}`, () => api.translateWord(trLang, next.qid, next.word)).then(
        (r) => setResult(r),
        () => setResult({ error: true }),
      );
    },
    [trLang],
  );

  useEffect(() => {
    if (!target) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    // Register after the current press finishes so it doesn't close immediately.
    const id = setTimeout(() => {
      window.addEventListener('pointerdown', onDown);
      window.addEventListener('scroll', close, { capture: true, once: true });
    }, 0);
    return () => {
      clearTimeout(id);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', close, { capture: true });
    };
  }, [target, close]);

  const ctx = useMemo(() => ({ open }), [open]);

  let style: React.CSSProperties = {};
  if (target) {
    const width = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(target.rect.left + target.rect.width / 2 - width / 2, window.innerWidth - width - 12));
    const below = target.rect.bottom + 180 < window.innerHeight;
    style = below
      ? { left, width, top: target.rect.bottom + 10 }
      : { left, width, bottom: window.innerHeight - target.rect.top + 10 };
  }

  return (
    <PopoverCtx.Provider value={ctx}>
      {children}
      {target && (
        <div ref={boxRef} className="word-pop" style={style} role="dialog">
          <GermanWord className="word-pop-de" word={result.lemma || target.word} gender={result.g} />
          <div className="word-pop-tr" dir={isRtl(trLang) ? 'rtl' : 'ltr'}>
            {result.t ?? (result.error ? <span className="muted">{t.translationFailed}</span> : <span className="muted">{t.translating}</span>)}
          </div>
          {result.t && <VocabToggle result={result} target={target} vocab={vocab} />}
          {target.onTranslateAll && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                target.onTranslateAll?.();
                close();
              }}
            >
              🌐 {t.translateQuestion}
            </button>
          )}
        </div>
      )}
    </PopoverCtx.Provider>
  );
}

/** "Add to dictionary" / "In dictionary ✓" (tap again to remove). */
function VocabToggle({ result, target, vocab }: { result: Result; target: Target; vocab: Record<string, VocabWord> }) {
  const t = useT();
  const lang = useStore((s) => s.settings.trLang);
  const word = result.lemma || target.word;
  const id = vocabId(lang, word);
  const saved = vocab[id] && !vocab[id].deleted;
  return (
    <button
      className={`btn btn-sm ${saved ? 'btn-primary' : 'btn-ghost'}`}
      onClick={() =>
        saved ? removeWord(id) : addWord({ word, translation: result.t!, gender: result.g, lang, qid: target.qid })
      }
    >
      {saved ? `✓ ${t.inVocab}` : `➕ ${t.addToVocab}`}
    </button>
  );
}
