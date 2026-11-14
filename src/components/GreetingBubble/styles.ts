import {StyleSheet} from 'react-native';

export const createStyles = (colors: {
  background: string;
  border: string;
  text: string;
}) =>
  StyleSheet.create({
    container: {
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      paddingHorizontal: 24,
      paddingTop: 24,
      paddingBottom: 16,
      alignItems: 'center',
      gap: 20,
    },
    card: {
      width: '100%',
      paddingVertical: 20,
      paddingHorizontal: 24,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    text: {
      fontFamily: 'Inter-Regular',
      fontSize: 16,
      lineHeight: 24,
      textAlign: 'center',
      color: colors.text,
    },
  });
