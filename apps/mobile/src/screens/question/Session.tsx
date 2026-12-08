import { useCallback, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@lid/core/i18n';
import { font, layout, space } from '@lid/tokens/theme';
import { ProgressBar } from '../../ui';
import { useTheme } from '../../theme';
import { useDir } from '../profile/dir';
import { themedStyles } from './themed';

/**
 * Full-screen session layout shared by practice and flashcards (web: .practice / .practice-top /
 * .practice-body / .practice-foot): close button + progress on top, scrolling body, sticky footer.
 */
export function SessionScreen({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.inner}>{children}</View>
    </SafeAreaView>
  );
}

export function SessionTop({ progress, onClose, right }: { progress: number; onClose: () => void; right: ReactNode }) {
  const t = useT();
  const theme = useTheme();
  const s = useStyles();
  const dir = useDir();
  // RTL: the close button moves to the right and the bar fills from the right.
  return (
    <View style={[s.top, dir.row]}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.quit} hitSlop={12} style={s.close}>
        <Text style={s.closeText}>✕</Text>
      </Pressable>
      <ProgressBar value={progress} color={theme.brand} />
      {right}
    </View>
  );
}

/** Tracks whether the body has more content below the fold, for the floating "↓" hint above the footer. */
export function useMoreBelow() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const m = useRef({ y: 0, h: 0, content: 0 });
  const [more, setMore] = useState(false);
  const update = useCallback(() => {
    const { y, h, content } = m.current;
    setMore(h > 0 && content - (y + h) > 24);
  }, []);
  return useMemo(
    () => ({
      more,
      scrollDown: () => ref.current?.scrollToEnd({ animated: true }),
      props: {
        ref,
        scrollEventThrottle: 64,
        onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          m.current.y = e.nativeEvent.contentOffset.y;
          update();
        },
        onLayout: (e: LayoutChangeEvent) => {
          m.current.h = e.nativeEvent.layout.height;
          update();
        },
        onContentSizeChange: (_w: number, hgt: number) => {
          m.current.content = hgt;
          update();
        },
      },
    }),
    [more, update],
  );
}

/** Sticky bottom bar; `more` adds the shadow and the scroll-down button like the web. */
export function SessionFoot({
  children,
  more,
  onMore,
  style,
}: {
  children: ReactNode;
  more?: boolean;
  onMore?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[s.foot, more && s.footMore, style, { paddingBottom: space.xl + bottom }]}>
      {more && (
        <Pressable onPress={onMore} style={s.moreHint} accessibilityRole="button" accessibilityLabel="scroll">
          <Text style={s.moreHintText}>↓</Text>
        </Pressable>
      )}
      {children}
    </View>
  );
}

export const useStyles = themedStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  inner: { flex: 1, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.screen,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
  close: { paddingHorizontal: space.md, paddingVertical: space.xs },
  closeText: { fontSize: font.size.base * 1.4, color: t.muted },
  right: { color: t.muted, fontSize: font.size.sm },
  body: { paddingHorizontal: space.screen, paddingBottom: space.xl },
  foot: {
    paddingHorizontal: space.screen,
    paddingTop: space.xl,
    backgroundColor: t.bg,
    borderTopWidth: 2,
    borderTopColor: t.border,
    gap: space.md,
  },
  footMore: {
    borderTopColor: 'transparent',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -8 },
    elevation: 12,
  },
  moreHint: {
    position: 'absolute',
    top: -48,
    left: '50%',
    marginLeft: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: t.border,
    backgroundColor: t.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  moreHintText: { color: t.brand, fontSize: font.size.base * 1.2, fontWeight: font.weight.black },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
}));
