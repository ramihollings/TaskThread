import {StyleSheet} from 'react-native';

import type {Theme} from '../../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      width: '100%',
      alignItems: 'center',
      gap: 16,
    },
    eyebrow: {
      ...theme.typography.sectionLabel,
      color: theme.colors.champagne,
      textAlign: 'center',
    },
    bodyWrap: {
      width: '100%',
      alignItems: 'center',
    },
  });
