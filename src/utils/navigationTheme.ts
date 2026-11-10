import {DefaultTheme, type Theme as NavigationTheme} from '@react-navigation/native';

import type {Theme} from './types';

/**
 * Luminous refresh: the navigator must not paint React Navigation's
 * default white card background behind the app's translucent dark
 * surfaces. Build the navigation theme from the same tokens every
 * screen uses — obsidian background/card in dark mode, champagne as
 * the navigation primary in dark mode. Light mode keeps the token
 * primary and the token (white) background.
 */
export const buildNavigationTheme = (theme: Theme): NavigationTheme => ({
  ...DefaultTheme,
  dark: theme.dark,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.dark ? theme.colors.champagne : theme.colors.primary,
    background: theme.colors.background,
    card: theme.colors.background,
    text: theme.colors.text,
    border: theme.colors.border,
    notification: theme.dark ? theme.colors.champagne : theme.colors.primary,
  },
});
