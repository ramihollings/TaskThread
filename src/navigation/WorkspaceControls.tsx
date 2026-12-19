import {standalone, syncComingSoon} from '../config/distribution';
import React from 'react';
import {Pressable, StyleSheet} from 'react-native';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSuprTheme} from '../components/SuprSurface';
import {isCloudUiVisible} from '../services/privacy/cloudVisibility';
import {threadHubStore} from '../store/ThreadHubStore';
import {workspaceSyncStore} from '../store/WorkspaceSyncStore';
import {ROUTES} from '../utils/navigationConstants';
import {WorkspaceLink} from './WorkspaceLink';

export function SettingsButton({testID}: {testID?: string}) {
  const navigation = useNavigation<any>();
  const {colors} = useSuprTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      style={styles.button}
      onPress={() => navigation.navigate(ROUTES.SETTINGS)}>
      <Icon name="cog-outline" size={24} color={colors.text} />
    </Pressable>
  );
}

export const AccountLink = observer(() => {
  const navigation = useNavigation<any>();
  const user = threadHubStore.user;
  const detail = standalone
    ? syncComingSoon
    : !isCloudUiVisible()
      ? 'Cloud features paused. Manage on-device privacy.'
      : !user || user.provider === 'anonymous'
        ? 'Optional Firebase sign-in for sync and shared reviews.'
        : workspaceSyncStore.enabled && workspaceSyncStore.owner === user.uid
          ? workspaceSyncStore.notebookOnly
            ? 'Only Notebook and feed sync with Firebase.'
            : 'Workspace sync enabled. Review status and sharing.'
          : 'Signed in. Manage Firebase sync and sharing.';
  return (
    <WorkspaceLink
      title="Account & sync"
      description={detail}
      icon="cloud-sync-outline"
      testID="account-sync"
      onPress={() => navigation.navigate(ROUTES.LIBRARY, {section: 'account'})}
    />
  );
});

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 46,
    height: 46,
  },
});
