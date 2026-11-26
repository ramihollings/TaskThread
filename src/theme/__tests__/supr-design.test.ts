import {
  resolveSuprTheme,
  SUPR_BORDER_WIDTH,
  SUPR_COBALT_RAMP,
  SUPR_DARK_COLORS,
  SUPR_LIGHT_COLORS,
  SUPR_MOTION,
  SUPR_RADII,
  SUPR_SPACING,
} from '../suprTokens';
import {
  SUPR_BASE_MS,
  SUPR_FAST_MS,
  SUPR_SLOW_MS,
  SUPR_SPRING_GENTLE,
  SUPR_SPRING_SNAPPY,
  suprGentleLayout,
  suprPageLightEntering,
  suprSectionEntering,
} from '../transitions';

describe('Supr UI Design System Tokens & Light-Transition Physics', () => {
  it('pins canonical Dark (Black + Cobalt #1456F0) and Light semantic palettes', () => {
    expect(SUPR_DARK_COLORS.background).toBe('#000000');
    expect(SUPR_DARK_COLORS.surface).toBe('#0A0A0A');
    expect(SUPR_DARK_COLORS.surfaceRaised).toBe('#141414');
    expect(SUPR_DARK_COLORS.border).toBe('#262626');
    expect(SUPR_DARK_COLORS.borderStrong).toBe('#404040');
    expect(SUPR_DARK_COLORS.text).toBe('#FFFFFF');
    expect(SUPR_DARK_COLORS.textMuted).toBe('#A3A3A3');
    expect(SUPR_DARK_COLORS.brand).toBe('#1456F0');
    expect(SUPR_DARK_COLORS.brandHover).toBe('#1045C0');
    expect(SUPR_DARK_COLORS.track).toBe('#737373');
    expect(SUPR_COBALT_RAMP[500]).toBe('#1456F0');

    expect(SUPR_LIGHT_COLORS.background).toBe('#FFFFFF');
    expect(SUPR_LIGHT_COLORS.surface).toBe('#F5F5F5');
    expect(SUPR_LIGHT_COLORS.surfaceRaised).toBe('#FFFFFF');
    expect(SUPR_LIGHT_COLORS.border).toBe('#E5E5E5');
    expect(SUPR_LIGHT_COLORS.text).toBe('#000000');
    expect(SUPR_LIGHT_COLORS.textMuted).toBe('#525252');
    expect(SUPR_LIGHT_COLORS.brand).toBe('#1456F0');
    expect(SUPR_LIGHT_COLORS.brandHover).toBe('#1045C0');
    expect(SUPR_LIGHT_COLORS.track).toBe('#737373');
  });

  it('pins canonical 4pt spacing, radii, hairline border widths, and spring physics', () => {
    expect(SUPR_RADII).toEqual({
      sharp: 0,
      rounded: 8,
      extraRounded: 16,
      circular: 9999,
    });
    expect(SUPR_BORDER_WIDTH).toEqual({none: 0, thin: 1, fat: 2});
    expect(SUPR_SPACING[4]).toBe(16);
    expect(SUPR_MOTION.durationFast).toBe(120);
    expect(SUPR_MOTION.durationBase).toBe(200);
    expect(SUPR_MOTION.durationSlow).toBe(320);
    expect(SUPR_SPRING_GENTLE).toEqual({stiffness: 260, damping: 26});
    expect(SUPR_SPRING_SNAPPY).toEqual({stiffness: 400, damping: 30});
    expect(SUPR_FAST_MS).toBe(120);
    expect(SUPR_BASE_MS).toBe(200);
    expect(SUPR_SLOW_MS).toBe(320);
  });

  it('resolves dark and light themes cleanly and builds Reanimated light transitions', () => {
    expect(resolveSuprTheme('dark').colors.background).toBe('#000000');
    expect(resolveSuprTheme('light').colors.background).toBe('#FFFFFF');
    expect(typeof suprPageLightEntering.build).toBe('function');
    expect(typeof suprSectionEntering(2).build).toBe('function');
    expect(typeof suprGentleLayout.build).toBe('function');
  });
});
