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
      paddingHorizontal: 20,
      paddingBottom: 32,
      gap: 14,
      flexGrow: 1,
    },
    card: {
      marginVertical: 0,
    },
    listHeader: {gap: 16, marginBottom: 4},
    cardHeading: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    cardCopy: {flex: 1, minWidth: 140, gap: 8},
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
      flexWrap: 'wrap',
      gap: 8,
    },
    empty: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 32,
      paddingHorizontal: 24,
      gap: 12,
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
