import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ThreadPage} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {getWorkspaceDestinations} from '../../navigation/destinations';

export const WorkspaceHomeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  return (
    <ThreadPage
      testID="workspace-home"
      eyebrow="A place for progress"
      title="Your workspace"
      description="Give an idea a starting point, a place to live, or a next step.">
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
};
const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 16},
});
