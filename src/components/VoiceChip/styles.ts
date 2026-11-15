import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 16,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outlineVariant,
      alignSelf: 'flex-start',
    },
    control: {
      height: 44,
      width: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    divider: {
      height: 18,
      width: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.outlineVariant,
    },
    activeDot: {
      position: 'absolute',
      right: 9,
      bottom: 8,
      height: 4,
      width: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.primary,
    },
  });
