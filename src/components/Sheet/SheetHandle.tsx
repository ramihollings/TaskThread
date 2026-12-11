import React from 'react';
import {View, StyleSheet} from 'react-native';
import {BottomSheetHandleProps} from '@gorhom/bottom-sheet';
import {useSuprTheme} from '../SuprSurface';

export const SheetHandle: React.FC<BottomSheetHandleProps> = () => {
  const supr = useSuprTheme();

  return (
    <View style={styles.container} testID="sheet-handle">
      <View
        style={[styles.indicator, {backgroundColor: supr.colors.borderStrong}]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  indicator: {
    width: 32,
    height: 4,
    borderRadius: 2,
  },
});
