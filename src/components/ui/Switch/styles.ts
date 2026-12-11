import {StyleSheet, type TextStyle, type ViewStyle} from 'react-native';

import type {Theme} from '../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flexDirection: 'row',
      alignItems: 'center',
    } as ViewStyle,
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: theme.spacing.xs,
    } as ViewStyle,
    textContainer: {
      flex: 1,
      marginRight: theme.spacing.m,
    } as ViewStyle,
    labelWithLeading: {
      flexDirection: 'row',
      alignItems: 'center',
    } as ViewStyle,
    leading: {
      marginRight: theme.spacing.s,
    } as ViewStyle,
    label: {
      color: theme.colors.onSurface,
    } as TextStyle,
    description: {
      color: theme.colors.onSurfaceVariant,
      marginTop: theme.spacing.xxs,
    } as TextStyle,
    disabledText: {
      opacity: 0.5,
    } as TextStyle,
  });
