import {SettingsButton} from '../../navigation/WorkspaceControls';
import {AgreementEntry} from './Agreements';
import {Notebook} from './Notebook';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ThreadTabs} from '../../components/ThreadTabs';
import {ProjectLibrary} from './ProjectLibrary';
import React, {useEffect, useState} from 'react';
import {Text} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import {
  MoreOptions,
  ThreadPage,
  ThreadSection,
} from '../../components/ThreadScaffold';
import {useSuprTheme} from '../../components/SuprSurface';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {getWorkspaceDestinations} from '../../navigation/destinations';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ROUTES} from '../../utils/navigationConstants';

type Props = {
  route?: {
    params?: {
      reviewId?: string;
      reviewKind?: 'Note' | 'Story';
      section?: string;
    };
  };
};
export const WorkspaceHomeScreen: React.FC<Props> = observer(({route}) => {
  const reviewId = route?.params?.reviewId;
  const [tab, setTab] = useState(0);
  const navigation = useNavigation<any>();

  const section = route?.params?.section;
  useEffect(() => {
    if (!section) return;
    const index = ['overview', 'files', 'media', 'notebook'].indexOf(section);
    if (index >= 0) setTab(index);
    navigation.setParams({section: undefined});
  }, [section, navigation]);
  useEffect(() => {
    if (reviewId) setTab(3);
  }, [reviewId]);
  const {colors} = useSuprTheme();
  const [error, setError] = useState(false);
  useEffect(() => {
    void workspaceStore.load().catch(() => setError(true));
  }, []);
  const tasks = workspaceStore.tasks.filter(t => t.status !== 'done');
  const recent = [...workspaceStore.projects]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3);
  const [all, ...tools] = getWorkspaceDestinations(__PHONE_AGENT__);
  return (
    <ThreadPage
      leading={<ThreadAvatar live size={44} paused />}
      testID="workspace-home"
      title="Projects"
      action={<SettingsButton />}>
      {error ? (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          Could not load your projects.
        </Text>
      ) : null}
      <ThreadTabs
        labels={['Overview', 'Files', 'Media', 'Notebook']}
        index={tab}
        onChange={setTab}
      />
      {tab === 3 ? (
        <Notebook
          reviewId={reviewId}
          reviewKind={route?.params?.reviewKind}
          onReviewed={() =>
            navigation.setParams({reviewId: undefined, reviewKind: undefined})
          }
        />
      ) : tab ? (
        <ProjectLibrary media={tab === 2} />
      ) : (
        <>
          <AgreementEntry />
          <WorkspaceLink
            testID={'workspace-link-' + all.route}
            title="All projects and tasks"
            description={
              tasks.length
                ? tasks.length +
                  ' open · ' +
                  workspaceStore.projects.length +
                  ' projects'
                : 'Create a project or add a task.'
            }
            icon={all.icon}
            onPress={() => navigation.navigate(all.route, {all: true})}
          />
          {recent.length ? (
            <ThreadSection title="Recent projects">
              {recent.map(project => {
                const count = tasks.filter(
                  task => task.projectId === project.id,
                ).length;
                return (
                  <WorkspaceLink
                    key={project.id}
                    icon="folder-outline"
                    title={project.name}
                    description={
                      count
                        ? count + ' open ' + (count === 1 ? 'task' : 'tasks')
                        : 'No open tasks'
                    }
                    onPress={() =>
                      navigation.navigate(ROUTES.PROJECTS, {
                        projectId: project.id,
                      })
                    }
                  />
                );
              })}
            </ThreadSection>
          ) : null}
          <MoreOptions title="Project tools">
            {tools.map(item => (
              <WorkspaceLink
                key={item.route}
                {...item}
                testID={'workspace-link-' + item.route}
                onPress={() => navigation.navigate(item.route)}
              />
            ))}
          </MoreOptions>
        </>
      )}
    </ThreadPage>
  );
});
