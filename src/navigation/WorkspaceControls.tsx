import {standalone, syncComingSoon} from '../config/distribution';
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
