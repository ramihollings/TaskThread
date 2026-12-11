import React, {useContext} from 'react';
import {Pressable, View} from 'react-native';
import {Portal} from 'react-native-paper';

import {useTheme} from '../../../hooks';
import {useModalContainment} from '../../../contexts/ModalContainmentContext';
import {L10nContext} from '../../../utils';
import {Header} from '../Header';
import {Surface} from '../Surface';

import type {CommonDSProps} from '../types';

import {Actions, type ActionConfig} from '../Sheet/Actions';
import {createStyles} from './styles';

export type DialogProps = Omit<CommonDSProps, 'disabled'> & {
  isVisible?: boolean;
  onDismiss?: () => void;
  /**
   * Localized accessibility label for the scrim's dismiss Pressable.
   * Defaults to `l10n.common.dismiss`.
   */
  dismissAccessibilityLabel?: string;
  title?: string;
  subtitle?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  align?: 'leading' | 'center';
  children?: React.ReactNode;
};

interface DialogComponent extends React.FC<DialogProps> {
  Actions: typeof Actions;
}

/**
 * DS Dialog — Portal + centered Surface + DS Header composition.
 * Renders a single Header; bespoke header markup is forbidden.
 *
 * Defaults: testID='ui-dialog'.
 */
const DialogBase: React.FC<DialogProps> = ({
  testID = 'ui-dialog',
  style,
  isVisible,
  onDismiss,
  dismissAccessibilityLabel,
  title,
  subtitle,
  leading,
  trailing,
  align,
  children,
}) => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createStyles(theme);
  useModalContainment(Boolean(isVisible), onDismiss);
  if (!isVisible) {
    return null;
  }
  const resolvedDismissLabel = dismissAccessibilityLabel ?? l10n.common.dismiss;
  return (
    <Portal>
      <View accessibilityViewIsModal={true} style={styles.centerWrapper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={resolvedDismissLabel}
          onPress={onDismiss}
          style={styles.scrim}
        />
        <Surface
          testID={testID}
          radius="l"
          elevation={3}
          style={[styles.surface, style]}>
          {(title || subtitle || leading || trailing) && (
            <Header
              title={title}
              subtitle={subtitle}
              leading={leading}
              trailing={trailing}
              align={align}
            />
          )}
          <View style={styles.body}>{children}</View>
        </Surface>
      </View>
    </Portal>
  );
};

export const Dialog = DialogBase as DialogComponent;
Dialog.Actions = Actions;

export type {ActionConfig};
