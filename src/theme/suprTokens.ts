/**
 * Canonical Supr UI Design System Tokens (`ramihollings/SuprUi` · v0.1.0)
 *
 * Source of truth: `SuprUi_DESIGN.md` + `ramihollings/SuprUi/tokens/*.json`.
 *
 * Principles:
 * 1. Dark first (`#000000` background, `#1456F0` cobalt brand); Light is a
 *    first-class token swap (`#FFFFFF` background, `#F5F5F5` surface, `#1456F0` brand).
 * 2. Dense workspace hierarchy (`surface` -> `surfaceRaised` + 1px `border` hairlines,
 *    zero drop-shadow tokens).
 * 3. Accessible AA contrast in every state, including solid hover/pressed tokens
 *    (`brandHover: #1045C0`, `dangerHover: #B91C1C`) rather than opacity washes.
 * 4. Motion with purpose: `fast` 120ms, `base` 200ms, `slow` 320ms;
 *    `gentle` spring `{ stiffness: 260, damping: 26 }`,
 *    `snappy` spring `{ stiffness: 400, damping: 30 }`.
 */

export type SuprThemeMode = 'dark' | 'light';

export interface SuprSemanticColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  brand: string;
  brandHover: string;
  brandForeground: string;
  danger: string;
  dangerHover: string;
  dangerSolid: string;
  track: string;
  success: string;
  warning: string;
  // Subtle ambient cobalt glow ramp steps from `tokens/color.json` (cobalt 50..900)
  cobaltGlowSoft: string;
  cobaltGlowLine: string;
}

export const SUPR_COBALT_RAMP = {
  50: '#E8EEFE',
  100: '#D0DDFC',
  200: '#A1BBF9',
  300: '#729AF6',
  400: '#4378F3',
  500: '#1456F0',
  600: '#1045C0',
  700: '#0C3490',
  800: '#082260',
  900: '#041130',
} as const;

export const SUPR_BLACK_RAMP = {
  0: '#000000',
  100: '#0A0A0A',
  200: '#141414',
  300: '#1F1F1F',
  400: '#262626',
  500: '#404040',
  600: '#525252',
  700: '#737373',
  800: '#A3A3A3',
  900: '#D4D4D4',
  1000: '#E5E5E5',
  1100: '#F5F5F5',
  1200: '#FFFFFF',
} as const;

export const SUPR_DARK_COLORS: SuprSemanticColors = {
  background: SUPR_BLACK_RAMP[0], // #000000
  surface: SUPR_BLACK_RAMP[100], // #0A0A0A
  surfaceRaised: SUPR_BLACK_RAMP[200], // #141414
  border: SUPR_BLACK_RAMP[400], // #262626
  borderStrong: SUPR_BLACK_RAMP[500], // #404040
  text: SUPR_BLACK_RAMP[1200], // #FFFFFF
  textMuted: SUPR_BLACK_RAMP[800], // #A3A3A3
  brand: SUPR_COBALT_RAMP[500], // #1456F0
  brandHover: SUPR_COBALT_RAMP[600], // #1045C0
  brandForeground: SUPR_BLACK_RAMP[1200], // #FFFFFF
  danger: '#EF4444',
  dangerHover: '#B91C1C',
  dangerSolid: '#DC2626',
  track: SUPR_BLACK_RAMP[700], // #737373
  success: '#22C55E',
  warning: '#F59E0B',
  cobaltGlowSoft: 'rgba(20, 86, 240, 0.16)',
  cobaltGlowLine: 'rgba(67, 120, 243, 0.42)',
};

export const SUPR_LIGHT_COLORS: SuprSemanticColors = {
  background: SUPR_BLACK_RAMP[1200], // #FFFFFF
  surface: SUPR_BLACK_RAMP[1100], // #F5F5F5
  surfaceRaised: SUPR_BLACK_RAMP[1200], // #FFFFFF
  border: SUPR_BLACK_RAMP[1000], // #E5E5E5
  borderStrong: SUPR_BLACK_RAMP[900], // #D4D4D4
  text: SUPR_BLACK_RAMP[0], // #000000
  textMuted: SUPR_BLACK_RAMP[600], // #525252
  brand: SUPR_COBALT_RAMP[500], // #1456F0
  brandHover: SUPR_COBALT_RAMP[600], // #1045C0
  brandForeground: SUPR_BLACK_RAMP[1200], // #FFFFFF
  danger: '#DC2626',
  dangerHover: '#B91C1C',
  dangerSolid: '#DC2626',
  track: SUPR_BLACK_RAMP[700], // #737373
  success: '#16A34A',
  warning: '#D97706',
  cobaltGlowSoft: 'rgba(20, 86, 240, 0.09)',
  cobaltGlowLine: 'rgba(20, 86, 240, 0.28)',
};

export const SUPR_SPACING = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const SUPR_RADII = {
  sharp: 0,
  rounded: 8,
  extraRounded: 16,
  circular: 9999,
} as const;

export const SUPR_BORDER_WIDTH = {
  none: 0,
  thin: 1,
  fat: 2,
} as const;

export const SUPR_TYPOGRAPHY = {
  sizes: {
    xs: {fontSize: 12, lineHeight: 16},
    sm: {fontSize: 14, lineHeight: 20},
    base: {fontSize: 16, lineHeight: 24},
    lg: {fontSize: 18, lineHeight: 28},
    xl: {fontSize: 20, lineHeight: 28},
    '2xl': {fontSize: 24, lineHeight: 32},
    '3xl': {fontSize: 30, lineHeight: 36},
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
} as const;

export const SUPR_MOTION = {
  durationFast: 120,
  durationBase: 200,
  durationSlow: 320,
  /** `cubic-bezier(0.22, 1, 0.36, 1)` */
  cubicBezierEaseOut: [0.22, 1, 0.36, 1] as const,
  springGentle: {stiffness: 260, damping: 26},
  springSnappy: {stiffness: 400, damping: 30},
} as const;

export interface SuprTheme {
  mode: SuprThemeMode;
  colors: SuprSemanticColors;
  spacing: typeof SUPR_SPACING;
  radii: typeof SUPR_RADII;
  borderWidth: typeof SUPR_BORDER_WIDTH;
  typography: typeof SUPR_TYPOGRAPHY;
  motion: typeof SUPR_MOTION;
}

export const suprTheme: Record<SuprThemeMode, SuprTheme> = {
  dark: {
    mode: 'dark',
    colors: SUPR_DARK_COLORS,
    spacing: SUPR_SPACING,
    radii: SUPR_RADII,
    borderWidth: SUPR_BORDER_WIDTH,
    typography: SUPR_TYPOGRAPHY,
    motion: SUPR_MOTION,
  },
  light: {
    mode: 'light',
    colors: SUPR_LIGHT_COLORS,
    spacing: SUPR_SPACING,
    radii: SUPR_RADII,
    borderWidth: SUPR_BORDER_WIDTH,
    typography: SUPR_TYPOGRAPHY,
    motion: SUPR_MOTION,
  },
};

export function resolveSuprTheme(mode: SuprThemeMode): SuprTheme {
  return mode === 'light' ? suprTheme.light : suprTheme.dark;
}

/**
 * Projects Supr UI semantic tokens (`#000000` / `#1456F0` dark, `#FFFFFF` /
 * `#1456F0` light) onto the app's React Native Paper / `useTheme()` object at
 * the `App` root so every Chat bubble, Settings sheet, Model card, Drawer, and
 * Modal shares one cohesive Black + Cobalt visual language.
 */
export function applySuprPaletteToAppTheme<
  T extends {colors: Record<string, any>},
>(baseTheme: T, mode: SuprThemeMode): T & {__suprActive: true} {
  const c = resolveSuprTheme(mode).colors;
  const isDark = mode === 'dark';
  return {
    ...baseTheme,
    __suprActive: true,
    colors: {
      ...baseTheme.colors,
      primary: c.brand,
      onPrimary: c.brandForeground,
      primaryContainer: isDark ? SUPR_COBALT_RAMP[800] : SUPR_COBALT_RAMP[50],
      onPrimaryContainer: isDark
        ? SUPR_COBALT_RAMP[100]
        : SUPR_COBALT_RAMP[800],
      secondary: isDark ? SUPR_COBALT_RAMP[300] : SUPR_COBALT_RAMP[600],
      onSecondary: c.brandForeground,
      secondaryContainer: c.surfaceRaised,
      onSecondaryContainer: c.text,
      tertiary: SUPR_COBALT_RAMP[400],
      onTertiary: c.brandForeground,
      tertiaryContainer: isDark ? SUPR_COBALT_RAMP[900] : SUPR_COBALT_RAMP[50],
      onTertiaryContainer: isDark
        ? SUPR_COBALT_RAMP[200]
        : SUPR_COBALT_RAMP[700],
      error: c.danger,
      onError: c.brandForeground,
      background: c.background,
      onBackground: c.text,
      surface: c.surface,
      onSurface: c.text,
      surfaceVariant: c.surfaceRaised,
      onSurfaceVariant: c.textMuted,
      outline: c.border,
      outlineVariant: c.borderStrong,
      border: c.border,
      text: c.text,
      textSecondary: c.textMuted,
      secondaryDefault: c.surfaceRaised,
      surfaceContainerLowest: c.background,
      surfaceContainerLow: c.surface,
      surfaceContainer: c.surface,
      surfaceContainerHigh: c.surfaceRaised,
      surfaceContainerHighest: isDark
        ? SUPR_BLACK_RAMP[300]
        : SUPR_BLACK_RAMP[1100],
      surfaceDim: c.surface,
      surfaceBright: c.surfaceRaised,
      menuBackground: c.surfaceRaised,
      authorBubbleBackground: c.surfaceRaised,
      searchBarBackground: c.surface,
      thinkingBubbleBackground: isDark
        ? SUPR_COBALT_RAMP[900]
        : SUPR_COBALT_RAMP[50],
      thinkingBubbleText: isDark
        ? SUPR_COBALT_RAMP[200]
        : SUPR_COBALT_RAMP[600],
      thinkingBubbleBorder: c.cobaltGlowLine,
      thinkingBubbleShadow: c.brand,
      thinkingBubbleChevronBackground: c.cobaltGlowSoft,
      thinkingBubbleChevronBorder: c.cobaltGlowLine,
      btnPrimaryBg: c.brand,
      btnPrimaryBorder: c.brand,
      btnPrimaryText: c.brandForeground,
      champagne: c.brand,
      divider: c.border,
      dividerChampagne: c.cobaltGlowLine,
      activeBorder: c.brand,
    },
  };
}

