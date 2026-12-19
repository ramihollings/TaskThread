import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../components/Sheet';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../components/SuprSurface';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {useScreenVisible} from '../hooks/useScreenVisible';
import {composioSources} from '../services/connections/composio';
import {mcpSource} from '../services/connections/mcp';
import {
  noteText,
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
import {noteEntry, related, storyEntry} from '../services/notebook/recall';
import {composioStore as project} from '../store/ComposioStore';
import {threadHubStore} from '../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../store/WorkspaceSyncStore';
import {ComposioSection} from './SettingsScreen/ComposioSection';

export const Connections = observer(({onClose}: {onClose: () => void}) => {
  const {colors} = useSuprTheme();
  const visible = useScreenVisible();
  const [setup, showSetup] = useState(false);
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
          setup ? (
            <Sheet.ScrollView contentContainerStyle={styles.panel}>
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => showSetup(false)}>
                All sources
              </SuprButton>
              <ComposioSection embedded reader />
            </Sheet.ScrollView>
          ) : (
            <Reader
              key={JSON.stringify([
                profile,
                syncs,
                project.hasApiKey,
                accounts,
              ])}
              syncs={syncs}
              setup={() => showSetup(true)}
            />
          )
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
  ({syncs, setup}: {syncs: boolean; setup: () => void}) => {
    const {colors} = useSuprTheme();
    const [page, setPage] = useState<Page>('sources');
    const [address, setAddress] = useState('');
    const [token, setToken] = useState('');
    const [origin, setOrigin] = useState('');
    const [items, setItems] = useState<Candidate[]>([]);
    const [preview, setPreview] = useState('');
    const [thread, setThread] = useState('');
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
      setThread('');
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
          error instanceof ResourcesUnavailableError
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
        setThread('');
        setPage('review');
      }, 'Couldn’t read this item. Choose a single text resource under 1 MB.');
    }

    const note = noteText(preview, thread);
    const duplicate = !!note && interests.data.notes.some(n => n.text === note);
    function save() {
      return run(async signal => {
        if (signal.aborted || !note || duplicate || !interests.ready) return;
        await interests.capture(note);
        if (signal.aborted) return;
        setPreview('');
        setThread('');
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
                : 'All sources'}
          </SuprButton>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
            {message}
          </Text>
        )}
        {page === 'sources' && (
          <>
            <Text style={heading}>Bring a source into a thread</Text>
            <Text style={muted}>
              Preview one item, then keep what matters as a knot. Reads use your
              own accounts and may cost money. Nothing runs on a schedule.
            </Text>
            <WorkspaceLink
              title="MCP server"
              icon="server-outline"
              description="Read text from a trusted server directly."
              disabled={pending}
              onPress={() => {
                setPage('mcp');
                setMessage('');
              }}
            />
            <Text style={heading}>Composio</Text>
            <Text style={muted}>
              GitHub stars, recent Drive files and Notion pages. Each list uses
              one tool call on your project.
            </Text>
            {apps.map((source, i) => (
              <WorkspaceLink
                key={i}
                title={source.title}
                description={'Load up to ' + PAGE + ' titles and details'}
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
            <SuprButton
              variant={project.hasApiKey ? 'ghost' : 'secondary'}
              disabled={pending}
              onPress={setup}>
              {project.hasApiKey
                ? 'Manage Composio'
                : 'Connect my Composio project'}
            </SuprButton>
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
                ? 'Choose an item to review. Only the first page is shown.'
                : 'No readable items on the first page.'}
            </Text>
            {items.map((item, i) => (
              <WorkspaceLink
                key={i}
                title={item.title}
                description={item.detail}
                icon="text-box-outline"
                disabled={pending}
                onPress={() => review(item)}
              />
            ))}
          </>
        )}
        {page === 'review' && (
          <>
            <Text style={heading}>Review this knot</Text>
            <Text style={muted}>
              {syncs
                ? 'Saved notes sync with Firebase.'
                : 'Saves to Notebook on this device.'}{' '}
              Keep only text you have permission to save.
            </Text>
            <SuprCard>
              <Text selectable style={{color: colors.text}}>
                {note || preview}
              </Text>
            </SuprCard>
            <SuprInput
              label="Thread (optional)"
              placeholder="#topic"
              value={thread}
              autoCapitalize="none"
              onChangeText={setThread}
              editable={!pending}
              error={
                !note
                  ? 'One tag, up to 40 letters, digits, underscores or dashes.'
                  : undefined
              }
            />
            {!thread && (
              <SuggestedThread preview={preview} select={setThread} />
            )}
            <SuprButton
              disabled={!note || pending || duplicate || !interests.ready}
              onPress={save}>
              {duplicate ? 'Already in Notebook' : 'Save knot'}
            </SuprButton>
          </>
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

const SuggestedThread = observer(
  ({preview, select}: {preview: string; select: (tag: string) => void}) => {
    const {colors} = useSuprTheme();
    // Compare the actual title and excerpt, never a shared provider name or URL.
    const [title, , ...rest] = preview.split('\n');
    const item = noteEntry({
      id: '',
      text: [title, ...rest].join(' '),
      updated: 0,
    });
    const match = related(item, [
      ...interests.data.notes.map(noteEntry),
      ...interests.data.saved.map(storyEntry),
    ]).find(
      hit =>
        hit.entry.tags.length && item.terms.has(hit.why) && hit.why.length >= 4,
    );
    const tag = match?.entry.tags[0];
    if (!match || !tag || !noteText(preview, tag)) return null;
    return (
      <View>
        <Text style={{color: colors.textMuted}}>
          “{match.why}” also appears in {tag}.
        </Text>
        <SuprButton size="sm" variant="ghost" onPress={() => select(tag)}>
          {'Connect to ' + tag}
        </SuprButton>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  panel: {padding: 20, paddingBottom: 56, gap: 14},
  heading: {fontSize: 20, fontWeight: '700'},
});
