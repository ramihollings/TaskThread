import React from 'react';
import {View} from 'react-native';
import {Switch as PaperSwitch} from 'react-native-paper';

import {useTheme} from '../../../hooks';

import type {CommonDSProps} from '../types';
import {warnIfNoA11yLabel} from '../types';

import {createStyles} from './styles';

export type SwitchVariant = 'default';

export type SwitchProps = Omit<CommonDSProps, 'accessibilityRole'> & {
  variant?: SwitchVariant;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Required — Switch has no visible label. */
  accessibilityLabel: string;
  /**
   * Optional testID forwarded directly to the underlying PaperSwitch
   * (used by LabeledSwitchRow so existing switch testIDs keep working).
   */
  switchTestID?: string;
  /** Optional platform a11y overrides when embedded inside LabeledSwitchRow. */
  accessible?: boolean;
  importantForAccessibility?: 'auto' | 'yes' | 'no' | 'no-hide-descendants';
  accessibilityElementsHidden?: boolean;
};

/**
 * DS Switch (wraps Paper Switch — Paper handles accessibilityRole
 * 'switch', accessibilityValue, and platform thumb-track behaviour).
 *
 * Defaults: variant='default', testID='ui-switch'. Size is owned by
 * Paper and not exposed on the DS surface.
 */
export const Switch: React.FC<SwitchProps> = ({
  testID = 'ui-switch',
  switchTestID,
  accessibilityLabel,
  accessibilityHint,
  accessible,
  importantForAccessibility,
  accessibilityElementsHidden,
  style,
  disabled,
  variant: _variant = 'default',
  value,
  onValueChange,
}) => {
  const theme = useTheme();
  warnIfNoA11yLabel('Switch', undefined, accessibilityLabel);
  const styles = createStyles(theme);
  return (
    <View
      testID={testID}
      style={[styles.root, style]}
      importantForAccessibility={importantForAccessibility}
      accessibilityElementsHidden={accessibilityElementsHidden}>
      <PaperSwitch
        testID={switchTestID}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        color={theme.colors.primary}
        accessible={accessible}
        importantForAccessibility={importantForAccessibility}
        accessibilityElementsHidden={accessibilityElementsHidden}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
      />
    </View>
  );
};
