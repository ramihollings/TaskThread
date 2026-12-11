import React from 'react';
import type {AccessibilityRole} from 'react-native';

import {Pressable, type PressablePrimitiveProps} from '../Pressable';

export type SelectableRowProps = PressablePrimitiveProps & {
  /**
   * Whether this row is currently selected. Mapped to
   * `accessibilityState.selected`.
   */
  selected?: boolean;
  /**
   * Semantic role announced to screen readers. Defaults to `'button'`.
   */
  accessibilityRole?: AccessibilityRole;
};

/**
 * Shared selectable row primitive. Wraps the DS `Pressable` primitive and
 * maps `selected` and `disabled` props into `accessibilityState` while
 * preserving consumer layout and styling.
 */
export const SelectableRow: React.FC<SelectableRowProps> = ({
  selected = false,
  disabled,
  accessibilityRole = 'button',
  accessibilityState,
  ...rest
}) => {
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        ...accessibilityState,
        selected,
        ...(disabled ? {disabled: true} : {}),
      }}
    />
  );
};
