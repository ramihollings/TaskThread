import {StyleSheet} from 'react-native';

import type {Theme} from '../../../../utils/types';

// Luminous refresh: the recommended (Balanced) card used the hardcoded
// Figma yellow/brown band (#F5DBBC / #A86C34 / #F8F1E2). It now uses the
// champagne tokens, resolved inside createStyles so both modes stay
// token-driven.

export const createStyles = (
  theme: Theme,
  selected: boolean,
  recommended: boolean,
) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.ml,
      borderRadius: theme.radius.l,
      // Luminous refresh: the SELECTED row — recommended or not — reads
      // as a champagne hairline, never a solid block. An unselected
      // recommended row keeps the surface bg + badge as its marker.
      borderWidth: theme.stroke.sm,
      borderColor: selected ? theme.colors.activeBorder : theme.colors.border,
      backgroundColor:
        selected || recommended
          ? theme.colors.surface
          : theme.colors.background,
      marginBottom: theme.spacing.s,
      // Card drop shadow — Figma "Subtle Shadow" 0/2/4 8% black.
      shadowColor: theme.colors.shadow,
      shadowOffset: {width: 0, height: 2},
      shadowOpacity: 0.08,
      shadowRadius: 2,
      elevation: 2,
    },
    radio: {
      // 16×16 ring, active variant: 1.5px yellow/highest-contrast
      // border + 8px inner dot. Default: 1px light-grey border.
      width: 16,
      height: 16,
      borderRadius: 16,
      borderWidth: selected ? 1.5 : 1,
      borderColor: selected ? theme.colors.activeBorder : theme.colors.border,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioDot: {
      width: 8,
      height: 8,
      borderRadius: 8,
      backgroundColor: theme.colors.activeBorder,
    },
    body: {
      flex: 1,
      gap: theme.spacing.xs,
    },
    titleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: theme.spacing.s,
    },
    title: {
      ...theme.typography.titleS,
      color: theme.colors.onBackground,
      flexShrink: 1,
    },
    subtitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    subtitle: {
      ...theme.typography.captionS,
      color: theme.colors.textSecondary,
      flexShrink: 1,
    },
    badge: {
      maxWidth: '100%',
      paddingHorizontal: theme.spacing.s,
      paddingVertical: theme.spacing.xxs,
      borderRadius: theme.radius.xs,
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.activeBorder,
      backgroundColor: 'transparent',
    },
    badgeText: {
      ...theme.typography.captionM,
      fontWeight: '500',
      color: theme.dark ? theme.colors.champagne : theme.colors.onBackground,
    },
  });
