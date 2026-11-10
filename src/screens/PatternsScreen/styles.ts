import {StyleSheet} from 'react-native';

import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    searchBar: {
      marginHorizontal: 16,
      marginTop: 12,
      marginBottom: 4,
      backgroundColor: theme.colors.surfaceVariant,
    },
    chipsContainer: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      gap: 8,
    },
    chip: {
      marginRight: 8,
    },
    listContainer: {
      paddingHorizontal: 12,
      paddingTop: 4,
      paddingBottom: 32,
    },
    row: {
      justifyContent: 'space-between',
    },
    cardWrapper: {
      flex: 1,
      margin: 4,
      maxWidth: '48%',
    },
    card: {
      flex: 1,
    },
    cardContent: {
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    cardTitle: {
      flex: 1,
      fontWeight: '600',
    },
    favoriteButton: {
      margin: -8,
      marginLeft: 0,
    },
    cardDescription: {
      color: theme.colors.onSurfaceVariant,
      marginTop: 4,
      minHeight: 48,
    },
    cardFooter: {
      flexDirection: 'row',
      marginTop: 8,
      gap: 6,
    },
    categoryChip: {
      backgroundColor: theme.colors.surfaceVariant,
    },
    freeChip: {
      backgroundColor: theme.colors.primaryContainer,
    },
    proChip: {
      backgroundColor: theme.colors.tertiaryContainer,
    },
    talentChip: {
      backgroundColor: theme.colors.surfaceVariant,
    },
    chipText: {
      fontSize: 11,
    },
    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 64,
      paddingHorizontal: 32,
    },
    emptyStateText: {
      fontSize: 16,
      color: theme.colors.onSurfaceVariant,
      textAlign: 'center',
      lineHeight: 24,
    },
    // ── detail sheet ──────────────────────────────────────────────
    sheetContent: {
      paddingHorizontal: 20,
      paddingBottom: 16,
    },
    sheetDescription: {
      color: theme.colors.onSurfaceVariant,
      marginBottom: 12,
      lineHeight: 22,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 12,
    },
    engineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.surfaceVariant,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 4,
    },
    engineInfo: {
      flex: 1,
      marginRight: 8,
    },
    engineLabel: {
      color: theme.colors.onSurfaceVariant,
    },
    inputLabel: {
      marginTop: 8,
      marginBottom: 6,
    },
    inputLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    attachmentRow: {
      marginBottom: 4,
    },
    sheetInput: {
      backgroundColor: theme.colors.surfaceVariant,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minHeight: 140,
      color: theme.colors.onSurface,
      fontSize: 15,
      lineHeight: 22,
    },
    actionButton: {
      flex: 1,
    },
  });
