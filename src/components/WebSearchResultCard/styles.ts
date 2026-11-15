import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';
export const styles = ({theme}: {theme: Theme}) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      marginVertical: 8,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
      backgroundColor: theme.colors.surface,
      minHeight: 72,
    },
    copy: {flex: 1, gap: 5},
    eyebrow: {
      fontSize: 9,
      lineHeight: 14,
      letterSpacing: 1,
      color: theme.colors.primary,
    },
    label: {
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.onSurface,
      flexShrink: 1,
    },
    count: {fontSize: 12, lineHeight: 18, color: theme.colors.onSurfaceVariant},
  });
export const sheetStyles = ({theme}: {theme: Theme}) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 20,
      paddingTop: 12,
      width: '100%',
      maxWidth: 860,
      alignSelf: 'center',
    },
    eyebrow: {
      fontSize: 10,
      lineHeight: 16,
      letterSpacing: 1.1,
      color: theme.colors.primary,
      marginBottom: 10,
    },
    subtitle: {
      fontSize: 24,
      lineHeight: 34,
      color: theme.colors.onSurface,
      marginBottom: 24,
      fontWeight: '500',
    },
    result: {
      padding: 20,
      marginBottom: 14,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
      backgroundColor: theme.colors.surface,
      gap: 10,
    },
    resultHeading: {flexDirection: 'row', alignItems: 'center', gap: 10},
    resultNumber: {
      fontSize: 12,
      lineHeight: 20,
      color: theme.colors.primary,
      fontWeight: '600',
    },
    sourceKind: {
      flex: 1,
      fontSize: 11,
      lineHeight: 18,
      color: theme.colors.onSurfaceVariant,
    },
    title: {
      fontSize: 18,
      lineHeight: 27,
      color: theme.colors.onSurface,
      fontWeight: '500',
    },
    url: {fontSize: 12, lineHeight: 20, color: theme.colors.primary},
    snippet: {
      fontSize: 14,
      lineHeight: 23,
      color: theme.colors.onSurfaceVariant,
    },
    empty: {
      fontSize: 15,
      lineHeight: 24,
      color: theme.colors.onSurfaceVariant,
      paddingVertical: 24,
    },
    bottomSpacer: {height: 32},
  });
