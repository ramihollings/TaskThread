import {StyleSheet} from 'react-native';
import {Theme} from '../../../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      backgroundColor: theme.colors.background,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.divider,
    },
    scrollContent: {
      paddingHorizontal: 16,
      gap: 8,
    },
    chip: {
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      borderRadius: 20,
      height: 32,
    },
    activeChip: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.activeBorder,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '500',
      color: theme.colors.onSurfaceVariant,
    },
    activeChipText: {
      // Champagne is the dark-mode active text; light keeps the previous
      // foreground (champagne #FFE5B4 is unreadable on a light surface).
      color: theme.dark
        ? theme.colors.champagne
        : theme.colors.onPrimaryContainer,
      fontWeight: '600',
    },
  });
