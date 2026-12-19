import React, {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ThreadAvatar} from '../components/ThreadAvatar';
import {
  MoreOptions,
  ThreadPage,
  ThreadSection,
} from '../components/ThreadScaffold';
import {ThreadSearch} from '../components/ThreadTabs';
import {useSuprTheme} from '../components/SuprSurface';
import {getWorkspaceDestinations} from '../navigation/destinations';
import {AccountLink, SettingsButton} from '../navigation/WorkspaceControls';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {ROUTES} from '../utils/navigationConstants';
import {Connections} from './Connections';
import {AgreementEntry} from './WorkspaceHome/Agreements';

type Feature = {
  title: string;
  icon: string;
  description: string;
  keywords?: string;
  open: () => void;
};

export function ExploreScreen() {
  const navigation = useNavigation<any>();
  const {colors} = useSuprTheme();
  const [query, setQuery] = useState('');
  const [connections, showConnections] = useState(false);
  const [review, setReview] = useState(false);
  const term = query.trim().toLowerCase();
  const link = (
    title: string,
    icon: string,
    description: string,
    route: string,
    section?: string,
    keywords?: string,
  ): Feature => ({
    title,
    icon,
    description,
    keywords,
    open: () => navigation.navigate(route, section ? {section} : undefined),
  });
  const groups: [string, Feature[]][] = [
    [
      'Capture & remember',
      [
        link(
          'Reading inbox',
          'inbox-outline',
          'RSS, email, newsletters, articles and PDFs.',
          ROUTES.ACTIVITY,
          'inbox',
          'mailbox sign in login atom feeds web links files',
        ),
        link(
          'Notebook',
          'notebook-outline',
          'Saved notes, links and highlights.',
          ROUTES.WORKSPACE,
          'notebook',
          'knots threads tags',
        ),
        {
          title: 'Connections',
          icon: 'connection',
          description: 'Review items from other apps.',
          keywords: 'composio mcp sources',
          open: () => showConnections(true),
        },
        link(
          'Capture',
          'microphone-outline',
          'Record with consent or import audio.',
          ROUTES.CAPTURE,
          undefined,
          'meeting recording transcribe transcript',
        ),
        link(
          'Dots',
          'dots-hexagon',
          'Revisit short thoughts and tags.',
          ROUTES.THREAD,
          'dots',
        ),
      ],
    ],
    [
      'Files & media',
      [
        link(
          'Files',
          'file-outline',
          'Documents attached to projects.',
          ROUTES.WORKSPACE,
          'files',
        ),
        link(
          'Media',
          'image-outline',
          'Chat images and audio recordings.',
          ROUTES.WORKSPACE,
          'media',
        ),
        link(
          'Documents',
          'text-box-search-outline',
          'Manage documents for chat search.',
          ROUTES.DOCUMENTS,
        ),
      ],
    ],
    [
      'Plan & follow up',
      [
        {
          title: 'My agreements',
          icon: 'clipboard-check-outline',
          description: 'Draft a recap, check evidence or invite a reviewer.',
          open: () => setReview(true),
        },
        link(
          'Today',
          'calendar-today',
          'Approvals, tasks and conversations.',
          ROUTES.ACTIVITY,
          'today',
        ),
        link(
          'Feed',
          'rss',
          'Follow topics and RSS sources.',
          ROUTES.ACTIVITY,
          'feed',
        ),
        link(
          'Ideas',
          'lightbulb-outline',
          'Explore suggestions for your next step.',
          ROUTES.ACTIVITY,
          'ideas',
        ),
        ...getWorkspaceDestinations(__PHONE_AGENT__).map(item => ({
          ...item,
          open: () =>
            navigation.navigate(
              item.route,
              item.route === ROUTES.PROJECTS ? {all: true} : undefined,
            ),
        })),
      ],
    ],
    [
      'Chat & assistant tools',
      [
        link(
          'Chat',
          'message-text-outline',
          'Ask a local or connected model.',
          ROUTES.CHAT,
        ),
        link(
          'Voice conversation',
          'waveform',
          'Talk hands-free with your assistant.',
          ROUTES.VOICE_CONVERSATION,
        ),
        link(
          'Assistant settings',
          'tune-variant',
          'Models, providers and Hugging Face downloads.',
          ROUTES.MODELS,
        ),
        link(
          'Assistant styles',
          'creation',
          'Customize how Task Thread responds.',
          ROUTES.PALS,
        ),
        link(
          'Skills',
          'slash-forward',
          'Reuse instructions with slash commands.',
          ROUTES.SKILLS,
        ),
        link(
          'Benchmarks',
          'speedometer',
          'Compare model performance on this phone.',
          ROUTES.BENCHMARK,
        ),
      ],
    ],
    [
      'Settings & help',
      [
        link(
          'Settings',
          'cog-outline',
          'Privacy, avatar, voices and API keys.',
          ROUTES.SETTINGS,
        ),
        link(
          'Help & knowledge base',
          'help-circle-outline',
          'Read guides and troubleshooting tips.',
          ROUTES.KNOWLEDGE_BASE,
        ),
        link(
          'About Task Thread',
          'information-outline',
          'Check your version and app information.',
          ROUTES.APP_INFO,
        ),
      ],
    ],
  ];
  const words = term.split(/\s+/);
  const matchesQuery = (...fields: (string | undefined)[]) => {
    const text = fields.join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  };
  const matches = groups
    .map(([title, items]) => ({
      title,
      items: items.filter(item =>
        matchesQuery(title, item.title, item.description, item.keywords),
      ),
    }))
    .filter(group => group.items.length);
  const account = matchesQuery(
    'account sync firebase sign in sharing cloud hub privacy assistant',
  );
  return (
    <ThreadPage
      title="Explore"
      testID="explore-screen"
      leading={<ThreadAvatar live size={44} paused />}
      action={<SettingsButton />}>
      <ThreadSearch
        value={query}
        onChange={setQuery}
        hint="Find a feature or setting"
      />
      {matches.map(({title, items}) => {
        const rows = items.map(item => (
          <WorkspaceLink
            key={item.title}
            title={item.title}
            description={item.description}
            icon={item.icon}
            onPress={item.open}
          />
        ));
        return term || title === groups[0][0] ? (
          <ThreadSection title={title} key={title} style={styles.section}>
            <View style={[styles.group, {backgroundColor: colors.surface}]}>
              {rows}
            </View>
          </ThreadSection>
        ) : (
          <MoreOptions key={title} title={title} icon={items[0].icon}>
            {rows}
          </MoreOptions>
        );
      })}
      {account && <AccountLink />}
      {!matches.length && !account && (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          No matches. Try “inbox”, “notes” or “sync”.
        </Text>
      )}
      {connections && <Connections onClose={() => showConnections(false)} />}
      {review && <AgreementEntry onClose={() => setReview(false)} />}
    </ThreadPage>
  );
}

const styles = StyleSheet.create({
  section: {paddingHorizontal: 0, paddingVertical: 0},
  group: {padding: 6, borderRadius: 18},
});
