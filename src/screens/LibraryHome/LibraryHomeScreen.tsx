import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {modelStore, palStore} from '../../store';
import {ROUTES} from '../../utils/navigationConstants';

export const LibraryHomeScreen: React.FC = observer(() => {
  const navigation = useNavigation<any>();
  return (
    <ThreadPage
      testID="library-home"
      eyebrow="Choose your tools"
      title="A library for your mind"
      description="Shape how your Thread helps. Keep a model on your phone, connect a provider, or give an assistant a purpose.">
      <View style={styles.grid}>
        <WorkspaceLink
          title="Documents"
          label="Answers with a source"
          icon="file-document-outline"
          description="Keep PDFs and notes on your device. Search their text and bring excerpts into a conversation."
          testID={`library-link-${ROUTES.DOCUMENTS}`}
          onPress={() => navigation.navigate(ROUTES.DOCUMENTS)}
        />
        <WorkspaceLink
          title="Skills"
          label="Your reusable know-how"
          icon="slash-forward"
          description="Save a useful brief once, then call it with a /command when you need it."
          testID={`library-link-${ROUTES.SKILLS}`}
          onPress={() => navigation.navigate(ROUTES.SKILLS)}
        />
        <WorkspaceLink
          title="Assistants"
          label="A little personality"
          icon="creation"
          description="Your personal Threads, with their own instructions and useful skills."
          meta={`${palStore.pals.length} saved`}
          testID={`library-link-${ROUTES.PALS}`}
          onPress={() => navigation.navigate(ROUTES.PALS)}
        />
        <WorkspaceLink
          title="Models"
          label="The engine behind the idea"
          icon="cube-outline"
          description="Discover models, manage downloads and choose what powers your conversations."
          meta={`${modelStore.availableModels.length} available`}
          testID={`library-link-${ROUTES.MODELS}`}
          onPress={() => navigation.navigate(ROUTES.MODELS)}
        />
      </View>
      <ThreadSection
        title="Make it yours"
        description="Connect more of your world, or find the right fit for your phone.">
        <View style={styles.grid}>
          <WorkspaceLink
            title="Connections"
            icon="connection"
            description="Manage connected providers, apps and tools in Settings."
            testID={`library-link-${ROUTES.SETTINGS}`}
            onPress={() => navigation.navigate(ROUTES.SETTINGS)}
          />
          <WorkspaceLink
            title="Model benchmarks"
            icon="speedometer"
            description="Run a comparison on your device and explore your saved results."
            testID={`library-link-${ROUTES.BENCHMARK}`}
            onPress={() => navigation.navigate(ROUTES.BENCHMARK)}
          />
        </View>
      </ThreadSection>
    </ThreadPage>
  );
});
const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 16},
});
