/**
 * Tests for buildNavigationTheme — the luminous theme pass's systemic
 * fix: the React Navigation container must not paint its default white
 * card background behind the app's translucent dark surfaces.
 */
import {buildNavigationTheme} from '../navigationTheme';
import {buildTheme} from '../theme';

describe('buildNavigationTheme', () => {
  it('dark mode: obsidian background/card, champagne primary', () => {
    const theme = buildTheme({mode: 'dark', language: 'en'});
    const nav = buildNavigationTheme(theme);
    expect(nav.dark).toBe(true);
    expect(nav.colors.background).toBe('#0A0C10');
    expect(nav.colors.card).toBe('#0A0C10');
    expect(nav.colors.primary).toBe('#FFE5B4');
    expect(nav.colors.notification).toBe('#FFE5B4');
    expect(nav.colors.text).toBe('#F4F4F6');
    expect(nav.colors.border).toBe('rgba(255, 255, 255, 0.10)');
  });

  it('light mode: token primary and token (white) background', () => {
    const theme = buildTheme({mode: 'light', language: 'en'});
    const nav = buildNavigationTheme(theme);
    expect(nav.dark).toBe(false);
    expect(nav.colors.background).toBe('#ffffff');
    expect(nav.colors.card).toBe('#ffffff');
    expect(nav.colors.primary).toBe('#333333');
    expect(nav.colors.notification).toBe('#333333');
  });
});
