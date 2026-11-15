import {StyleSheet} from 'react-native';
import type {Theme} from '../../utils/types';

/**
 * Thread design language, dark tokens only (light untouched — the
 * tokens below resolve per theme, and the dark bindings are the
 * obsidian / translucent / champagne values from the spec).
 * Backdrop: translucent black so the chat shows through dimmed.
 * Card: theme.colors.surface (rgba(24,28,36,0.75) in dark).
 * Hairlines: theme.colors.border (white 10% in dark).
 * Accent: theme.colors.champagne (#FFE5B4).
 * Small uppercase labels: theme.typography.sectionLabel
 * (letter-spacing 1.2).
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    tutorialScroll: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 32,
    },
    avatarStage: {alignItems: 'center', marginBottom: 24},
    card: {
      width: '90%',
      maxWidth: 560,
      padding: 28,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.dividerChampagne,
      borderRadius: 32,
    },
    eyebrowRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
    },
    eyebrow: {
      ...theme.typography.sectionLabel,
      color: theme.colors.champagne,
    },
    stepOf: {
      ...theme.typography.sectionLabel,
      color: theme.colors.textSecondary,
    },
    title: {
      ...theme.typography.titleL,
      color: theme.colors.text,
      marginTop: 12,
    },
    body: {
      ...theme.typography.bodyM,
      color: theme.colors.textSecondary,
      marginTop: 8,
    },
    dots: {
      flexDirection: 'row',
      marginTop: 16,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.colors.border,
      marginRight: 6,
    },
    dotActive: {
      backgroundColor: theme.colors.champagne,
    },
    primaryButton: {
      marginTop: 20,
      paddingVertical: 12,
      alignItems: 'center',
      backgroundColor: theme.colors.champagne,
      borderRadius: 12,
    },
    primaryButtonText: {
      ...theme.typography.bodyM,
      color: theme.colors.background,
    },
    skipButton: {
      marginTop: 4,
      alignSelf: 'center',
      paddingVertical: 8,
      paddingHorizontal: 12,
    },
    skipButtonText: {
      ...theme.typography.bodyM,
      color: theme.colors.textSecondary,
    },
  });
