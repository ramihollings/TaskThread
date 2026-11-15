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
      paddingHorizontal: 0,
      paddingTop: 12,
      opacity: 0.8,
    },
    listContent: {
      paddingHorizontal: 20,
      paddingBottom: 32,
      gap: 16,
      flexGrow: 1,
    },
    cardHeading: {flexDirection: 'row', alignItems: 'center', gap: 8},
    cardCopy: {flex: 1, gap: 8},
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
      alignItems: 'center',
      paddingVertical: 40,
      gap: 16,
      paddingHorizontal: 24,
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
      height: 400,
      borderRadius: 20,
      backgroundColor: theme.colors.background,
    },
    detailActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingVertical: 4,
    },
    editor: {
      marginTop: 8,
      gap: 8,
      paddingHorizontal: 0,
    },
    editorActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    intervalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 0,
      paddingBottom: 12,
    },
    intervalLabel: {
      ...theme.typography.statusLabel,
      paddingHorizontal: 0,
      paddingTop: 8,
      color: theme.colors.textSecondary,
    },
  });
