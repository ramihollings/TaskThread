import {StyleSheet} from 'react-native';

import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {paddingHorizontal: 20},
    listHeader: {gap: 16, marginBottom: 18},
    introRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 16,
    },
    introCopy: {flex: 1, minWidth: 180, gap: 8},
    count: {color: theme.colors.textSecondary, paddingHorizontal: 4},
    searchBar: {backgroundColor: theme.colors.surfaceVariant, borderRadius: 18},
    chipsContainer: {paddingVertical: 8, gap: 8},
    chip: {marginRight: 8},
    listContainer: {paddingBottom: 36},
    cardWrapper: {
      width: '100%',
      marginBottom: 14,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 22,
    },
    cardContent: {padding: 20, gap: 8},
    taskLabel: {
      ...theme.fonts.labelSmall,
      color: theme.colors.primary,
      letterSpacing: 1,
    },
    openLabel: {
      ...theme.fonts.labelMedium,
      color: theme.colors.primary,
      marginLeft: 'auto',
      alignSelf: 'center',
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    cardTitle: {flex: 1, fontWeight: '600'},
    favoriteButton: {
      margin: -8,
      marginLeft: 0,
    },
    cardDescription: {
      color: theme.colors.onSurfaceVariant,
      marginTop: 4,
      lineHeight: 22,
    },
    cardFooter: {
      flexDirection: 'row',
      flexWrap: 'wrap',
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
      padding: 20,
      paddingBottom: 32,
      gap: 18,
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
      flexWrap: 'wrap',
      gap: 8,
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
      minWidth: 130,
      marginRight: 8,
    },
    engineLabel: {
      color: theme.colors.onSurfaceVariant,
    },
    inputLabel: {
      flex: 1,
      minWidth: 130,
      marginTop: 8,
      marginBottom: 6,
    },
    inputLabelRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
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
