/**
 * WCAG 2.2 Level AA contrast regression tests for theme color tokens.
 *
 * Verifies:
 *   - SC 1.4.3 Contrast (Minimum): >= 4.5:1 for normal text pairs
 *   - SC 1.4.11 Non-text Contrast: >= 3.0:1 for UI control borders,
 *     outlines, and status indicators across surface, background, and
 *     surfaceVariant
 *   - Alpha compositing for translucent tokens (rgba / opacity) over
 *     backing surfaces
 *   - Legacy 6-digit hex constraint on `lightColors.outline`
 */
import {lightColors, darkColors} from '../colors';
import {lightTheme, darkTheme} from '../../../utils/theme';

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const WCAG_TEXT_AA = 4.5;
const WCAG_NON_TEXT_AA = 3.0;

/**
 * Parses hex (#RGB, #RRGGBB, #RRGGBBAA) or rgb()/rgba() strings into RGBA.
 */
function parseColor(color: string): RGBA {
  const trimmed = color.trim();

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    if (hex.length === 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: 1,
      };
    }
    if (hex.length === 8) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: parseInt(hex.slice(6, 8), 16) / 255,
      };
    }
    throw new Error(`Unsupported hex color format: "${color}"`);
  }

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)$/i,
  );
  if (rgbaMatch) {
    return {
      r: Number(rgbaMatch[1]),
      g: Number(rgbaMatch[2]),
      b: Number(rgbaMatch[3]),
      a: rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1,
    };
  }

  throw new Error(`Unsupported color format: "${color}"`);
}

/**
 * Porter-Duff source-over alpha compositing of `fg` over opaque `bg`.
 */
function compositeOver(fg: RGBA, bg: RGBA): RGBA {
  const alpha = fg.a;
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
    a: 1,
  };
}

/**
 * Resolves a potentially semi-transparent surface against the opaque canvas
 * background so subsequent foreground compositing operates on an opaque base.
 */
function resolveOpaqueSurface(surface: string, canvasBackground: string): RGBA {
  const bg = parseColor(canvasBackground);
  const surf = parseColor(surface);
  return surf.a < 1 ? compositeOver(surf, bg) : surf;
}

/**
 * Computes WCAG 2.2 relative luminance for an opaque sRGB color.
 */
function relativeLuminance(color: RGBA): number {
  const linearize = (channel: number): number => {
    const sRGB = channel / 255;
    return sRGB <= 0.04045
      ? sRGB / 12.92
      : Math.pow((sRGB + 0.055) / 1.055, 2.4);
  };
  const r = linearize(color.r);
  const g = linearize(color.g);
  const b = linearize(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.2 contrast ratio between foreground (with optional extra
 * opacity multiplier, e.g. React Native `style.opacity`) and a backing surface
 * over an opaque canvas background.
 */
function contrastRatio(
  foreground: string,
  background: string,
  canvasBackground: string,
  extraOpacity: number = 1,
): number {
  const resolvedBg = resolveOpaqueSurface(background, canvasBackground);
  const parsedFg = parseColor(foreground);
  const effectiveFg: RGBA = {
    ...parsedFg,
    a: parsedFg.a * extraOpacity,
  };
  const compositedFg =
    effectiveFg.a < 1 ? compositeOver(effectiveFg, resolvedBg) : effectiveFg;

  const l1 = relativeLuminance(compositedFg);
  const l2 = relativeLuminance(resolvedBg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG 2.2 AA theme token contrast', () => {
  describe('color format invariants', () => {
    it('lightColors.outline is a 6-digit hex for legacy alpha-suffix concatenation', () => {
      expect(lightColors.outline).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });

    it('darkColors.error remains #FF653F', () => {
      expect(darkColors.error).toBe('#FF653F');
    });
  });

  describe('light mode — WCAG 2.2 SC 1.4.3 text contrast (>= 4.5:1)', () => {
    const canvas = lightColors.background;

    const textPairs: Array<[string, string, string]> = [
      ['onError on error', lightColors.onError, lightColors.error],
      ['error on surface', lightColors.error, lightColors.surface],
      ['error on background', lightColors.error, lightColors.background],
      [
        'menuDangerText on menuBackground',
        lightColors.menuDangerText,
        lightColors.menuBackground,
      ],
      [
        'inverseOnSurface on inverseSurface',
        lightColors.inverseOnSurface,
        lightColors.inverseSurface,
      ],
      [
        'inverseSurface on surface',
        lightColors.inverseSurface,
        lightColors.surface,
      ],
      [
        'onBackground on background',
        lightColors.onBackground,
        lightColors.background,
      ],
      ['onSurface on surface', lightColors.onSurface, lightColors.surface],
      [
        'onSurface on background',
        lightColors.onSurface,
        lightColors.background,
      ],
      [
        'onSurfaceVariant on surface',
        lightColors.onSurfaceVariant,
        lightColors.surface,
      ],
      [
        'onSurfaceVariant on background',
        lightColors.onSurfaceVariant,
        lightColors.background,
      ],
      ['text on surface', lightColors.text, lightColors.surface],
      ['text on background', lightColors.text, lightColors.background],
      [
        'textSecondary on surface',
        lightColors.textSecondary,
        lightColors.surface,
      ],
      [
        'textSecondary on background',
        lightColors.textSecondary,
        lightColors.background,
      ],
      ['placeholder on surface', lightColors.placeholder, lightColors.surface],
      [
        'menuText on menuBackground',
        lightColors.menuText,
        lightColors.menuBackground,
      ],
      ['onPrimary on primary', lightColors.onPrimary, lightColors.primary],
      [
        'onPrimaryContainer on primaryContainer',
        lightColors.onPrimaryContainer,
        lightColors.primaryContainer,
      ],
      [
        'onSecondary on secondary',
        lightColors.onSecondary,
        lightColors.secondary,
      ],
      [
        'onSecondaryContainer on secondaryContainer',
        lightColors.onSecondaryContainer,
        lightColors.secondaryContainer,
      ],
      [
        'onTertiaryContainer on tertiaryContainer',
        lightColors.onTertiaryContainer,
        lightColors.tertiaryContainer,
      ],
      [
        'onErrorContainer on errorContainer',
        lightColors.onErrorContainer,
        lightColors.errorContainer,
      ],
      [
        'thinkingBubbleText on thinkingBubbleBackground',
        lightColors.thinkingBubbleText,
        lightColors.thinkingBubbleBackground,
      ],
      [
        'btnPrimaryText on btnPrimaryBg',
        lightColors.btnPrimaryText,
        lightColors.btnPrimaryBg,
      ],
      [
        'btnReadyText on btnReadyBg',
        lightColors.btnReadyText,
        lightColors.btnReadyBg,
      ],
      [
        'btnDownloadText on btnDownloadBg',
        lightColors.btnDownloadText,
        lightColors.btnDownloadBg,
      ],
    ];

    it.each(textPairs)('%s meets >= 4.5:1', (_label, fg, bg) => {
      const ratio = contrastRatio(fg, bg, canvas);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_TEXT_AA);
    });

    it('dateDividerTextStyle on background meets >= 4.5:1', () => {
      const {color, opacity} = lightTheme.fonts.dateDividerTextStyle;
      expect(typeof color).toBe('string');
      const ratio = contrastRatio(
        color as string,
        lightColors.background,
        canvas,
        typeof opacity === 'number' ? opacity : 1,
      );
      expect(ratio).toBeGreaterThanOrEqual(WCAG_TEXT_AA);
    });
  });

  describe('dark mode — WCAG 2.2 SC 1.4.3 text contrast (>= 4.5:1)', () => {
    const canvas = darkColors.background;

    const textPairs: Array<[string, string, string]> = [
      ['onError on error', darkColors.onError, darkColors.error],
      ['error on surface', darkColors.error, darkColors.surface],
      ['error on background', darkColors.error, darkColors.background],
      [
        'menuDangerText on menuBackground',
        darkColors.menuDangerText,
        darkColors.menuBackground,
      ],
      [
        'inverseOnSurface on inverseSurface',
        darkColors.inverseOnSurface,
        darkColors.inverseSurface,
      ],
      [
        'onBackground on background',
        darkColors.onBackground,
        darkColors.background,
      ],
      ['onSurface on surface', darkColors.onSurface, darkColors.surface],
      ['onSurface on background', darkColors.onSurface, darkColors.background],
      [
        'onSurfaceVariant on surface',
        darkColors.onSurfaceVariant,
        darkColors.surface,
      ],
      [
        'onSurfaceVariant on background',
        darkColors.onSurfaceVariant,
        darkColors.background,
      ],
      ['text on surface', darkColors.text, darkColors.surface],
      ['text on background', darkColors.text, darkColors.background],
      [
        'textSecondary on surface',
        darkColors.textSecondary,
        darkColors.surface,
      ],
      [
        'textSecondary on background',
        darkColors.textSecondary,
        darkColors.background,
      ],
      ['placeholder on surface', darkColors.placeholder, darkColors.surface],
      [
        'menuText on menuBackground',
        darkColors.menuText,
        darkColors.menuBackground,
      ],
      ['onPrimary on primary', darkColors.onPrimary, darkColors.primary],
      [
        'onPrimaryContainer on primaryContainer',
        darkColors.onPrimaryContainer,
        darkColors.primaryContainer,
      ],
      [
        'onSecondary on secondary',
        darkColors.onSecondary,
        darkColors.secondary,
      ],
      [
        'onSecondaryContainer on secondaryContainer',
        darkColors.onSecondaryContainer,
        darkColors.secondaryContainer,
      ],
      [
        'onTertiaryContainer on tertiaryContainer',
        darkColors.onTertiaryContainer,
        darkColors.tertiaryContainer,
      ],
      [
        'onErrorContainer on errorContainer',
        darkColors.onErrorContainer,
        darkColors.errorContainer,
      ],
      [
        'thinkingBubbleText on thinkingBubbleBackground',
        darkColors.thinkingBubbleText,
        darkColors.thinkingBubbleBackground,
      ],
      [
        'btnPrimaryText on btnPrimaryBg',
        darkColors.btnPrimaryText,
        darkColors.btnPrimaryBg,
      ],
      [
        'btnReadyText on btnReadyBg',
        darkColors.btnReadyText,
        darkColors.btnReadyBg,
      ],
      [
        'btnDownloadText on btnDownloadBg',
        darkColors.btnDownloadText,
        darkColors.btnDownloadBg,
      ],
    ];

    it.each(textPairs)('%s meets >= 4.5:1', (_label, fg, bg) => {
      const ratio = contrastRatio(fg, bg, canvas);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_TEXT_AA);
    });

    it('dateDividerTextStyle on background meets >= 4.5:1', () => {
      const {color, opacity} = darkTheme.fonts.dateDividerTextStyle;
      expect(typeof color).toBe('string');
      const ratio = contrastRatio(
        color as string,
        darkColors.background,
        canvas,
        typeof opacity === 'number' ? opacity : 1,
      );
      expect(ratio).toBeGreaterThanOrEqual(WCAG_TEXT_AA);
    });
  });

  describe('light mode — WCAG 2.2 SC 1.4.11 non-text contrast (>= 3.0:1)', () => {
    const canvas = lightColors.background;
    const surfaces: Array<[string, string]> = [
      ['surface', lightColors.surface],
      ['background', lightColors.background],
      ['surfaceVariant', lightColors.surfaceVariant],
    ];
    const controls: Array<[string, string]> = [
      ['outline', lightColors.outline],
      ['border', lightColors.border],
      ['activeBorder', lightColors.activeBorder],
      ['bgStatusActive', lightColors.bgStatusActive],
      ['bgStatusIdle', lightColors.bgStatusIdle],
    ];

    const pairs = controls.flatMap(([ctrlName, ctrlColor]) =>
      surfaces.map(
        ([surfName, surfColor]) =>
          [`${ctrlName} on ${surfName}`, ctrlColor, surfColor] as [
            string,
            string,
            string,
          ],
      ),
    );

    it.each(pairs)('%s meets >= 3.0:1', (_label, fg, bg) => {
      const ratio = contrastRatio(fg, bg, canvas);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_NON_TEXT_AA);
    });
  });

  describe('dark mode — WCAG 2.2 SC 1.4.11 non-text contrast (>= 3.0:1)', () => {
    const canvas = darkColors.background;
    const surfaces: Array<[string, string]> = [
      ['surface', darkColors.surface],
      ['background', darkColors.background],
      ['surfaceVariant', darkColors.surfaceVariant],
    ];
    const allSurfaceControls: Array<[string, string]> = [
      ['border', darkColors.border],
      ['activeBorder', darkColors.activeBorder],
      ['bgStatusActive', darkColors.bgStatusActive],
      ['bgStatusIdle', darkColors.bgStatusIdle],
    ];

    const pairs: Array<[string, string, string]> = [
      ['outline on surface', darkColors.outline, darkColors.surface],
      ['outline on background', darkColors.outline, darkColors.background],
      ...allSurfaceControls.flatMap(([ctrlName, ctrlColor]) =>
        surfaces.map(
          ([surfName, surfColor]) =>
            [`${ctrlName} on ${surfName}`, ctrlColor, surfColor] as [
              string,
              string,
              string,
            ],
        ),
      ),
    ];

    it.each(pairs)('%s meets >= 3.0:1', (_label, fg, bg) => {
      const ratio = contrastRatio(fg, bg, canvas);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_NON_TEXT_AA);
    });
  });
});
