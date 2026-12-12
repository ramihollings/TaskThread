import {
  DefaultTheme,
  type Theme as NavigationTheme,
} from '@react-navigation/native';

import type {Theme} from './types';

/** Use the same opaque canvas and accent as the active screen. */
export const buildNavigationTheme = (theme: Theme): NavigationTheme => ({
  ...DefaultTheme,
  dark: theme.dark,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.primary,
    background: theme.colors.background,
    card: theme.colors.background,
    text: theme.colors.text,
    border: theme.colors.border,
    notification: theme.colors.primary,
  },
});
