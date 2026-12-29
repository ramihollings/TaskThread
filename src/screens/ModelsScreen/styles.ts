import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {flex: 1, backgroundColor: theme.colors.background},
    listContainer: {paddingBottom: 40},
    inventoryHeader: {gap: 20, marginBottom: 16},
    hidden: {display: 'none'},
    readinessRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 18,
    },
    readinessCopy: {flex: 1, minWidth: 180, gap: 8},
    supporting: {color: theme.colors.textSecondary, lineHeight: 22},
    group: {padding: 6, borderRadius: 20, borderWidth: 1, marginTop: 8},
    sourceActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
    catalogChoice: {gap: 8, paddingVertical: 8},
    inventoryTitle: {paddingHorizontal: 4},
  });
