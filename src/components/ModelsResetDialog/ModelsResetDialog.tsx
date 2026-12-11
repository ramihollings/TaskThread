import React, {useContext} from 'react';
import {View} from 'react-native';

import {observer} from 'mobx-react';
import {Portal, Dialog, Button, Text} from 'react-native-paper';

import {styles} from './styles';

import {L10nContext} from '../../utils';

type ModelsResetDialogProps = {
  testID?: string;
  visible: boolean;
  onDismiss: () => void;
  onReset: () => void;
};

export const ModelsResetDialog: React.FC<ModelsResetDialogProps> = observer(
  ({testID, visible, onDismiss, onReset}) => {
    const l10n = useContext(L10nContext);
    return (
      <Portal>
        <Dialog testID={testID} visible={visible} onDismiss={onDismiss}>
          <Dialog.Title accessibilityRole="header">
            {l10n.components.modelsResetDialog.confirmReset}
          </Dialog.Title>
          <Dialog.Content>
            <View style={styles.summary}>
              <Text variant="labelLarge">Settings that return to defaults</Text>
              <Text style={styles.paragraph}>
                System prompts, chat templates, generation settings and other
                model configuration.
              </Text>
            </View>
            <View style={styles.summary}>
              <Text variant="labelLarge">Files kept in your library</Text>
              <Text style={styles.paragraph}>
                Your downloaded and imported local model files stay on this
                device.
              </Text>
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button testID="cancel-reset-button" onPress={onDismiss}>
              {l10n.common.cancel}
            </Button>
            <Button
              mode="contained-tonal"
              testID="proceed-reset-button"
              onPress={onReset}>
              {l10n.components.modelsResetDialog.proceedWithReset}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    );
  },
);
