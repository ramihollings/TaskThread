import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {paddingHorizontal: 20},
    listContainer: {paddingBottom: 36, gap: 14},
    listHeader: {gap: 16, marginBottom: 4},
    identityRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 18,
    },
    identityCopy: {flex: 1, minWidth: 180, gap: 8},
    supporting: {color: theme.colors.textSecondary, lineHeight: 22},
    search: {backgroundColor: theme.colors.surfaceVariant, borderRadius: 18},
    resultCount: {color: theme.colors.textSecondary, paddingHorizontal: 4},
    emptyState: {padding: 28, gap: 12, alignItems: 'center'},
    emptyStateText: {
      color: theme.colors.textSecondary,
      textAlign: 'center',
      lineHeight: 22,
    },
  });
