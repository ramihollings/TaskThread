import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = ({theme}: {theme: Theme}) =>
  StyleSheet.create({
    container: {
      // Don't use flex: 1 since we're in a FlatList ListEmptyComponent
      // The FlatList already handles centering with justifyContent: 'center'
      alignItems: 'center',
      paddingHorizontal: 24,
      paddingTop: 24,
      gap: 24,
      minHeight: 400, // Ensure minimum height for proper centering
    },
    content: {
      alignItems: 'center',
      gap: 12,
      width: '100%',
      maxWidth: 400,
    },
    title: {
      color: theme.colors.onSurface,
      textAlign: 'center',
      marginBottom: 2,
      ...theme.typography.headlineH1,
      fontSize: 28,
      lineHeight: 36,
    },
    subtitle: {
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 6,
      ...theme.typography.bodyM,
    },
    description: {
      color: theme.colors.onSurfaceVariant,
      textAlign: 'center',
      marginBottom: 16,
      ...theme.fonts.bodyMedium,
    },
    experimentalNotice: {
      backgroundColor: theme.colors.surfaceContainerHighest,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.colors.dividerChampagne,
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 4,
      maxWidth: '100%',
    },
    experimentalText: {
      color: theme.colors.textSecondary,
      textAlign: 'center',
      ...theme.fonts.bodySmall,
    },
    instructionsContainer: {
      alignItems: 'flex-start',
      gap: 8,
      width: '100%',
      backgroundColor: theme.colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.colors.dividerChampagne,
      padding: 20,
    },
    instructionsTitle: {
      color: theme.colors.onSurface,
      marginBottom: 6,
      ...theme.fonts.titleSmall,
    },
    instructionStep: {
      color: theme.colors.onSurfaceVariant,
      ...theme.fonts.bodySmall,
    },
  });
