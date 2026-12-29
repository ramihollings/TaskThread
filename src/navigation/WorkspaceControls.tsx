import React from 'react';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {isCloudUiVisible} from '../services/privacy/cloudVisibility';
import {threadHubStore} from '../store/ThreadHubStore';
import {workspaceSyncStore} from '../store/WorkspaceSyncStore';
import {ROUTES} from '../utils/navigationConstants';
import {WorkspaceLink} from './WorkspaceLink';

export const AccountLink = observer(() => {
  const navigation = useNavigation<any>();
  const user = threadHubStore.user;
  if (!isCloudUiVisible()) return null;
  const detail =
    !user || user.provider === 'anonymous'
      ? 'Sign in to sync between your devices'
      : workspaceSyncStore.enabled && workspaceSyncStore.owner === user.uid
        ? workspaceSyncStore.notebookOnly
          ? 'Syncing Notebook and feed only'
          : 'Workspace sync is on'
        : 'Signed in · Sync is off';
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
