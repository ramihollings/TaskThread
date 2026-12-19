import {I18nManager, StyleSheet} from 'react-native';

import type {Theme} from '../../../../utils/types';

export const createStyles = (theme: Theme, compact: boolean) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    welcome: {flex: 1},
    main: {
      flex: 1,
      // Top chrome is an overlay outside this safe-area view. Reserve
      // its full band so scrolled text never passes under Skip/Stepper.
      paddingTop: 64,
    },
    scroll: {flex: 1},
    scrollContent: {flexGrow: 1},
    body: {
      flexGrow: 1,
      paddingHorizontal: theme.spacing.m,
      paddingVertical: compact ? theme.spacing.sm : theme.spacing.ml,
      position: 'relative',
    },
    bodyCentered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: compact ? theme.spacing.sm : theme.spacing.ml,
    },
    bodyTop: {
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    illustration: {
      flexShrink: 0,
      alignItems: 'center',
    },
    content: {
      width: '100%',
      maxWidth: 440,
      alignItems: 'center',
      gap: theme.spacing.ml,
    },
    topLeftSlot: {
      position: 'absolute',
      top: 16,
      // Logical start edge: physical left in LTR, physical right in RTL.
      ...(I18nManager.isRTL ? {right: 16} : {left: 16}),
      zIndex: 2,
    },
    bottom: {
      paddingHorizontal: 0,
      paddingBottom: theme.spacing.s,
    },
  });
