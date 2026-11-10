/**
 * Luminous UI-polish tests (spec Part 2, workstream 5b).
 *
 * Pins the dark-token refresh (obsidian background, translucent surfaces,
 * hairline borders, champagne accent, alabaster/slate text, filament
 * dividers, champagne active states), the open letter-spacing label
 * styles, the shared fade/scale transition presets — and, just as
 * importantly, that the LIGHT token set is byte-for-byte unchanged.
 */
import {CardStyleInterpolators, TransitionSpecs} from '@react-navigation/stack';

import {darkColors, lightColors, resolveTokens} from '../tokens';
import {typography, resolveTypographyForLocale} from '../tokens';
import {darkTheme, lightTheme} from '../../utils/theme';
import {
  FADE_IN_DURATION_MS,
  SPRING_DAMPING,
  SPRING_STIFFNESS,
  fadeInEntering,
  springLayout,
  stackFadeScaleTransition,
} from '../transitions';

describe('luminous dark tokens', () => {
  it('background is deep obsidian, not pure black', () => {
    expect(darkColors.background).toBe('#0A0C10');
    expect(darkColors.background).not.toBe('#000000');
  });

  it('surfaces are translucent dark', () => {
    expect(darkColors.surface).toBe('rgba(24, 28, 36, 0.75)');
    expect(darkColors.secondaryDefault).toBe('rgba(24, 28, 36, 0.75)');
    expect(darkColors.authorBubbleBackground).toBe('rgba(24, 28, 36, 0.75)');
    expect(darkColors.searchBarBackground).toBe('rgba(24, 28, 36, 0.75)');
  });

  it('surface-container variants derive from the translucent surface', () => {
    expect(darkColors.surfaceContainerHighest).toBe('rgba(24, 28, 36, 0.22)');
    expect(darkColors.surfaceContainerHigh).toBe('rgba(24, 28, 36, 0.16)');
    expect(darkColors.surfaceContainer).toBe('rgba(24, 28, 36, 0.12)');
    expect(darkColors.surfaceContainerLow).toBe('rgba(24, 28, 36, 0.08)');
    expect(darkColors.surfaceContainerLowest).toBe('rgba(24, 28, 36, 0.04)');
  });

  it('hairline border is white at 10%', () => {
    expect(darkColors.border).toBe('rgba(255, 255, 255, 0.10)');
  });

  it('accent is warm champagne', () => {
    expect(darkColors.champagne).toBe('#FFE5B4');
  });

  it('primary text is soft alabaster, secondary text muted slate', () => {
    expect(darkColors.text).toBe('#F4F4F6');
    expect(darkColors.onBackground).toBe('#F4F4F6');
    expect(darkColors.onSurface).toBe('#F4F4F6');
    expect(darkColors.textSecondary).toBe('#8A94A6');
    expect(darkColors.onSurfaceVariant).toBe('#8A94A6');
    // Primary and secondary text must remain distinguishable.
    expect(darkColors.text).not.toBe(darkColors.textSecondary);
  });

  it('filament dividers are 1px-subtle white / champagne', () => {
    expect(darkColors.divider).toBe('rgba(255, 255, 255, 0.08)');
    expect(darkColors.dividerChampagne).toBe('rgba(255, 229, 180, 0.12)');
    expect(darkColors.mutedLight).toBe('rgba(255, 255, 255, 0.08)');
  });

  it('active states use a champagne hairline border', () => {
    expect(darkColors.activeBorder).toBe('rgba(255, 229, 180, 0.45)');
  });

  it('menu background stays near-opaque for readability', () => {
    expect(darkColors.menuBackground).toBe('rgba(24, 28, 36, 0.92)');
  });
});

describe('light tokens unchanged', () => {
  it('pins the pre-existing light values', () => {
    expect(lightColors.background).toBe('#ffffff');
    expect(lightColors.surface).toBe('#F9FAFB');
    expect(lightColors.primary).toBe('#333333');
    expect(lightColors.onBackground).toBe('#111111');
    expect(lightColors.onSurface).toBe('#333333');
    expect(lightColors.text).toBe('#111111');
    expect(lightColors.textSecondary).toBe('rgba(51, 51, 51, 0.5)');
    expect(lightColors.onSurfaceVariant).toBe('#646466');
    expect(lightColors.border).toBe('rgba(51, 51, 51, 0.05)');
    expect(lightColors.mutedLight).toBe('#e5e3e1');
    expect(lightColors.secondaryDefault).toBe('#f3f2f2');
    expect(lightColors.menuBackground).toBe('#F9FAFB');
    expect(lightColors.authorBubbleBackground).toBe('#f2f2f2');
    expect(lightColors.searchBarBackground).toBe('rgba(118, 118, 128, 0.12)');
    expect(lightColors.accent.peach).toBe('#FCE7CF');
  });

  it('resolveTokens still returns the right binding per mode', () => {
    expect(resolveTokens('light').colors.background).toBe('#ffffff');
    expect(resolveTokens('dark').colors.background).toBe('#0A0C10');
  });
});

describe('luminous typography', () => {
  it('sectionLabel is small, uppercase, letterSpacing 1.2', () => {
    expect(typography.sectionLabel).toMatchObject({
      fontSize: 11,
      fontWeight: '500',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    });
  });

  it('statusLabel is small, uppercase, letterSpacing 0.6', () => {
    expect(typography.statusLabel).toMatchObject({
      fontSize: 12,
      fontWeight: '500',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    });
  });

  it('letter-spacing stays in the spec range 0.6–1.2', () => {
    for (const style of [typography.sectionLabel, typography.statusLabel]) {
      expect(style.letterSpacing).toBeGreaterThanOrEqual(0.6);
      expect(style.letterSpacing).toBeLessThanOrEqual(1.2);
    }
  });

  it('existing styles gain no letter-spacing', () => {
    expect(typography.bodyM.letterSpacing).toBeUndefined();
    expect(typography.uiS.letterSpacing).toBeUndefined();
    expect(typography.captionS.letterSpacing).toBeUndefined();
  });

  it('label styles survive locale resolution unchanged', () => {
    const resolved = resolveTypographyForLocale('ru');
    expect(resolved.sectionLabel.letterSpacing).toBe(1.2);
    expect(resolved.sectionLabel.textTransform).toBe('uppercase');
    expect(resolved.statusLabel.letterSpacing).toBe(0.6);
  });
});

describe('fade/scale transitions', () => {
  it('uses the spec-literal motion constants', () => {
    expect(FADE_IN_DURATION_MS).toBe(350);
    expect(SPRING_DAMPING).toBe(18);
    expect(SPRING_STIFFNESS).toBe(120);
  });

  it('stack preset is fade-from-center, not the Android default', () => {
    expect(stackFadeScaleTransition.cardStyleInterpolator).toBe(
      CardStyleInterpolators.forFadeFromCenter,
    );
    expect(stackFadeScaleTransition.cardStyleInterpolator).not.toBe(
      CardStyleInterpolators.forFadeFromBottomAndroid,
    );
  });

  it('stack preset drives open/close with the scale-from-center spec', () => {
    expect(stackFadeScaleTransition.transitionSpec.open).toBe(
      TransitionSpecs.ScaleFromCenterAndroidSpec,
    );
    expect(stackFadeScaleTransition.transitionSpec.close).toBe(
      TransitionSpecs.ScaleFromCenterAndroidSpec,
    );
  });

  it('entering + layout presets are buildable Reanimated animations', () => {
    expect(typeof fadeInEntering.build).toBe('function');
    expect(typeof fadeInEntering.build()).toBe('function');
    expect(typeof springLayout.build).toBe('function');
    expect(typeof springLayout.build()).toBe('function');
  });
});

describe('built themes propagate the polish', () => {
  it('darkTheme carries the obsidian + translucent surface', () => {
    expect(darkTheme.colors.background).toBe('#0A0C10');
    expect(darkTheme.colors.surface).toBe('rgba(24, 28, 36, 0.75)');
    expect(darkTheme.colors.champagne).toBe('#FFE5B4');
    expect(darkTheme.colors.textSecondary).toBe('#8A94A6');
    expect(darkTheme.colors.activeBorder).toBe('rgba(255, 229, 180, 0.45)');
  });

  it('lightTheme is unaffected', () => {
    expect(lightTheme.colors.background).toBe('#ffffff');
    expect(lightTheme.colors.surface).toBe('#F9FAFB');
    expect(lightTheme.colors.textSecondary).toBe('rgba(51, 51, 51, 0.5)');
  });
});
