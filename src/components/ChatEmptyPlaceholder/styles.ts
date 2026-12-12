import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = ({theme}: {theme: Theme}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingTop: 12,
      gap: 12,
    },
    content: {
      width: '100%',
      maxWidth: 380,
    },
    title: {
      color: theme.colors.onSurface,
      textAlign: 'center',
      marginBottom: 12,
      ...theme.typography.headlineH1,
      fontSize: 24,
      lineHeight: 32,
    },
    description: {
      color: theme.colors.onSurfaceVariant,
      textAlign: 'center',
      ...theme.typography.bodyM,
      lineHeight: 24,
    },
    button: {
      minWidth: 200,
      borderRadius: 28,
    },
  });
