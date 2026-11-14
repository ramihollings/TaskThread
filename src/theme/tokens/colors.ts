/**
 * Color tokens — light and dark bindings.
 *
 * Sources:
 *   - Light values: current `createBaseColors(AppTheme.Light)` +
 *     `createSemanticColors(_, false)` output from `src/utils/theme.ts`,
 *     preserved verbatim (no visual regression).
 *   - Dark values: extracted from canonical Figma `RZxDJea4t6jnBZrV4YBacF`,
 *     dark band `3011:*`. Where the canonical dark binding disagreed with
 *     the current dark Theme value at a key with visible consumers, the
 *     current dark value wins to avoid visual regression; the disagreement
 *     is tracked as a designer follow-up.
 *
 * `withOpacity` calls are deferred to a util (not inlined as literals) so
 * the output is byte-identical to today's runtime computation — this is
 * what guarantees no visual regression for the surfaceContainer* + border
 * + placeholder etc keys that currently derive via opacity math.
 *
 * NOTE on imports: this module imports from `../../utils/colorUtils` only,
 * which is a pure utility (no React, no Paper, no MobX). The purity
 * constraint for this module forbids React/Paper/MobX imports only.
 */
import {withOpacity, stateLayerOpacity} from '../../utils/colorUtils';

import {TokenColors} from './types';

// Light uses warm neutral surfaces and bronze accents for readable contrast.
const LIGHT_PRIMARY = '#66502C';
const LIGHT_SECONDARY = '#74592C';
const LIGHT_TERTIARY = '#7880FF';
const LIGHT_ERROR = '#FF653F';
const LIGHT_BACKGROUND = '#FAF8F4';
const LIGHT_ON_BACKGROUND = '#1B2028';
const LIGHT_SURFACE = '#FFFDFA';
const LIGHT_ON_SURFACE = '#262B33';
const LIGHT_INVERSE_ON_SURFACE = '#fcfcfc';

export const lightColors: TokenColors = {
  // MD3 base palette (light)
  primary: LIGHT_PRIMARY,
  onPrimary: '#FFFFFF',
  primaryContainer: '#F0E4CE',
  onPrimaryContainer: '#2D2F33',
  secondary: LIGHT_SECONDARY,
  onSecondary: '#FFFFFF',
  secondaryContainer: '#EDE5D6',
  onSecondaryContainer: '#463C2C',
  tertiary: LIGHT_TERTIARY,
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#F1F3FF',
  onTertiaryContainer: '#013332',
  error: LIGHT_ERROR,
  onError: '#FFFFFF',
  errorContainer: '#E6ACA9',
  onErrorContainer: '#330B09',
  background: LIGHT_BACKGROUND,
  onBackground: LIGHT_ON_BACKGROUND,
  surface: LIGHT_SURFACE,
  onSurface: LIGHT_ON_SURFACE,
  surfaceVariant: '#EEE9E0',
  onSurfaceVariant: '#5A626D',
  outline: withOpacity(LIGHT_PRIMARY, 0.05),
  outlineVariant: '#65707F',
  mutedLight: '#e5e3e1',
  // Figma `Color/Secondary/Default` — the secondary surface used by
  // small DS buttons (back chevron, audio glyph) over the muted canvas.
  secondaryDefault: '#F0EBE4',
  // MD3 extras
  surfaceDisabled: withOpacity('#fcfcfc', 0.12),
  onSurfaceDisabled: withOpacity('#333333', 0.38),
  inverseSurface: '#858585',
  inverseOnSurface: LIGHT_INVERSE_ON_SURFACE,
  inversePrimary: '#DEE0E6',
  inverseSecondary: '#95ABE6',
  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.25)',
  backdrop: 'rgba(51, 51, 51, 0.6)',

  // Semantic surface variants (light derives via primary-tint math)
  surfaceContainerHighest: withOpacity(LIGHT_PRIMARY, 0.05),
  surfaceContainerHigh: withOpacity(LIGHT_PRIMARY, 0.03),
  surfaceContainer: withOpacity(LIGHT_PRIMARY, 0.02),
  surfaceContainerLow: withOpacity(LIGHT_PRIMARY, 0.01),
  surfaceContainerLowest: LIGHT_SURFACE,
  surfaceDim: withOpacity(LIGHT_PRIMARY, 0.06),
  surfaceBright: LIGHT_SURFACE,

  // Text
  text: LIGHT_ON_BACKGROUND,
  textSecondary: withOpacity(LIGHT_ON_SURFACE, 0.72),
  inverseText: LIGHT_INVERSE_ON_SURFACE,
  inverseTextSecondary: withOpacity(LIGHT_INVERSE_ON_SURFACE, 0.5),

  // Border / placeholder
  border: withOpacity(LIGHT_ON_SURFACE, 0.05),
  placeholder: withOpacity(LIGHT_ON_SURFACE, 0.66),

  // Interactive state opacities
  stateLayerOpacity: 0.12,
  hoverStateOpacity: stateLayerOpacity.hover,
  pressedStateOpacity: stateLayerOpacity.pressed,
  draggedStateOpacity: stateLayerOpacity.dragged,
  focusStateOpacity: stateLayerOpacity.focus,

  // Menu
  menuBackground: LIGHT_SURFACE,
  menuBackgroundDimmed: withOpacity(LIGHT_SURFACE, 0.9),
  menuBackgroundActive: withOpacity(LIGHT_PRIMARY, 0.08),
  menuSeparator: withOpacity(LIGHT_PRIMARY, 0.5),
  menuGroupSeparator: withOpacity('#000000', 0.08),
  menuText: LIGHT_ON_SURFACE,
  menuDangerText: LIGHT_ERROR,

  // Messages
  authorBubbleBackground: '#f2f2f2',
  receivedMessageDocumentIcon: LIGHT_PRIMARY,
  sentMessageDocumentIcon: LIGHT_ON_SURFACE,
  userAvatarImageBackground: 'transparent',
  userAvatarNameColors: [
    LIGHT_PRIMARY,
    LIGHT_SECONDARY,
    LIGHT_TERTIARY,
    LIGHT_ERROR,
  ],
  searchBarBackground: 'rgba(118, 118, 128, 0.12)',

  // Thinking bubble
  thinkingBubbleBackground: '#f0f5fa',
  thinkingBubbleText: '#0a5999',
  thinkingBubbleBorder: 'rgba(10, 89, 153, 0.4)',
  thinkingBubbleShadow: '#0a5999',
  thinkingBubbleChevronBackground: 'rgba(10, 89, 153, 0.1)',
  thinkingBubbleChevronBorder: 'rgba(10, 89, 153, 0.2)',

  // Status bar
  bgStatusActive: '#22c55e',
  bgStatusIdle: '#d1d5db',

  // Buttons
  btnPrimaryBg: '#F2EBDD',
  btnPrimaryBorder: '#D1C1A4',
  btnPrimaryText: '#594321',
  btnReadyBg: '#ecfdf5',
  btnReadyBorder: '#bbf7d0',
  btnReadyText: '#047857',
  btnDownloadBg: '#ecfdf5',
  btnDownloadBorder: '#bbf7d0',
  btnDownloadText: '#047857',

  // Icons
  iconModelTypeText: '#3b82f6',
  iconModelTypeVision: '#9810fa',
  iconModelTypeAudio: '#f97316',

  // Accent — peach pill background (canonical Figma `Color/Accent/Peach`).
  accent: {
    peach: '#FCE7CF',
    // Progress-bar fill (canonical Figma `Color/Green/Strong`).
    greenStrong: '#7c8e8a',
  },

  // Luminous refresh (UI-polish spec Part 2) — filament dividers and
  // champagne active states. The light accent is bronze rather than pale
  // gold so text and actions remain readable on light surfaces.
  champagne: '#795A28',
  divider: 'rgba(0, 0, 0, 0.08)',
  dividerChampagne: 'rgba(146, 109, 44, 0.30)',
  activeBorder: 'rgba(146, 109, 44, 0.45)',
};

// Dark uses the shared Thread obsidian/champagne visual direction.
//
// Luminous refresh (UI-polish spec Part 2, dark tokens only): the pure
// black background is replaced with deep obsidian, surfaces become the
// translucent dark from the spec, primary text is soft alabaster and
// secondary text muted slate, and hairline borders use the spec's white
// 10% value. Light bindings below are untouched.
const DARK_PRIMARY = '#FFE5B4';
const DARK_SECONDARY = '#DBC49E';
const DARK_TERTIARY = '#80E6E4';
const DARK_ERROR = '#FF653F';
const DARK_BACKGROUND = '#0A0C10';
const DARK_ON_BACKGROUND = '#F4F4F6';
const DARK_SURFACE = 'rgba(24, 28, 36, 0.75)';
const DARK_ON_SURFACE = '#F4F4F6';
const DARK_INVERSE_ON_SURFACE = '#333333';

export const darkColors: TokenColors = {
  // MD3 bindings share the Thread champagne/obsidian hierarchy.
  primary: DARK_PRIMARY,
  onPrimary: '#33291B',
  primaryContainer: '#3A3023',
  onPrimaryContainer: '#FFECCD',
  secondary: DARK_SECONDARY,
  onSecondary: '#30281B',
  secondaryContainer: '#424242',
  onSecondaryContainer: '#E0E0E0',
  tertiary: DARK_TERTIARY,
  onTertiary: '#014C4C',
  tertiaryContainer: '#016665',
  onTertiaryContainer: '#9EE6E5',
  error: DARK_ERROR,
  onError: '#4C100D',
  errorContainer: '#661511',
  onErrorContainer: '#E6ACA9',
  background: DARK_BACKGROUND,
  onBackground: DARK_ON_BACKGROUND,
  surface: DARK_SURFACE,
  onSurface: DARK_ON_SURFACE,
  surfaceVariant: '#242A34',
  onSurfaceVariant: '#B3BCC8',
  outline: '#65707F',
  outlineVariant: '#65707F',
  mutedLight: 'rgba(255, 255, 255, 0.08)',
  // Figma `Color/Secondary/Default` — dark binding from canonical file.
  secondaryDefault: 'rgba(24, 28, 36, 0.75)',
  // MD3 extras
  surfaceDisabled: withOpacity('#333333', 0.12),
  onSurfaceDisabled: withOpacity('#e5e5e6', 0.38),
  inverseSurface: '#e5e5e6',
  inverseOnSurface: DARK_INVERSE_ON_SURFACE,
  inversePrimary: '#5B5E66',
  inverseSecondary: LIGHT_SECONDARY, // md3BaseColors.secondary used in current code
  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.25)',
  backdrop: 'rgba(66, 66, 66, 0.8)',

  // Semantic surface variants (dark derives via surface-tint math)
  // Explicit binding pending in a later design-system phase.
  surfaceContainerHighest: '#303743',
  surfaceContainerHigh: '#252C36',
  surfaceContainer: '#1E242E',
  surfaceContainerLow: '#171D26',
  surfaceContainerLowest: '#121820',
  surfaceDim: '#10151C',
  surfaceBright: '#303743',

  // Text — primary alabaster, secondary muted slate (luminous refresh).
  text: DARK_ON_BACKGROUND,
  textSecondary: '#B3BCC8',
  inverseText: DARK_INVERSE_ON_SURFACE,
  inverseTextSecondary: withOpacity(DARK_INVERSE_ON_SURFACE, 0.5),

  // Border / placeholder — hairline white 10% (luminous refresh).
  border: 'rgba(255, 255, 255, 0.10)',
  placeholder: withOpacity(DARK_ON_SURFACE, 0.6),

  // Interactive state opacities
  stateLayerOpacity: 0.12,
  hoverStateOpacity: stateLayerOpacity.hover,
  pressedStateOpacity: stateLayerOpacity.pressed,
  draggedStateOpacity: stateLayerOpacity.dragged,
  focusStateOpacity: stateLayerOpacity.focus,

  // Menu — translucent obsidian surface (near-opaque so menu text stays
  // readable over scrolling content underneath).
  menuBackground: 'rgba(24, 28, 36, 0.92)',
  menuBackgroundDimmed: withOpacity(DARK_SURFACE, 0.9),
  menuBackgroundActive: withOpacity(DARK_PRIMARY, 0.08),
  menuSeparator: withOpacity(DARK_PRIMARY, 0.5),
  menuGroupSeparator: withOpacity('#FFFFFF', 0.08),
  menuText: DARK_ON_SURFACE,
  menuDangerText: DARK_ERROR,

  // Messages — author bubble uses the translucent surface.
  authorBubbleBackground: 'rgba(24, 28, 36, 0.75)',
  receivedMessageDocumentIcon: DARK_PRIMARY,
  sentMessageDocumentIcon: DARK_ON_SURFACE,
  userAvatarImageBackground: 'transparent',
  userAvatarNameColors: [
    DARK_PRIMARY,
    DARK_SECONDARY,
    DARK_TERTIARY,
    DARK_ERROR,
  ],
  searchBarBackground: 'rgba(24, 28, 36, 0.75)',

  // Thinking bubble
  thinkingBubbleBackground: '#211F1C',
  thinkingBubbleText: '#FFE5B4',
  thinkingBubbleBorder: 'rgba(255, 229, 180, 0.24)',
  thinkingBubbleShadow: '#FFE5B4',
  thinkingBubbleChevronBackground: 'rgba(255, 229, 180, 0.08)',
  thinkingBubbleChevronBorder: 'rgba(255, 229, 180, 0.20)',

  // Status bar
  bgStatusActive: '#22c55e',
  bgStatusIdle: '#4b5563',

  // Buttons
  btnPrimaryBg: '#29251F',
  btnPrimaryBorder: '#65553B',
  btnPrimaryText: '#FFE5B4',
  btnReadyBg: '#052e16',
  btnReadyBorder: '#166534',
  btnReadyText: '#6ee7b7',
  btnDownloadBg: '#0a1f17',
  btnDownloadBorder: '#143d2d',
  btnDownloadText: '#34d399',

  // Icons
  iconModelTypeText: '#93c5fd',
  iconModelTypeVision: '#c4b5fd',
  iconModelTypeAudio: '#fdba74',

  // Accent — peach pill background (dark binding from canonical Figma).
  accent: {
    peach: '#7A4A1F',
    // Progress-bar fill — dark binding mirrors the light token (same hue).
    greenStrong: '#7c8e8a',
  },

  // Luminous refresh (UI-polish spec Part 2) — warm champagne accent,
  // filament dividers, and the champagne hairline for active states.
  champagne: '#FFE5B4',
  divider: 'rgba(255, 255, 255, 0.08)',
  dividerChampagne: 'rgba(255, 229, 180, 0.12)',
  activeBorder: 'rgba(255, 229, 180, 0.45)',
};
