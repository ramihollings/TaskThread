import {StyleSheet} from 'react-native';

import type {Theme} from '../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    header: {
      width: '100%',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.m,
    },
    palBody: {
      ...theme.typography.bodyS,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      width: '100%',
    },
    subtitle: {
      ...theme.typography.bodyS,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: theme.spacing.ml,
      marginBottom: theme.spacing.s,
    },
    options: {
      width: '100%',
      alignSelf: 'center',
    },
  });
