/** Pin the shared app palette, type and motion across both modes. */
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
    expect(darkColors.background).toBe('#0C1017');
    expect(darkColors.background).not.toBe('#000000');
  });

  it('surfaces use the same opaque navy', () => {
    expect(darkColors.surface).toBe('#17212D');
    expect(darkColors.secondaryDefault).toBe('#17212D');
    expect(darkColors.authorBubbleBackground).toBe('#17212D');
    expect(darkColors.searchBarBackground).toBe('#17212D');
  });

  it('surface-container variants keep a stable opaque tonal hierarchy', () => {
    expect(darkColors.surfaceContainerHighest).toBe('#303743');
    expect(darkColors.surfaceContainerHigh).toBe('#243342');
    expect(darkColors.surfaceContainer).toBe('#1E242E');
    expect(darkColors.surfaceContainerLow).toBe('#171D26');
    expect(darkColors.surfaceContainerLowest).toBe('#121820');
  });

  it('border is white at 42% for WCAG 2.2 non-text contrast', () => {
    expect(darkColors.border).toBe('rgba(255, 255, 255, 0.42)');
  });

  it('accent is pale mint', () => {
    expect(darkColors.champagne).toBe('#A7EEDC');
  });

  it('primary text is soft alabaster, secondary text muted slate', () => {
    expect(darkColors.text).toBe('#F3F6FB');
    expect(darkColors.onBackground).toBe('#F3F6FB');
    expect(darkColors.onSurface).toBe('#F3F6FB');
    expect(darkColors.textSecondary).toBe('#B5C4D6');
    expect(darkColors.onSurfaceVariant).toBe('#B5C4D6');
    // Primary and secondary text must remain distinguishable.
    expect(darkColors.text).not.toBe(darkColors.textSecondary);
  });

  it('filament dividers are 1px-subtle white / mint', () => {
    expect(darkColors.divider).toBe('rgba(255, 255, 255, 0.08)');
    expect(darkColors.dividerChampagne).toBe('rgba(128, 240, 209, 0.12)');
    expect(darkColors.mutedLight).toBe('rgba(255, 255, 255, 0.08)');
  });

  it('active states use a mint hairline border', () => {
    expect(darkColors.activeBorder).toBe('rgba(128, 240, 209, 0.45)');
  });

  it('menu background stays near-opaque for readability', () => {
    expect(darkColors.menuBackground).toBe('rgba(24, 28, 36, 0.92)');
  });
});

describe('daylight tokens', () => {
  it('pins the coordinated light palette', () => {
    expect(lightColors.background).toBe('#F5F9F8');
    expect(lightColors.surface).toBe('#FFFFFF');
    expect(lightColors.primary).toBe('#006B5D');
    expect(lightColors.onBackground).toBe('#1B2028');
    expect(lightColors.onSurface).toBe('#262B33');
    expect(lightColors.text).toBe('#1B2028');
    expect(lightColors.textSecondary).toBe('rgba(38, 43, 51, 0.72)');
    expect(lightColors.onSurfaceVariant).toBe('#5A626D');
    expect(lightColors.border).toBe('rgba(38, 43, 51, 0.54)');
    expect(lightColors.mutedLight).toBe('#e5e3e1');
    expect(lightColors.secondaryDefault).toBe('#E6F1EF');
    expect(lightColors.menuBackground).toBe('#FFFFFF');
    expect(lightColors.authorBubbleBackground).toBe('#f2f2f2');
    expect(lightColors.searchBarBackground).toBe('rgba(118, 118, 128, 0.12)');
    expect(lightColors.accent.peach).toBe('#FCE7CF');
  });

  it('resolveTokens still returns the right binding per mode', () => {
    expect(resolveTokens('light').colors.background).toBe('#F5F9F8');
    expect(resolveTokens('dark').colors.background).toBe('#0C1017');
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
    expect(darkTheme.colors.background).toBe('#0C1017');
    expect(darkTheme.colors.surface).toBe('#17212D');
    expect(darkTheme.colors.champagne).toBe('#A7EEDC');
    expect(darkTheme.colors.textSecondary).toBe('#B5C4D6');
    expect(darkTheme.colors.activeBorder).toBe('rgba(128, 240, 209, 0.45)');
  });

  it('lightTheme is unaffected', () => {
    expect(lightTheme.colors.background).toBe('#F5F9F8');
    expect(lightTheme.colors.surface).toBe('#FFFFFF');
    expect(lightTheme.colors.textSecondary).toBe('rgba(38, 43, 51, 0.72)');
  });
});
