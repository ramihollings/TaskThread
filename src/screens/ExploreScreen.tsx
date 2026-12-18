import React, {useState} from 'react';
import {Text} from 'react-native';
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
import {AgreementEntry} from './WorkspaceHome/Agreements';

type Feature = {
  title: string;
  icon: string;
  description: string;
  open: () => void;
};

export function ExploreScreen() {
  const navigation = useNavigation<any>();
  const {colors} = useSuprTheme();
  const [query, setQuery] = useState('');
  const [review, setReview] = useState<'sample' | 'agreements'>();
  const term = query.trim().toLowerCase();
  const link = (
    title: string,
    icon: string,
    description: string,
    route: string,
    section?: string,
  ): Feature => ({
    title,
    icon,
    description,
    open: () => navigation.navigate(route, section ? {section} : undefined),
  });
  const groups: [string, Feature[]][] = [
    [
      'Review a delivery',
      [
        {
          title: 'Try a sample review',
          icon: 'play-circle-outline',
          description:
            'Compare client feedback with a design. Three saved Astra reviews, no setup.',
          open: () => setReview('sample'),
        },
        {
          title: 'My agreements',
          icon: 'clipboard-check-outline',
          description: 'Draft a recap, check evidence or invite a reviewer.',
          open: () => setReview('agreements'),
        },
      ],
    ],
    [
      'Capture & remember',
      [
        link(
          'Capture',
          'microphone-outline',
          'Save a recording with consent and transcribe meetings.',
          ROUTES.CAPTURE,
        ),
        link(
          'Notebook',
          'notebook-outline',
          'Find saved notes, links and highlights.',
          ROUTES.WORKSPACE,
          'notebook',
        ),
        link(
          'Files',
          'file-outline',
          'Browse documents attached to your projects.',
          ROUTES.WORKSPACE,
          'files',
        ),
        link(
          'Media',
          'image-outline',
          'Revisit chat images and audio recordings.',
          ROUTES.WORKSPACE,
          'media',
        ),
        link(
          'Documents',
          'text-box-search-outline',
          'Manage searchable documents for chat.',
          ROUTES.DOCUMENTS,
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
      'Plan & follow up',
      [
        link(
          'Today',
          'calendar-today',
          'Catch up on approvals, tasks and conversations.',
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
          'Ask Task Thread using a local or connected model.',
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
          'Set up models, Hugging Face downloads and providers.',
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
          'Manage privacy, avatar, voices, API keys and AI providers.',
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
  const matches = groups
    .map(([title, items]) => ({
      title,
      items: items.filter(item =>
        [title, item.title, item.description]
          .join(' ')
          .toLowerCase()
          .includes(term),
      ),
    }))
    .filter(group => group.items.length);
  const account =
    'account sync firebase sign in sharing cloud hub privacy assistant'.includes(
      term,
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
          <ThreadSection title={title} key={title}>
            {rows}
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
          No matches. Try “notes”, “voice” or “sync”.
        </Text>
      )}
      {review && (
        <AgreementEntry
          sample={review === 'sample'}
          onClose={() => setReview(undefined)}
        />
      )}
    </ThreadPage>
  );
}
