import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {paddingHorizontal: 20},
    listContainer: {paddingBottom: 40},
    inventoryHeader: {gap: 20, marginBottom: 16},
    readinessRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 18,
    },
    readinessCopy: {flex: 1, minWidth: 180, gap: 8},
    supporting: {color: theme.colors.textSecondary, lineHeight: 22},
    eyebrow: {color: theme.colors.primary, letterSpacing: 1.2},
    inventoryStats: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
      paddingTop: 16,
    },
    stat: {flex: 1, minWidth: 90, gap: 4},
    sourceActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
    catalogChoice: {gap: 8, paddingVertical: 8},
    inventoryTitle: {paddingHorizontal: 4},
  });
