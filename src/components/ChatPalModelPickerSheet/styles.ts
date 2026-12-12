import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = ({theme}: {theme: Theme}) =>
  StyleSheet.create({
    sheetBackground: {
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      borderWidth: 1,
      borderColor: theme.colors.dividerChampagne,
    },
    sheetContainer: {
      backgroundColor: theme.colors.surface,
      flex: 1,
    },
    handle: {
      backgroundColor: theme.colors.champagne,
      width: 40,
      height: 4,
      borderRadius: 2,
    },
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 18,
    },
    headingCopy: {flex: 1},
    closeBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    title: {
      fontSize: 24,
      fontWeight: '600',
      color: theme.colors.onSurface,
    },
    subtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginTop: 4,
    },
    tabs: {
      flexDirection: 'row',
      marginHorizontal: 20,
      marginBottom: 16,
      padding: 5,
      gap: 4,
      borderRadius: 24,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.dividerChampagne,
    },
    tab: {
      flex: 1,
      minHeight: 44,
      paddingVertical: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 20,
    },
    activeTab: {backgroundColor: theme.colors.primaryContainer},
    tabText: {color: theme.colors.onSurface, fontSize: 14},
    activeTabText: {color: theme.colors.onPrimaryContainer, fontWeight: '600'},
    listItem: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 80,
      padding: 16,
      marginHorizontal: 20,
      marginBottom: 10,
      borderRadius: 22,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.dividerChampagne,
    },
    activeListItem: {borderColor: theme.colors.champagne, borderWidth: 1},
    itemContent: {
      flex: 1,
      marginLeft: 12,
      justifyContent: 'space-between',
    },
    palRowSelectable: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    itemTextContent: {
      flex: 1,
    },
    settingsButton: {
      minWidth: 48,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 4,
    },
    itemTitle: {
      fontSize: 16,
      color: theme.colors.onSurface,
      marginBottom: 4,
    },
    activeItemTitle: {
      color: theme.dark
        ? theme.colors.champagne
        : theme.colors.onTertiaryContainer,
    },
    itemSubtitle: {
      fontSize: 14,
      color: theme.colors.onSurfaceVariant,
    },
    activeItemSubtitle: {
      color: theme.colors.textSecondary,
    },
    scrollviewContainer: {
      paddingBottom: theme.spacing.default,
    },
    tabList: {
      flexGrow: 0,
    },
  });
