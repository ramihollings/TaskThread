import {StyleSheet} from 'react-native';
import type {SuprTheme} from '../../theme/suprTokens';

export const createSpacesStyles = (supr: SuprTheme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: supr.colors.background,
    },
    container: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 32,
      gap: 12,
      flexGrow: 1,
    },
    cardHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    cardCopy: {
      flex: 1,
      gap: 4,
    },
    kindLabel: {
      fontSize: supr.typography.sizes.xs.fontSize,
      lineHeight: supr.typography.sizes.xs.lineHeight,
      fontWeight: supr.typography.weights.semibold,
      color: supr.colors.brand,
    },
    meta: {
      marginTop: 4,
      fontSize: supr.typography.sizes.xs.fontSize,
      lineHeight: supr.typography.sizes.xs.lineHeight,
      color: supr.colors.textMuted,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 32,
      gap: 12,
      paddingHorizontal: 20,
    },
    emptySub: {
      color: supr.colors.textMuted,
      textAlign: 'center',
      fontSize: supr.typography.sizes.sm.fontSize,
      lineHeight: supr.typography.sizes.sm.lineHeight,
    },
    loading: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    webview: {
      height: 400,
      borderRadius: supr.radii.extraRounded,
      backgroundColor: supr.colors.background,
    },
    detailBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    detailActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingVertical: 4,
    },
    editor: {
      marginTop: 8,
      gap: 8,
    },
    editorActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    intervalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingBottom: 4,
    },
    intervalLabel: {
      fontSize: supr.typography.sizes.xs.fontSize,
      lineHeight: supr.typography.sizes.xs.lineHeight,
      fontWeight: supr.typography.weights.medium,
      color: supr.colors.textMuted,
    },
    pinButton: {
      width: 36,
      height: 36,
      borderRadius: supr.radii.circular,
      borderWidth: supr.borderWidth.thin,
      borderColor: supr.colors.border,
      backgroundColor: supr.colors.surfaceRaised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetContent: {
      paddingHorizontal: 16,
      paddingBottom: 32,
      gap: 12,
    },
    revisionCard: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: supr.colors.border,
      paddingTop: 10,
      gap: 6,
    },
  });
