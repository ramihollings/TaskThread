import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {flex: 1, backgroundColor: theme.colors.background},
    links: {gap: 0},
    versionButton: {
      flexDirection: 'row',
      minHeight: 48,
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: 8,
    },
    versionText: {...theme.fonts.bodyMedium, color: theme.colors.textSecondary},
    details: {gap: 8, paddingHorizontal: 8, paddingBottom: 8},
    detail: {...theme.fonts.bodySmall, color: theme.colors.onSurfaceVariant},
    legalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
    },
    feedbackForm: {
      padding: theme.spacing.default,
    },
    field: {
      marginBottom: theme.spacing.default,
    },
    label: {
      ...theme.fonts.labelMedium,
      color: theme.colors.onSurface,
      marginBottom: theme.spacing.default / 2,
    },
    segmentedButtons: {
      marginTop: theme.spacing.default / 2,
    },
    secondaryButtons: {flexDirection: 'row'},
  });
