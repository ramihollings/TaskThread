import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {StyleSheet, Text} from 'react-native';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../components/Sheet';
import {ConnectLink} from './ConnectLink';
import {ConnectionIssue} from '../services/composio/connectLink';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
  SuprTabs,
  SuprTabsList,
  SuprTabsTrigger,
} from '../components/SuprSurface';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {useScreenVisible} from '../hooks/useScreenVisible';
import {composioSources} from '../services/connections/composio';
import {mcpSource} from '../services/connections/mcp';
import {
  PAGE,
  type Candidate,
  type Source,
} from '../services/connections/source';
import {
  McpAuthRequiredError,
  ResourcesUnavailableError,
} from '../services/mcp/client';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../services/privacy/contentPolicy';
import {interests} from '../services/interests/store';
import {buildMatcher, reason} from '../services/notebook/discovery';
import {personalCloud} from '../store/PersonalCloudStore';
import {KnotReview} from './KnotReview';
import {composioStore as project} from '../store/ComposioStore';
import {threadHubStore} from '../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../store/WorkspaceSyncStore';
import {ComposioSection} from './SettingsScreen/ComposioSection';

type Setup = 'link' | 'project' | undefined;
export const Connections = observer(({onClose}: {onClose: () => void}) => {
  const {colors} = useSuprTheme();
  const visible = useScreenVisible();
  const [setup, showSetup] = useState<Setup>();
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const profile = threadHubStore.user?.uid;
  const syncs =
    sync.enabled &&
    sync.includeInterests &&
    !!profile &&
    sync.owner === profile;
  const accounts = project.connections.map(c => [
    c.connectedAccountId,
    c.status,
  ]);
  // Drop the session, token and unsaved excerpts on lock, blur or account change.
  return (
    <Sheet
      isVisible
      title="Connections"
      snapPoints={['85%', '96%']}
      onClose={onClose}>
      {visible &&
        (allowed ? (
          <Reader
            key={JSON.stringify([
              profile,
              syncs,
              personalCloud.enabled,
              personalCloud.host,
              project.hasApiKey,
              accounts,
            ])}
            syncs={syncs}
            profile={profile}
            setup={setup}
            showSetup={showSetup}
          />
        ) : (
          <Text style={[styles.panel, {color: colors.text}]}>
            Connections are paused. Your saved knots still work offline. To read
            a new source, turn off Stay on this device in Settings.
          </Text>
        ))}
    </Sheet>
  );
});

type Page = 'sources' | 'mcp' | 'list' | 'review';

const Reader = observer(
  ({
    syncs,
    setup,
    showSetup,
    profile,
  }: {
    syncs: boolean;
    setup: Setup;
    showSetup: (value: Setup) => void;
    profile?: string;
  }) => {
    const {colors} = useSuprTheme();
    const [page, setPage] = useState<Page>('sources');
    const [address, setAddress] = useState('');
    const [token, setToken] = useState('');
    const [origin, setOrigin] = useState('');
    const [items, setItems] = useState<Candidate[]>([]);
    const [preview, setPreview] = useState('');
    const [message, setMessage] = useState('');
    const [pending, setPending] = useState(false);
    const session = useRef<AbortController | null>(null);
    const lock = useRef(false);
    const muted = {color: colors.textMuted};
    const heading = [styles.heading, {color: colors.text}];
    useEffect(() => {
      void interests.load();
      return () => session.current?.abort();
    }, []);

    function back() {
      setMessage('');
      setPreview('');
      if (page === 'review' && !lock.current) {
        setPage('list');
        return;
      }
      session.current?.abort();
      session.current = null;
      lock.current = false;
      setPending(false);
      setItems([]);
      setToken('');
      setAddress('');
      setPage('sources');
    }

    // A single scope owns both the list and any explicitly selected reads.
    async function run(
      action: (signal: AbortSignal) => Promise<void>,
      fallback: string,
    ) {
      if (lock.current) return;
      lock.current = true;
      setPending(true);
      setMessage('');
      const request = session.current ?? new AbortController();
      session.current = request;
      try {
        await action(request.signal);
      } catch (error) {
        if (request.signal.aborted) return;
        setMessage(
          error instanceof ConnectionIssue
            ? error.message
            : error instanceof ResourcesUnavailableError
              ? 'This server needs to offer MCP text resources (2025-06-18). Chat tools are separate.'
              : error instanceof McpAuthRequiredError
                ? 'Check the bearer token for this server. OAuth sign-in is unavailable here.'
                : fallback,
        );
      } finally {
        if (!request.signal.aborted) {
          lock.current = false;
          setPending(false);
        }
      }
    }

    function browse(source: Source) {
      return run(async signal => {
        const results = await source.list(signal);
        if (signal.aborted) return;
        setOrigin(source.title);
        setItems(results);
        setAddress('');
        setToken('');
        setPage('list');
      }, 'Couldn’t read this source. Check access and try again.');
    }

    function review(item: Candidate) {
      return run(async signal => {
        const text = await item.preview(signal);
        if (signal.aborted) return;
        setPreview(text);
        setPage('review');
      }, 'Couldn’t read this item. Choose a single text resource under 1 MB.');
    }

    const {notes, saved} = interests.data;
    const match = useMemo(
      () => (items.length ? buildMatcher({notes, saved}) : undefined),
      [items, notes, saved],
    );
    const ranked = useMemo(
      () =>
        items
          .map(item => ({item, hit: match?.(item.title, item.summary)}))
          .sort((a, b) => (b.hit?.score ?? 0) - (a.hit?.score ?? 0)),
      [items, match],
    );
    const [title, , ...body] = preview.split('\n');
    function save(note: string) {
      return run(async signal => {
        if (
          signal.aborted ||
          !note ||
          interests.data.notes.some(n => n.text === note)
        )
          return;
        await interests.capture(note);
        if (signal.aborted) return;
        setPreview('');
        setPage('list');
        setMessage(
          'Saved as a knot. Find it in Notebook or ask about it on Home.',
        );
      }, 'Couldn’t save. Check space in Notebook and try again.');
    }

    const apps = composioSources(project);
    const mcp = address ? mcpSource(address, token) : null;
    const refresh = () =>
      run(async signal => {
        await project.refreshConnections();
        if (signal.aborted) return;
        if (project.status === 'error') throw Error();
        if (!composioSources(project).length)
          setMessage('Connect GitHub, Drive or Notion to your project first.');
      }, 'Couldn’t refresh your apps. Check your project key.');
    return (
      <Sheet.ScrollView key={page} contentContainerStyle={styles.panel}>
        {(page !== 'sources' || pending) && (
          <SuprButton
            variant="ghost"
            size="sm"
            onPress={back}
            disabled={pending && page === 'review'}>
            {pending && page !== 'review'
              ? 'Cancel'
              : page === 'review'
                ? 'Back to results'
                : setup === 'link'
                  ? 'Back to apps'
                  : 'All sources'}
          </SuprButton>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
            {message}
          </Text>
        )}
        {page === 'sources' && setup && (
          <>
            {!pending && (
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => {
                  setMessage('');
                  showSetup(undefined);
                }}>
                All sources
              </SuprButton>
            )}
            <SuprTabs
              value={setup}
              onValueChange={v => {
                if (!pending) {
                  setMessage('');
                  showSetup(v === 'link' ? 'link' : 'project');
                }
              }}>
              <SuprTabsList>
                <SuprTabsTrigger value="link" label="Connect Link" />
                <SuprTabsTrigger value="project" label="My project" />
              </SuprTabsList>
            </SuprTabs>
            {setup === 'project' ? (
              <ComposioSection embedded reader />
            ) : (
              <ConnectLink
                profile={profile}
                reading={pending}
                browse={browse}
              />
            )}
          </>
        )}
        {page === 'sources' && !setup && (
          <>
            <Text style={muted}>
              Review a source before saving. Reads use your own accounts and may
              cost money.
            </Text>
            {apps.map((source, i) => (
              <WorkspaceLink
                key={i}
                title={source.title}
                description={'Up to ' + PAGE + ' results · 1 Composio call'}
                icon="book-open-page-variant-outline"
                disabled={pending}
                onPress={() => browse(source)}
              />
            ))}
            {project.hasApiKey && (
              <SuprButton disabled={pending} onPress={refresh}>
                Refresh connected apps
              </SuprButton>
            )}
            <WorkspaceLink
              icon="apps"
              title={
                project.hasApiKey
                  ? 'Manage Composio'
                  : 'GitHub, Drive or Notion'
              }
              description={
                project.hasApiKey
                  ? 'Add or disconnect accounts'
                  : 'Use a Connect Link invitation or your own project'
              }
              disabled={pending}
              onPress={() => showSetup(project.hasApiKey ? 'project' : 'link')}
            />
            <WorkspaceLink
              title="MCP server"
              icon="server-outline"
              description="Read text from a trusted server"
              disabled={pending}
              onPress={() => {
                setPage('mcp');
                setMessage('');
              }}
            />
          </>
        )}
        {page === 'mcp' && (
          <>
            <Text style={heading}>Read from an MCP server</Text>
            <Text style={muted}>
              Use a trusted public HTTPS endpoint with Streamable HTTP. Use a
              read-only token for this server if required. Closing Connections
              clears it.
            </Text>
            <SuprInput
              label="Server URL"
              placeholder="https://…/mcp"
              autoCapitalize="none"
              keyboardType="url"
              value={address}
              onChangeText={value => {
                setAddress(value);
                setToken('');
              }}
              editable={!pending}
              error={
                address && !mcp
                  ? 'Use HTTPS without credentials, query or fragment.'
                  : undefined
              }
            />
            <SuprInput
              label="Bearer token (optional)"
              secureTextEntry
              autoCapitalize="none"
              value={token}
              onChangeText={setToken}
              editable={!pending}
            />
            <SuprButton
              disabled={pending || !mcp}
              onPress={() => mcp && browse(mcp)}>
              List text resources
            </SuprButton>
          </>
        )}
        {page === 'list' && (
          <>
            <Text style={heading}>{origin}</Text>
            <Text style={muted}>
              {items.length
                ? ranked[0]?.hit
                  ? 'Matches from the first page appear first. I compared these results on your device.'
                  : 'Choose an item to review. Only the first page is shown.'
                : 'No readable items on the first page.'}
            </Text>
            {ranked.map(({item, hit}, i) => (
              <WorkspaceLink
                key={i}
                title={item.title}
                description={
                  hit
                    ? 'Matched ' + reason(hit) + ' · ' + item.detail
                    : item.detail
                }
                icon="text-box-outline"
                disabled={pending}
                onPress={() => review(item)}
              />
            ))}
          </>
        )}
        {page === 'review' && (
          <KnotReview
            preview={preview}
            match={match?.(title, body.join(' '))}
            syncs={syncs}
            pending={pending}
            save={save}
          />
        )}
        {pending && (
          <Text accessibilityLiveRegion="polite" style={muted}>
            {page === 'review' ? 'Saving…' : 'Reading…'}
          </Text>
        )}
      </Sheet.ScrollView>
    );
  },
);

const styles = StyleSheet.create({
  panel: {padding: 20, paddingBottom: 56, gap: 14},
  heading: {fontSize: 20, fontWeight: '700'},
});
