import React, {useMemo} from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {StyleProp, View, ViewStyle} from 'react-native';
import {useSuprTheme} from '../SuprSurface';

interface ActionsProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const Actions = ({children, style}: ActionsProps) => {
  const supr = useSuprTheme();
  const insets = useSafeAreaInsets();

  const containerStyle: StyleProp<ViewStyle> = useMemo(() => {
    return {
      flexDirection: 'row',
      justifyContent: 'space-between',
      backgroundColor: supr.colors.surface,
      borderTopWidth: supr.borderWidth.thin,
      borderTopColor: supr.colors.border,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 10 + insets.bottom,
      gap: 10,
    };
  }, [supr, insets]);

  return <View style={[containerStyle, style]}>{children}</View>;
};
