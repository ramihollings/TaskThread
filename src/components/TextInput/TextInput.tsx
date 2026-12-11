import React, {forwardRef} from 'react';
import {View, TextInput as RNTextInput} from 'react-native';

import {
  HelperText,
  TextInput as PaperTextInput,
  TextInputProps as PaperTextInputProps,
} from 'react-native-paper';

import {useTheme} from '../../hooks';
import type {WithRequiredA11yLabel} from '../ui/types';
import {warnIfNoA11yLabel} from '../ui/types';

import {createStyles} from './styles';

type BaseTextInputProps = Omit<PaperTextInputProps, 'label'> & {
  label?: string;
  error?: boolean;
  helperText?: string;
  showDivider?: boolean;
};

export type TextInputProps = WithRequiredA11yLabel<BaseTextInputProps>;

export const TextInput = forwardRef<RNTextInput, TextInputProps>(
  (
    {
      style,
      showDivider = false,
      error,
      helperText,
      label,
      accessibilityLabel,
      ...rest
    },
    ref,
  ) => {
    warnIfNoA11yLabel('TextInput', label, accessibilityLabel);
    const theme = useTheme();
    const styles = createStyles(theme);
    const multilineStyle =
      rest.numberOfLines && rest.numberOfLines > 1
        ? {
            minHeight: rest.numberOfLines * 18,
            textAlignVertical: 'top',
          }
        : {};

    return (
      <View>
        <PaperTextInput
          ref={ref}
          {...rest}
          label={label}
          accessibilityLabel={accessibilityLabel ?? label}
          dense
          underlineColor={theme.colors.border}
          activeUnderlineColor={theme.colors.activeBorder}
          style={[styles.container, style]}
          contentStyle={multilineStyle as PaperTextInputProps['contentStyle']}
          placeholderTextColor={theme.colors.placeholder}
          error={error}
        />
        {helperText && (
          <HelperText type={error ? 'error' : 'info'} visible={!!helperText}>
            {helperText}
          </HelperText>
        )}
        {showDivider && <View style={styles.divider} />}
      </View>
    );
  },
);

TextInput.displayName = 'TextInput';
