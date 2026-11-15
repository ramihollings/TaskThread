import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    section: {
      marginBottom: 24,
    },
    label: {
      marginBottom: 8,
      color: theme.colors.onSurface,
    },
    infoNote: {
      color: theme.colors.onSurfaceVariant,
      lineHeight: 20,
      backgroundColor: theme.colors.surfaceVariant,
      padding: 16,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.dividerChampagne,
    },
    categoryButton: {
      justifyContent: 'flex-start',
    },
    categoryButtonContent: {
      justifyContent: 'space-between',
      flexDirection: 'row-reverse',
    },
    textInput: {
      backgroundColor: theme.colors.surface,
    },
    switchSection: {
      marginBottom: 24,
      paddingVertical: 8,
    },
    switchContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: 8,
    },
    switchLabel: {
      color: theme.colors.onSurface,
      flex: 1,
      minWidth: 160,
    },
    switchDescription: {
      color: theme.colors.onSurfaceVariant,
      lineHeight: 16,
    },
    disabledText: {
      opacity: 0.5,
    },
    button: {},
    actionsContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      width: '100%',
      paddingHorizontal: 20,
      flexWrap: 'wrap',
      gap: 12,
    },
  });
