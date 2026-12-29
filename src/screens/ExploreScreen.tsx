import React, {useState} from 'react';
import {Keyboard, StyleSheet, Text} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ThreadAvatar} from '../components/ThreadAvatar';
import {ThreadPage} from '../components/ThreadScaffold';
import {ThreadReveal} from '../components/ThreadReveal';
import {Sheet} from '../components/Sheet';
import {assistant, avatar, pages} from './SettingsScreen/destinations';
import {standalone} from '../config/distribution';
import {ThreadSearch} from '../components/ThreadTabs';
import {threadGlass} from '../theme/threadGlass';
import {useSuprTheme} from '../components/SuprSurface';
import {getWorkspaceDestinations} from '../navigation/destinations';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {ROUTES} from '../utils/navigationConstants';

type Tool = {
  route: string;
  title: string;
  icon: string;
  description: string;
  keywords?: string;
  section?: string;
};

const personal = getWorkspaceDestinations(__PHONE_AGENT__);
const shortcuts: Tool[] = [
  {
    title: 'Settings',
    icon: 'cog-outline',
    description: 'Assistant, appearance and privacy',
    route: ROUTES.SETTINGS,
    section: 'home',
    keywords: 'preferences',
  },
  ...personal
    .filter(t => t.route === ROUTES.MEMORIES)
    .map(t => ({
      ...t,
      description: 'Review what your assistant remembers',
      keywords: 'memory facts',
    })),
];

const tools: Tool[] = [
  {
    title: 'Skills',
    icon: 'slash-forward',
    description: 'Reuse instructions in chat',
    route: ROUTES.SKILLS,
    keywords: 'assistant commands prompts',
  },
  {
    title: 'Assistant styles',
    icon: 'creation',
    description: 'Choose how Task Thread responds',
    route: ROUTES.PALS,
    keywords: 'personas pals',
  },
  ...personal.filter(
    t =>
      t.route !== ROUTES.PROJECTS &&
      t.route !== ROUTES.SPACES &&
      t.route !== ROUTES.MEMORIES,
  ),
  {
    title: 'Benchmarks',
    icon: 'speedometer',
    description: 'Compare performance on this device',
    route: ROUTES.BENCHMARK,
    keywords: 'speed',
  },
];

// These features already have a home. Search goes straight to that destination.
const locations: Tool[] = [
  {
    title: 'Reading inbox',
    icon: 'inbox-outline',
    description: 'Inbox · Reading',
    route: ROUTES.ACTIVITY,
    section: 'inbox',
    keywords: 'rss feeds atom newsletters sources public web articles PDF',
  },
  {
    title: 'Mail',
    icon: 'email-outline',
    description: 'Connect or manage your mailbox',
    route: ROUTES.ACTIVITY,
    section: 'email',
    keywords: 'email login sign in imap',
  },
  {
    title: 'Connections',
    icon: 'connection',
    description: 'Add · Connections',
    route: ROUTES.ACTIVITY,
    section: 'connections',
    keywords: 'composio mcp integrations connected apps',
  },
  {
    title: 'Ideas',
    icon: 'lightbulb-outline',
    description: 'Inbox · Ideas',
    route: ROUTES.ACTIVITY,
    section: 'ideas',
    keywords: 'suggestions matches',
  },
  {
    title: 'Today',
    icon: 'calendar-today',
    description: 'Inbox · Today',
    route: ROUTES.ACTIVITY,
    section: 'today',
    keywords: 'approvals',
  },
  {
    title: 'Notebook',
    icon: 'notebook-outline',
    description: 'Library · Notebook',
    route: ROUTES.WORKSPACE,
    section: 'notebook',
    keywords: 'notes knots threads tags export',
  },
  {
    title: 'Files',
    icon: 'file-outline',
    description: 'Library · Files',
    route: ROUTES.WORKSPACE,
    section: 'files',
    keywords: 'documents spaces',
  },
  {
    title: 'Media',
    icon: 'image-outline',
    description: 'Library · Media',
    route: ROUTES.WORKSPACE,
    section: 'media',
    keywords: 'images recordings',
  },
  {
    title: 'Projects',
    icon: 'folder-outline',
    description: 'Library · Projects',
    route: ROUTES.WORKSPACE,
    section: 'overview',
    keywords: 'tasks agreements',
  },
  avatar,
  {
    title: 'Dots',
    icon: 'dots-hexagon',
    description: 'Home · More capture options',
    route: ROUTES.THREAD,
    section: 'dots',
  },
  {
    title: 'Capture',
    icon: 'microphone-outline',
    description: 'Add · Voice',
    route: ROUTES.CAPTURE,
    keywords: 'record transcribe voice conversation',
  },
  assistant,
  pages.appearance,
  pages.privacy,
  ...(!standalone
    ? [
        {
          title: 'Account & sync',
          icon: 'cloud-sync-outline',
          description: 'Manage sync and sharing',
          route: ROUTES.LIBRARY,
          section: 'account',
          keywords: 'firebase cloud sharing sign in',
        },
      ]
    : []),
  pages.advanced,
  {
    title: 'Help & knowledge base',
    icon: 'help-circle-outline',
    description: 'Find a guide or troubleshoot an issue',
    keywords: 'support guide instructions',
    route: ROUTES.KNOWLEDGE_BASE,
  },
  {
    title: 'About Task Thread',
    icon: 'information-outline',
    description: 'Version, license and credits',
    route: ROUTES.APP_INFO,
    keywords: 'mit open source',
  },
];

const index = [
  ...shortcuts,
  ...tools.map(t => ({...t, keywords: 'tools ' + (t.keywords ?? '')})),
  ...locations,
].map(tool => ({
  tool,
  // Search a preference by name without echoing the generic Settings link.
  terms: [
    tool.title,
    tool.keywords,
    tool.section === 'home' ? '' : tool.description,
  ]
    .join(' ')
    .toLowerCase(),
}));

export function ExploreScreen() {
  const navigation = useNavigation<any>();
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
  const [query, setQuery] = useState('');
  const [showTools, setShowTools] = useState(false);
  const term = query.trim().toLowerCase();
  const words = term.split(/\s+/);
  const results = term
    ? index
        .filter(({terms}) => words.every(word => terms.includes(word)))
        .map(({tool}) => tool)
    : shortcuts;

  function link(item: Tool) {
    return (
      <WorkspaceLink
        key={item.title}
        title={item.title}
        description={item.description}
        icon={item.icon}
        onPress={() => {
          Keyboard.dismiss();
          setShowTools(false);
          if (item.section)
            navigation.navigate(item.route, {section: item.section});
          else navigation.navigate(item.route);
        }}
      />
    );
  }

  return (
    <ThreadPage
      tabRoute={ROUTES.EXPLORE}
      title="More"
      testID="explore-screen"
      leading={<ThreadAvatar live size={44} paused />}>
      <ThreadSearch
        value={query}
        onChange={setQuery}
        hint="Find a feature or setting"
      />
      {results.length ? (
        <ThreadReveal
          style={[
            styles.group,
            {
              backgroundColor: glass.fill,
              borderColor: glass.edge,
              borderTopColor: glass.shine,
            },
          ]}>
          {results.map(link)}
          {!term && (
            <WorkspaceLink
              title="Tools"
              description="Skills, styles and routines"
              icon="toolbox-outline"
              onPress={() => {
                Keyboard.dismiss();
                setShowTools(true);
              }}
            />
          )}
        </ThreadReveal>
      ) : (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          No matches. Try “notes”, “mail” or “sync”.
        </Text>
      )}
      {showTools && (
        <Sheet title="Tools" isVisible onClose={() => setShowTools(false)}>
          <Sheet.ScrollView contentContainerStyle={styles.tools}>
            {tools.map(link)}
          </Sheet.ScrollView>
        </Sheet>
      )}
    </ThreadPage>
  );
}
const styles = StyleSheet.create({
  group: {padding: 6, borderRadius: 20, borderWidth: 1},
  tools: {paddingHorizontal: 16, paddingBottom: 20},
});
