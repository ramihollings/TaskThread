import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createSpacesStyles = (theme: Theme) =>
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
    meta: {
      marginTop: 4,
      color: theme.colors.textSecondary,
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
    loading: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    webview: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    detailActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    editor: {
      marginTop: 8,
      gap: 8,
      paddingHorizontal: 16,
    },
    editorActions: {
      flexDirection: 'row',
      gap: 8,
    },
    intervalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    intervalLabel: {
      ...theme.typography.statusLabel,
      paddingHorizontal: 16,
      paddingTop: 8,
      color: theme.colors.textSecondary,
    },
  });
