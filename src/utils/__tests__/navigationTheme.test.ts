/**
 * Tests for buildNavigationTheme — the luminous theme pass's systemic
 * fix: the React Navigation container must not paint its default white
 * card background behind the app's translucent dark surfaces.
 */
import {buildNavigationTheme} from '../navigationTheme';
import {buildTheme} from '../theme';

describe('buildNavigationTheme', () => {
  it('dark mode: obsidian background/card, mint primary', () => {
    const theme = buildTheme({mode: 'dark', language: 'en'});
    const nav = buildNavigationTheme(theme);
    expect(nav.dark).toBe(true);
    expect(nav.colors.background).toBe('#0C1017');
    expect(nav.colors.card).toBe('#0C1017');
    expect(nav.colors.primary).toBe('#80F0D1');
    expect(nav.colors.notification).toBe('#80F0D1');
    expect(nav.colors.text).toBe('#F3F6FB');
    expect(nav.colors.border).toBe('rgba(255, 255, 255, 0.42)');
  });

  it('light mode: token primary and token (white) background', () => {
    const theme = buildTheme({mode: 'light', language: 'en'});
    const nav = buildNavigationTheme(theme);
    expect(nav.dark).toBe(false);
    expect(nav.colors.background).toBe('#F5F9F8');
    expect(nav.colors.card).toBe('#F5F9F8');
    expect(nav.colors.primary).toBe('#006B5D');
    expect(nav.colors.notification).toBe('#006B5D');
  });
});
