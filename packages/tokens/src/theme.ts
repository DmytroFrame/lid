/**
 * Design tokens mirrored from apps/web/src/styles/global.css (and a few hard-coded web colors).
 * The web CSS is the source of truth; keep these values in sync when it changes.
 * Units: px numbers (React Native density-independent points); 1rem = 16.
 */

/** Fixed palette, identical in both themes. */
export const palette = {
  brand: '#ff8a00',
  brandDark: '#e06c00',
  green: '#58cc02',
  greenDark: '#46a302',
  blue: '#1cb0f6',
  blueDark: '#1899d6',
  red: '#ff4b4b',
  redDark: '#ea2b2b',
  orange: '#ff9600',
  gold: '#ffc800',
  purple: '#ce82ff',
  purpleDark: '#a560e8',
  /** "Teach" big action and the dark toast. */
  ink: '#2b2d42',
  inkDark: '#14152a',
  white: '#ffffff',
  black: '#000000',
} as const;

export type Theme = {
  dark: boolean;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  brand: string;
  brandDark: string;
  brandSoft: string;
  green: string;
  greenDark: string;
  greenSoft: string;
  blue: string;
  blueDark: string;
  red: string;
  redDark: string;
  redSoft: string;
  orange: string;
  gold: string;
  /** Text on brand/green/blue/red filled buttons. */
  onAccent: string;
  /** Modal backdrop. */
  scrim: string;
  /** Floating tab bar shadow color/opacity (CSS --tab-shadow, main layer). */
  shadow: { color: string; opacity: number; radius: number; offsetY: number };
};

export const lightTheme: Theme = {
  dark: false,
  bg: '#ffffff',
  surface: '#ffffff',
  surface2: '#f7f7f7',
  border: '#e5e5e5',
  text: '#3c3c3c',
  muted: '#777777',
  brand: palette.brand,
  brandDark: palette.brandDark,
  brandSoft: '#fff1e0',
  green: palette.green,
  greenDark: palette.greenDark,
  greenSoft: '#d7ffb8',
  blue: palette.blue,
  blueDark: palette.blueDark,
  red: palette.red,
  redDark: palette.redDark,
  redSoft: '#ffdfe0',
  orange: palette.orange,
  gold: palette.gold,
  onAccent: '#ffffff',
  scrim: 'rgba(0, 0, 0, 0.45)',
  shadow: { color: '#000000', opacity: 0.18, radius: 17, offsetY: 14 },
};

export const darkTheme: Theme = {
  ...lightTheme,
  dark: true,
  bg: '#131f24',
  surface: '#131f24',
  surface2: '#1c2b33',
  border: '#37464f',
  text: '#f1f7fb',
  muted: '#9eb1bb',
  greenSoft: '#1f3a14',
  brandSoft: '#3a2410',
  redSoft: '#3d1d20',
  shadow: { color: '#000000', opacity: 0.6, radius: 19, offsetY: 14 },
};

export const themes = { light: lightTheme, dark: darkTheme } as const;

/** Filled button variants (.btn-primary / -success / -danger, .big-action.*): face + 3D bottom border. */
export const buttonColors = {
  primary: { bg: palette.brand, border: palette.brandDark, text: palette.white },
  success: { bg: palette.green, border: palette.greenDark, text: palette.white },
  danger: { bg: palette.red, border: palette.redDark, text: palette.white },
  blue: { bg: palette.blue, border: palette.blueDark, text: palette.white },
  purple: { bg: palette.purple, border: palette.purpleDark, text: palette.white },
  teach: { bg: palette.ink, border: palette.inkDark, text: palette.white },
} as const;

/** Topic areas (same values as AREAS in @lid/shared/topics) plus the federal-state module. */
export const areaColors = {
  politik: '#ffc800',
  geschichte: '#1cb0f6',
  gesellschaft: '#58cc02',
  land: palette.purple,
} as const;

/** Article colors for vocabulary (GENDER_COLORS in apps/web/src/lib/vocab.ts). */
export const genderColors = {
  m: '#1c7ed6',
  f: '#e03131',
  n: '#2f9e44',
  pl: '#868e96',
} as const;

/** Confetti burst colors. */
export const burstColors = [palette.brand, palette.green, palette.blue, palette.gold, palette.red, palette.purple] as const;

export const radii = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 14,
  /** --radius: buttons, cards. */
  card: 16,
  xl: 20,
  xxl: 26,
  pill: 999,
} as const;

/** Spacing scale used by paddings, margins and gaps in the CSS. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  ml: 10,
  lg: 12,
  xl: 16,
  xxl: 24,
  xxxl: 32,
  /** Horizontal screen padding (.screen). */
  screen: 16,
} as const;

export const layout = {
  maxWidth: 560,
  /**
   * Space reserved above the home indicator for the floating tab bar (CSS --tabbar-h): the bar's bottom offset
   * plus its height (tabBar.bottom + tabBar.height = 70) and a 14 gap. Content and the live pill sit above it.
   */
  tabBarHeight: 84,
  buttonBorderBottom: 4,
  buttonBorder: 2,
} as const;

/** Floating pill tab bar (.tabbar / .tab). */
export const tabBar = {
  /** left/right inset from the screen edge. */
  side: 12,
  /** Offset above the safe-area bottom inset. */
  bottom: 10,
  /** Rendered height: padding 5 + tab (6 + icon 25 + gap 1 + label 13 + 5) + padding 5. */
  height: 60,
  maxWidth: 520,
  radius: 32,
  padding: 5,
  icon: 25,
} as const;

export const font = {
  /** The web uses ui-rounded / SF Pro Rounded; undefined = system font in RN. */
  family: undefined as string | undefined,
  mono: 'Menlo',
  size: {
    xxs: 11,
    xs: 12,
    sm: 13.6,
    md: 14.4,
    base: 16,
    lg: 17.6,
    xl: 18.4,
    xxl: 20.8,
    h2: 22.4,
    h1: 25.6,
    display: 32,
    hero: 38.4,
  },
  weight: {
    medium: '500',
    semibold: '600',
    bold: '700',
    heavy: '800',
    black: '900',
  },
  lineHeight: 1.45,
} as const;

/** Durations in ms. */
export const duration = {
  press: 50,
  fast: 150,
  base: 200,
  medium: 250,
  slow: 400,
  celebrate: 700,
} as const;
