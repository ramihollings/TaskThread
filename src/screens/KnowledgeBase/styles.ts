import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

/**
 * Thread design language, dark tokens only (light untouched — the
 * tokens below resolve per theme, and the dark bindings are the
 * obsidian / translucent / champagne values from the spec).
 * Background: theme.colors.background (#0A0C10 in dark).
 * Cards: theme.colors.surface (rgba(24,28,36,0.75) in dark).
 * Hairlines: theme.colors.border (white 10% in dark).
 * Accent: theme.colors.champagne (#FFE5B4).
 * Small uppercase labels: theme.typography.sectionLabel
 * (letter-spacing 1.2).
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    helpIntro: {flexDirection: 'row', alignItems: 'center', gap: 16},
    helpIntroCopy: {flex: 1},
    categoryRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
    articleAction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
    },
    container: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 32,
    },
    eyebrow: {
      ...theme.typography.sectionLabel,
      color: theme.colors.champagne,
    },
    title: {
      ...theme.typography.titleL,
      color: theme.colors.text,
      marginTop: 8,
    },
    intro: {
      ...theme.typography.bodyS,
      color: theme.colors.textSecondary,
      marginTop: 8,
    },
    searchBox: {
      marginTop: 16,
      marginBottom: 8,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 12,
    },
    searchInput: {
      ...theme.typography.bodyM,
      color: theme.colors.text,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    card: {
      marginTop: 12,
      padding: 16,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 12,
    },
    category: {
      ...theme.typography.sectionLabel,
      color: theme.colors.textSecondary,
    },
    articleTitle: {
      ...theme.typography.titleS,
      color: theme.colors.text,
      marginTop: 4,
    },
    chevron: {
      ...theme.typography.captionM,
      color: theme.colors.champagne,
      marginTop: 8,
    },
    body: {
      ...theme.typography.bodyM,
      color: theme.colors.text,
      marginTop: 12,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 32,
    },
    emptyTitle: {
      ...theme.typography.titleS,
      color: theme.colors.text,
    },
    emptyBody: {
      ...theme.typography.bodyS,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 8,
    },
  });
