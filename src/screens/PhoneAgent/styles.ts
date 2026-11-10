import {StyleSheet} from 'react-native';
import {EdgeInsets} from 'react-native-safe-area-context';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
      padding: theme.spacing.default,
      paddingBottom: theme.spacing.default + insets.bottom,
    },
    stubBox: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: theme.spacing.default * 2,
    },
    stubText: {
      marginTop: theme.spacing.default,
      textAlign: 'center',
      color: theme.colors.onSurfaceVariant,
    },
    inputRow: {
      marginBottom: theme.spacing.default,
    },
    goalInput: {
      backgroundColor: theme.colors.surface,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: theme.spacing.default,
      marginBottom: theme.spacing.default,
    },
    button: {
      flex: 1,
    },
    logScroll: {
      flex: 1,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.borders.default,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    logContent: {
      padding: theme.spacing.default,
    },
    logLine: {
      fontFamily: 'monospace',
      fontSize: 12,
      marginBottom: 4,
      color: theme.colors.onSurface,
    },
    questionCard: {
      backgroundColor: theme.colors.surfaceVariant,
      borderRadius: theme.borders.default,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: theme.spacing.default,
      marginBottom: theme.spacing.default,
    },
    questionTitle: {
      marginBottom: 4,
      color: theme.colors.onSurfaceVariant,
    },
    questionText: {
      marginBottom: theme.spacing.default,
      color: theme.colors.onSurface,
    },
    questionButtonRow: {
      flexDirection: 'row',
      gap: theme.spacing.default,
    },
    questionOptions: {
      gap: theme.spacing.default / 2,
    },
    questionOptionButton: {
      alignSelf: 'stretch',
    },
  });
