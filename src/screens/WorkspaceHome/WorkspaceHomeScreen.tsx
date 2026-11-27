import React, {useEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';

import {ThreadPage} from '../../components/ThreadScaffold';
import {SuprCard, useSuprTheme} from '../../components/SuprSurface';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {getWorkspaceDestinations} from '../../navigation/destinations';
import {workspaceStore} from '../../store/WorkspaceStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {spaceStore} from '../../services/spaces/store';

export const WorkspaceHomeScreen: React.FC = observer(() => {
  const supr = useSuprTheme();
  const navigation = useNavigation<any>();

  useEffect(() => {
    void workspaceStore.load();
    void threadHubStore.load();
    void spaceStore.load();
  }, []);

  const openTasks = workspaceStore.tasks.filter(
    t => t.status !== 'done',
  ).length;
  const totalProjects = workspaceStore.projects.length;
  const totalSpaces = spaceStore.spaces.length;
  const totalDots = threadHubStore.dots?.length ?? 0;

  return (
    <ThreadPage
      testID="workspace-home"
      eyebrow="Workspace"
      title="Projects & Spaces"
      description="Turn captured thoughts into active projects, boards, memories, and routines.">
      <SuprCard
        style={{
          flexDirection: 'row',
          justifyContent: 'space-around',
          paddingVertical: supr.spacing[3],
        }}>
        {[
          {label: 'Open tasks', value: openTasks},
          {label: 'Projects', value: totalProjects},
          {label: 'Spaces', value: totalSpaces},
          {label: '#Dots', value: totalDots},
        ].map(stat => (
          <View key={stat.label} style={{alignItems: 'center', gap: 2}}>
            <Text
              style={{
                color: supr.colors.text,
                fontSize: supr.typography.sizes.lg.fontSize,
                lineHeight: supr.typography.sizes.lg.lineHeight,
                fontWeight: supr.typography.weights.bold,
              }}>
              {stat.value}
            </Text>
            <Text
              style={{
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
              }}>
              {stat.label}
            </Text>
          </View>
        ))}
      </SuprCard>

      <View style={styles.grid}>
        {getWorkspaceDestinations(__PHONE_AGENT__).map(item => (
          <WorkspaceLink
            key={item.route}
            {...item}
            testID={`workspace-link-${item.route}`}
            onPress={() => navigation.navigate(item.route)}
          />
        ))}
      </View>
    </ThreadPage>
  );
});

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
});
