import {StyleSheet} from 'react-native';
import type {Theme} from '../../utils/types';
export const overlayStyles = (_theme: Theme, topInset: number) =>
  StyleSheet.create({
    root: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      width: '100%',
      maxWidth: 1120,
      alignSelf: 'center',
    },
    floating: {
      position: 'absolute',
      top: topInset + 12,
      left: 16,
      right: 16,
      zIndex: 100,
    },
  });
export const bannerStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      borderRadius: 20,
      padding: 10,
      gap: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
      backgroundColor: theme.colors.surface,
    },
    mainRow: {flexDirection: 'row', alignItems: 'center', gap: 4},
    body: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 52,
    },
    content: {flex: 1, gap: 4},
    titleRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
    title: {
      flex: 1,
      fontSize: 13,
      lineHeight: 20,
      fontWeight: '600',
      color: theme.colors.onSurface,
    },
    eta: {fontSize: 11, lineHeight: 17, color: theme.colors.onSurfaceVariant},
    track: {
      height: 3,
      borderRadius: 2,
      overflow: 'hidden',
      backgroundColor: theme.colors.secondaryContainer,
    },
    fill: {height: 3, backgroundColor: theme.colors.primary},
    stop: {
      minWidth: 44,
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 8,
    },
    stopText: {fontSize: 12, lineHeight: 20, color: theme.colors.onSurface},
    dismiss: {
      width: 44,
      height: 48,
      justifyContent: 'center',
      alignItems: 'center',
    },
    badge: {
      paddingHorizontal: 6,
      borderRadius: 8,
      backgroundColor: theme.colors.secondaryContainer,
    },
    badgeText: {
      fontSize: 10,
      lineHeight: 18,
      color: theme.colors.onSecondaryContainer,
    },
  });
