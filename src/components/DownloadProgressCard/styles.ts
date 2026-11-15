import {StyleSheet} from 'react-native';
import type {Theme} from '../../utils/types';
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
      padding: 18,
      gap: 16,
    },
    headerRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
    titleBlock: {flex: 1, gap: 4},
    title: {
      fontSize: 16,
      lineHeight: 24,
      fontWeight: '500',
      color: theme.colors.onSurface,
    },
    size: {fontSize: 12, lineHeight: 18, color: theme.colors.onSurfaceVariant},
    percentage: {
      fontSize: 22,
      lineHeight: 30,
      fontWeight: '500',
      color: theme.colors.primary,
    },
    track: {
      height: 5,
      borderRadius: 3,
      backgroundColor: theme.colors.secondaryContainer,
      overflow: 'hidden',
    },
    fill: {height: 5, borderRadius: 3, backgroundColor: theme.colors.primary},
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 12,
    },
    captionBlock: {flex: 1, minWidth: 120, gap: 4},
    bytes: {fontSize: 12, lineHeight: 19, color: theme.colors.onSurfaceVariant},
    eta: {fontSize: 12, lineHeight: 19, color: theme.colors.onSurfaceVariant},
    stopBtn: {
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 16,
      paddingHorizontal: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
    },
    stopText: {fontSize: 14, lineHeight: 22, color: theme.colors.onSurface},
  });
