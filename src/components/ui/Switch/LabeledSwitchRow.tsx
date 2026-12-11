import React from 'react';
import {
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {Text} from 'react-native-paper';
import type {VariantProp} from 'react-native-paper/lib/typescript/components/Typography/types';

import {useTheme} from '../../../hooks';
import {Pressable} from '../primitives/Pressable';

import {Switch} from './Switch';
import {createStyles} from './styles';

export type LabeledSwitchRowProps = {
  /** Visible title and accessible name of the switch row. */
  label: string;
  /** Optional secondary description, also exposed as accessibilityHint. */
  description?: string;
  /** Optional additional note (e.g. low-memory warning) shown below description. */
  extraDescription?: string;
  /** Current boolean state of the switch. */
  value: boolean;
  /** Called with the next boolean value when toggled. */
  onValueChange: (value: boolean) => void;
  /** Disables toggling and communicates disabled state to assistive tech. */
  disabled?: boolean;
  /** Optional leading decorative icon rendered beside the label. */
  leading?: React.ReactNode;
  /**
   * testID forwarded to the underlying PaperSwitch so existing tests
   * querying `*-switch` continue to work. The pressable row receives
   * `rowTestID` (defaulting to `${testID}-row` or `ui-labeled-switch-row`).
   */
  testID?: string;
  /** Explicit testID for the outer pressable row container. */
  rowTestID?: string;
  /** Optional typography variant for the label. Defaults to 'titleMedium'. */
  labelVariant?: VariantProp<never>;
  /** Optional typography variant for the description. Defaults to 'labelSmall'. */
  descriptionVariant?: VariantProp<never>;
  /** Additive container style. */
  style?: StyleProp<ViewStyle>;
  /** Additive label text style. */
  labelStyle?: StyleProp<TextStyle>;
  /** Additive description text style. */
  descriptionStyle?: StyleProp<TextStyle>;
};

/**
 * Accessible switch row combining a visible label, optional description,
 * optional decorative leading icon, and DS Switch into a single VoiceOver /
 * TalkBack focus stop with `accessibilityRole="switch"` and checked state.
 */
export const LabeledSwitchRow: React.FC<LabeledSwitchRowProps> = ({
  label,
  description,
  extraDescription,
  value,
  onValueChange,
  disabled = false,
  leading,
  testID,
  rowTestID,
  labelVariant = 'titleMedium',
  descriptionVariant = 'labelSmall',
  style,
  labelStyle,
  descriptionStyle,
}) => {
  const theme = useTheme();
  const styles = createStyles(theme);

  const combinedHint = [description, extraDescription]
    .filter(Boolean)
    .join(' ');

  const handlePress = () => {
    if (!disabled) {
      onValueChange(!value);
    }
  };

  return (
    <Pressable
      testID={rowTestID ?? (testID ? `${testID}-row` : 'ui-labeled-switch-row')}
      accessible={true}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={combinedHint || undefined}
      accessibilityState={{checked: value, disabled}}
      disabled={disabled}
      onPress={handlePress}
      style={[styles.row, style]}>
      <View style={styles.textContainer}>
        {leading ? (
          <View style={styles.labelWithLeading}>
            <View
              style={styles.leading}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden={true}>
              {leading}
            </View>
            <Text
              variant={labelVariant}
              style={[
                styles.label,
                disabled && styles.disabledText,
                labelStyle,
              ]}>
              {label}
            </Text>
          </View>
        ) : (
          <Text
            variant={labelVariant}
            style={[styles.label, disabled && styles.disabledText, labelStyle]}>
            {label}
          </Text>
        )}
        {description ? (
          <Text
            variant={descriptionVariant}
            style={[
              styles.description,
              disabled && styles.disabledText,
              descriptionStyle,
            ]}>
            {description}
          </Text>
        ) : null}
        {extraDescription ? (
          <Text
            variant={descriptionVariant}
            style={[
              styles.description,
              disabled && styles.disabledText,
              descriptionStyle,
            ]}>
            {extraDescription}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID ? `${testID}-container` : 'ui-labeled-switch-control'}
        switchTestID={testID}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityHint={combinedHint || undefined}
        accessible={false}
        importantForAccessibility="no"
      />
    </Pressable>
  );
};
