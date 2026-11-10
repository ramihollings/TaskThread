import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createMemoriesStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    container: {
      flex: 1,
    },
    intro: {
      paddingHorizontal: 16,
      paddingTop: 12,
      opacity: 0.8,
    },
    listContent: {
      paddingVertical: 8,
      paddingBottom: 96,
    },
    card: {
      marginHorizontal: 16,
      marginVertical: 8,
    },
    kindLabel: {
      ...theme.typography.statusLabel,
      color: theme.colors.textSecondary,
    },
    content: {
      marginTop: 4,
    },
    links: {
      marginTop: 4,
      color: theme.colors.textSecondary,
    },
    editor: {
      marginTop: 8,
      gap: 8,
    },
    editorActions: {
      flexDirection: 'row',
      gap: 8,
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
    },
    emptySub: {
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 8,
    },
    fabAdd: {
      position: 'absolute',
      right: 16,
      bottom: 88,
    },
    loading: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
