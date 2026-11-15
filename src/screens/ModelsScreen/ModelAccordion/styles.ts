import {StyleSheet} from 'react-native';
import {Theme} from '../../../utils';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    accordion: {
      minHeight: 64,
      marginBottom: 14,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    accordionTitle: {
      fontSize: 18,
      fontWeight: '600',
    },
    accordionDescription: {
      fontSize: 12,
      paddingBottom: 10,
    },
  });
