import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomTabBarHeightContext, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { font, layout, tabBar } from '@lid/tokens/theme';
import { haptic } from '../lib/haptics';
import { useDir } from '../screens/profile/dir';
import { useTheme } from '../theme';

/**
 * Floating pill tab bar, a port of the web's TabBar (.tabbar / .tab in apps/web/src/styles/global.css).
 * There is no blur on native, so the surface is nearly opaque with the token shadow instead.
 */

type IconProps = { color: string; fill: string; width: number };

/** Line icons in the style of SF Symbols (same paths as the web); the active tab gets a light fill. */
const ICONS: Record<string, (p: IconProps) => ReactNode> = {
  Home: (p) => <Path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.8H9.2v5.8H5A1.5 1.5 0 0 1 3.5 19z" {...line(p)} />,
  Questions: (p) => (
    <>
      <Rect x="4" y="3.5" width="16" height="17" rx="3" {...line(p)} />
      <Path d="M8 9h8M8 13h8M8 17h5" {...line(p)} fill="none" />
    </>
  ),
  Vocab: (p) => (
    <>
      <Path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" {...line(p)} />
      <Path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 8h6" {...line(p)} fill="none" />
    </>
  ),
  Ranking: (p) => (
    <>
      <Path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z" {...line(p)} />
      <Path d="M7.5 6H4.5v1a3 3 0 0 0 3 3M16.5 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20.5h7l-1-3.5h-5z" {...line(p)} />
    </>
  ),
  Profile: (p) => (
    <>
      <Circle cx="12" cy="8" r="4" {...line(p)} />
      <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0z" {...line(p)} />
    </>
  ),
};

const line = ({ color, fill, width }: IconProps) => ({
  stroke: color,
  strokeWidth: width,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill,
});

/** Hex colour with an alpha channel (#rrggbb + aa), like CSS color-mix(... N%, transparent). */
const alpha = (hex: string, a: number) =>
  `${hex}${Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')}`;

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/**
 * Bottom padding that keeps content clear of the floating bar: the reserved bar area plus the home indicator,
 * and 0 outside the tab navigator.
 */
export function useTabBarInset(): number {
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
  const { bottom } = useSafeAreaInsets();
  return inTabs ? bottom + layout.tabBarHeight : 0;
}

export function TabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const t = useTheme();
  // RTL UI languages read the tabs from the right, like the web under dir="rtl".
  const dir = useDir();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: tabBar.bottom + insets.bottom }]}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.bar,
          dir.row,
          {
            backgroundColor: alpha(t.surface, 0.92),
            borderColor: t.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
            // CSS-style shadow (New Architecture): same geometry on both platforms, outside the pill only.
            boxShadow: `0 ${t.shadow.offsetY}px ${t.shadow.radius * 2}px ${rgba(t.shadow.color, t.shadow.opacity)}, 0 3px 10px ${rgba(t.shadow.color, t.dark ? 0.3 : 0.1)}`,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
          const color = focused ? t.brand : t.muted;
          const icon = ICONS[route.name];
          const onPress = () => {
            haptic('tap');
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [
                styles.tab,
                focused && { backgroundColor: alpha(t.brand, 0.13) },
                { transform: [{ scale: pressed ? 0.94 : 1 }] },
              ]}
            >
              <Svg width={tabBar.icon} height={tabBar.icon} viewBox="0 0 24 24">
                {icon?.({ color, fill: focused ? alpha(t.brand, 0.18) : 'none', width: focused ? 2 : 1.7 })}
              </Svg>
              <Text style={[styles.label, { color }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: tabBar.side, right: tabBar.side, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: tabBar.maxWidth,
    flexDirection: 'row',
    gap: 2,
    padding: tabBar.padding,
    borderRadius: tabBar.radius,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 1,
    paddingTop: 6,
    paddingBottom: 5,
    borderRadius: tabBar.radius - tabBar.padding - 1,
  },
  label: { fontSize: 10.5, fontWeight: font.weight.semibold, letterSpacing: -0.1, maxWidth: '100%' },
});
