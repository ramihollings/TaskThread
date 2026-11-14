import {StyleSheet} from 'react-native';

import type {Theme} from '../../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      width: '100%',
      gap: theme.spacing.s,
    },
    cell: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 124,
      minHeight: 144,
    },
    chip: {
      flexGrow: 1,
      minHeight: 144,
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
      color: theme.dark ? theme.colors.champagne : theme.colors.onBackground,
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
