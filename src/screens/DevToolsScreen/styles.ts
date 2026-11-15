import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    labIntro: {flexDirection: 'row', alignItems: 'center', gap: 16},
    labCopy: {flex: 1, color: theme.colors.textSecondary},
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollView: {
      flex: 1,
    },
    card: {
      marginHorizontal: 16,
      marginVertical: 8,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    title: {
      marginBottom: 16,
      color: theme.colors.onSurface,
    },
    description: {
      marginBottom: 16,
      color: theme.colors.onSurfaceVariant,
    },
    buttonContainer: {
      marginTop: 8,
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    button: {
      marginLeft: 8,
    },
    divider: {
      marginVertical: 16,
    },
    warningText: {
      color: theme.colors.error,
      marginBottom: 16,
    },
  });
