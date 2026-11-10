import {StyleSheet} from 'react-native';

import type {Theme} from '../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      // Luminous refresh: the splash is a full-screen brand moment on
      // obsidian, not the muted Figma canvas.
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filament: {
      width: 48,
      height: 1,
      marginTop: theme.spacing.xl,
      backgroundColor: theme.colors.dividerChampagne,
    },
  });
