import {StyleSheet} from 'react-native';
export const codeHighlighterPreOverride = {
  backgroundColor: 'transparent',
} as const;
export const createStyles = (colors: {
  background: string;
  border: string;
  text: string;
  headerBg: string;
  modalOverlay: string;
}) =>
  StyleSheet.create({
    container: {
      alignSelf: 'stretch',
      marginVertical: 10,
      marginHorizontal: 8,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
      overflow: 'hidden',
    },
    header: {padding: 16, gap: 10, backgroundColor: colors.background},
    identity: {flexDirection: 'row', alignItems: 'center', gap: 10},
    eyebrow: {
      fontSize: 10,
      lineHeight: 16,
      letterSpacing: 1,
      color: colors.text,
      flexShrink: 1,
    },
    headerTitle: {
      fontSize: 20,
      lineHeight: 28,
      fontWeight: '500',
      color: colors.text,
    },
    toolbar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      padding: 10,
      backgroundColor: colors.headerBg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    toolbarButton: {
      flexGrow: 1,
      flexBasis: 80,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 8,
      paddingVertical: 10,
      borderRadius: 14,
    },
    toolbarLabel: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.text,
      flexShrink: 1,
    },
    collapsedWebView: {
      height: 260,
      width: '100%',
      backgroundColor: colors.background,
    },
    codeSurface: {backgroundColor: '#141922'},
    codeInnerScroll: {backgroundColor: '#141922'},
    codeContent: {padding: 16, minWidth: '100%', flexGrow: 1},
    codeText: {
      fontFamily: 'Menlo',
      fontSize: 12,
      lineHeight: 19,
      color: '#D5D8DE',
    },
    modalRoot: {flex: 1, backgroundColor: colors.modalOverlay},
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 20,
      gap: 12,
    },
    modalHeading: {flex: 1, gap: 8},
    modalTitle: {
      fontSize: 24,
      lineHeight: 32,
      fontWeight: '500',
      color: colors.text,
    },
    modalHeaderButton: {
      height: 48,
      width: 48,
      borderRadius: 18,
      backgroundColor: colors.headerBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalWebView: {flex: 1, backgroundColor: colors.background},
  });
