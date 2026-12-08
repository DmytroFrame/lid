import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { isRtl, useT } from '@lid/core/i18n';
import { translateWord } from '@lid/core/queries';
import { activeVocab, useStore } from '@lid/core/store';
import { noteTranslation } from '@lid/core/trUsage';
import { addWord, removeWord, vocabId, type Gender } from '@lid/core/vocab';
import { font, radii, space } from '@lid/tokens/theme';
import { Button, GermanWord } from '../../ui';
import { haptic } from '../../lib/haptics';
import { useDir } from '../profile/dir';
import { alpha, themedStyles } from './themed';

const WORD_RE = /([\p{L}\p{N}][\p{L}\p{N}'’-]*)/u;
const POP_WIDTH = 300;
const POP_HEIGHT = 180;

type Target = { word: string; qid: string; x: number; y: number; onTranslateAll?: () => void; onClose: () => void };
type Ctx = { open: (t: Target) => void };
const PopoverCtx = createContext<Ctx>({ open: () => {} });

/**
 * German text from question `qid` whose words can be long-pressed to show a translation.
 * Pass `onTranslateAll` to offer "translate the whole question" in the popover. Every word is its own
 * pressable Text, so a short tap must be forwarded: pass `onPress` when the text sits inside a button.
 */
// Memoised: a question renders ~40 word Texts, and parents re-render on every tap.
export const TranslatableText = memo(function TranslatableText({
  text,
  qid,
  onTranslateAll,
  onPress,
  style,
}: {
  text: string;
  qid: string;
  onTranslateAll?: () => void;
  onPress?: () => void;
  style?: StyleProp<TextStyle>;
}) {
  const { open } = useContext(PopoverCtx);
  const s = useStyles();
  // German stays left-to-right; in an RTL UI it only aligns to the right like the surrounding layout.
  const rtl = useDir().rtl;
  const parts = useMemo(() => text.split(WORD_RE), [text]);
  // Highlighted word while its popover is open; keyed by text so a recycled list row never inherits it.
  const [active, setActive] = useState<{ text: string; i: number } | null>(null);

  const fire = useCallback(
    (e: GestureResponderEvent, word: string, i: number) => {
      haptic('tap');
      setActive({ text, i });
      const { pageX: x, pageY: y } = e.nativeEvent;
      open({ word, qid, x, y, onTranslateAll, onClose: () => setActive(null) });
    },
    [open, qid, text, onTranslateAll],
  );

  const activeIdx = active?.text === text ? active.i : -1;
  return (
    <Text style={[s.de, rtl && s.deRtl, style]} onPress={onPress} suppressHighlighting>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text
            key={i}
            style={i === activeIdx ? s.active : undefined}
            onPress={onPress}
            onLongPress={(e) => fire(e, p, i)}
            suppressHighlighting
          >
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
});

/** Hosts the word popover for every TranslatableText below it (one per screen). */
export function WordPopoverProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const current = useRef<Target | null>(null);

  const open = useCallback((next: Target) => {
    noteTranslation(next.qid);
    current.current?.onClose();
    current.current = next;
    setTarget(next);
  }, []);
  const close = useCallback(() => {
    current.current?.onClose();
    current.current = null;
    setTarget(null);
  }, []);

  const ctx = useMemo(() => ({ open }), [open]);
  return (
    <PopoverCtx.Provider value={ctx}>
      {children}
      <Modal visible={!!target} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="close" />
        {target && (
          <WordPopover key={`${target.qid}|${target.word}|${target.x}|${target.y}`} target={target} close={close} />
        )}
      </Modal>
    </PopoverCtx.Provider>
  );
}

type Result = { t?: string; lemma?: string; g?: Gender; error?: boolean };

function WordPopover({ target, close }: { target: Target; close: () => void }) {
  const t = useT();
  const s = useStyles();
  const trLang = useStore((st) => st.settings.trLang);
  const { width: W, height: H } = useWindowDimensions();
  const [result, setResult] = useState<Result>({});

  useEffect(() => {
    let alive = true;
    translateWord(trLang, target.qid, target.word).then(
      (r) => alive && setResult(r),
      () => alive && setResult({ error: true }),
    );
    return () => {
      alive = false;
    };
  }, [trLang, target.qid, target.word]);

  // Anchored under the pressed word, or above it when there is no room below.
  const width = Math.min(POP_WIDTH, W - 24);
  const left = Math.max(12, Math.min(target.x - width / 2, W - width - 12));
  const below = target.y + POP_HEIGHT < H;
  const pos = below ? { left, width, top: target.y + 22 } : { left, width, bottom: H - target.y + 22 };
  const rtl = isRtl(trLang);

  return (
    <Animated.View entering={ZoomIn.duration(120)} style={[s.pop, pos]} accessibilityRole="alert">
      <GermanWord word={result.lemma || target.word} gender={result.g} style={s.popDe} />
      <Text style={[s.popTr, rtl && s.rtl]}>
        {result.t ?? <Text style={s.muted}>{result.error ? t.translationFailed : t.translating}</Text>}
      </Text>
      {result.t ? <VocabToggle result={result} target={target} /> : null}
      {target.onTranslateAll && (
        <Button
          variant="ghost"
          title={`🌐 ${t.translateQuestion}`}
          textStyle={s.smallBtnText}
          style={s.smallBtn}
          onPress={() => {
            target.onTranslateAll?.();
            close();
          }}
        />
      )}
    </Animated.View>
  );
}

/** "Add to dictionary" / "In dictionary ✓" (tap again to remove). */
function VocabToggle({ result, target }: { result: Result; target: Target }) {
  const t = useT();
  const s = useStyles();
  const lang = useStore((st) => st.settings.trLang);
  const word = result.lemma || target.word;
  const id = vocabId(lang, word);
  const saved = useStore((st) => {
    const v = activeVocab(st)[id];
    return !!v && !v.deleted;
  });
  return (
    <Button
      variant={saved ? 'primary' : 'ghost'}
      title={saved ? `✓ ${t.inVocab}` : `➕ ${t.addToVocab}`}
      textStyle={s.smallBtnText}
      style={s.smallBtn}
      onPress={() =>
        saved ? removeWord(id) : addWord({ word, translation: result.t!, gender: result.g, lang, qid: target.qid })
      }
    />
  );
}

const useStyles = themedStyles((t) => ({
  de: { writingDirection: 'ltr' },
  deRtl: { textAlign: 'right' },
  active: { backgroundColor: alpha(t.blue, 0.25), color: t.text },
  pop: {
    position: 'absolute',
    backgroundColor: t.surface,
    borderColor: t.border,
    borderWidth: 2,
    borderRadius: radii.card,
    paddingHorizontal: 14,
    paddingVertical: space.lg,
    gap: space.sm,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  popDe: { fontSize: font.size.base * 1.05, fontWeight: font.weight.heavy },
  popTr: { color: t.text, fontSize: font.size.lg, fontWeight: font.weight.bold },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  muted: { color: t.muted, fontWeight: font.weight.medium },
  smallBtn: { minHeight: 38, paddingVertical: space.sm, paddingHorizontal: space.lg },
  smallBtnText: { fontSize: font.size.sm },
}));
