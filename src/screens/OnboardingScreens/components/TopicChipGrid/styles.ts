import {StyleSheet} from 'react-native';

import type {Theme} from '../../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      width: 362,
      gap: theme.spacing.s,
    },
    cell: {
      // Figma chips: 177×160 exactly. 362-width grid with 8px gap →
      // (362-8)/2 = 177 per cell.
      width: 177,
      height: 160,
    },
    chip: {
      flex: 1,
      borderRadius: theme.radius.s,
      backgroundColor: theme.colors.surface,
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.border,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.ml,
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.sm,
    },
    chipElse: {
      backgroundColor: 'transparent',
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.border,
    },
    chipSelected: {
      // Luminous refresh: the selected Thread/topic is a champagne
      // active-state hairline, not a flat grey fill.
      backgroundColor: theme.colors.surface,
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.activeBorder,
    },
    label: {
      ...theme.typography.titleS,
      color: theme.colors.onBackground,
      textAlign: 'center',
      width: '100%',
    },
    labelSelected: {
      // Champagne is the dark-mode active text; light keeps the previous
      // foreground (champagne #FFE5B4 is unreadable on a light surface).
      color: theme.dark
        ? theme.colors.champagne
        : theme.colors.onBackground,
    },
    description: {
      ...theme.typography.bodyS,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      width: '100%',
    },
    textBlock: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.xs,
      width: '100%',
    },
  });
