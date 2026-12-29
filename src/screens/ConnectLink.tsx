import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, Linking, Text} from 'react-native';
import {SuprButton, SuprInput, useSuprTheme} from '../components/SuprSurface';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {
  type Account,
  type Invite,
  connectService,
  invite,
  serviceOrigin,
  loadInvite,
  storeInvite,
  ConnectionIssue,
} from '../services/composio/connectLink';
import {isContentNetworkAllowed} from '../services/privacy/contentPolicy';
import {PAGE, type Source} from '../services/connections/source';

const apps = [
  {slug: 'github', title: 'GitHub', icon: 'github'},
  {slug: 'googledrive', title: 'Google Drive', icon: 'google-drive'},
  {slug: 'notion', title: 'Notion', icon: 'notebook-outline'},
] as const;

export function ConnectLink({
  profile,
  browse,
  reading,
}: {
  profile?: string;
  browse: (source: Source) => void;
  reading: boolean;
}) {
  const {colors} = useSuprTheme();
  const muted = {color: colors.textMuted};
  const [server, setServer] = useState('');
  const [code, setCode] = useState('');
  const [saved, setSaved] = useState<Invite>();
  const [accounts, show] = useState<Account[]>([]);
  const [message, tell] = useState('');
  const [working, busy] = useState(true);
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const run = useCallback(
    async (work: (signal: AbortSignal) => Promise<void>) => {
      if (!mounted.current || active.current) return;
      const request = new AbortController();
      active.current = request;
      busy(true);
      tell('');
      try {
        await work(request.signal);
      } catch (err) {
        if (!request.signal.aborted) {
          tell(
            err instanceof ConnectionIssue
              ? err.message
              : 'Couldn’t connect. Check the server and try again.',
          );
        }
      } finally {
        if (active.current === request) {
          active.current = null;
          busy(false);
        }
      }
    },
    [],
  );
  // This panel only mounts after the user opens it. Returning from the
  // browser remounts it. Trust the service directory, never a callback URL.
  const refresh = useCallback(
    () =>
      run(async signal => {
        show([]);
        const value = await loadInvite(profile);
        if (signal.aborted) return;
        setSaved(value);
        if (value) {
          const list = await connectService(value).accounts(signal);
          if (!signal.aborted) show(list);
        }
      }),
    [profile, run],
  );
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);

  const draft = invite(server, code);
  const disabled = working || reading;
  const service = saved && connectService(saved);
  return (
    <>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
          {message}
        </Text>
      )}
      {working && <Text style={muted}>Checking access…</Text>}
      {saved && service ? (
        <>
          <Text style={muted}>
            {saved.origin} · This service can see the results. Each read uses
            its Composio allowance.
          </Text>
          {accounts.map(item => {
            const source = service.source(item);
            return (
              <React.Fragment key={item.connectedAccountId}>
                <WorkspaceLink
                  title={source.title}
                  description={'Review up to ' + PAGE + ' items'}
                  icon="book-open-page-variant-outline"
                  disabled={disabled}
                  onPress={() => browse(source)}
                />
                <SuprButton
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onPress={() =>
                    Alert.alert(
                      'Disconnect ' + source.title + '?',
                      'This removes access through this service on all your devices. Your saved knots stay on this phone.',
                      [
                        {text: 'Cancel', style: 'cancel'},
                        {
                          text: 'Disconnect',
                          style: 'destructive',
                          onPress: () =>
                            run(async signal => {
                              await service.disconnect(item, signal);
                              if (!signal.aborted)
                                show(current =>
                                  current.filter(a => a !== item),
                                );
                            }),
                        },
                      ],
                    )
                  }>
                  Disconnect
                </SuprButton>
              </React.Fragment>
            );
          })}
          {apps
            .filter(
              app => !accounts.some(item => item.toolkitSlug === app.slug),
            )
            .map(app => (
              <WorkspaceLink
                key={app.slug}
                title={'Connect ' + app.title}
                description="Review permissions in your browser"
                icon={app.icon}
                disabled={disabled}
                onPress={() =>
                  run(async signal => {
                    const url = await service.link(app.slug, signal);
                    if (signal.aborted || !isContentNetworkAllowed()) return;
                    tell(
                      'Finish in your browser, then return here. Refresh if needed.',
                    );
                    await Linking.openURL(url);
                  })
                }
              />
            ))}
          <SuprButton disabled={disabled} onPress={refresh}>
            Refresh apps
          </SuprButton>
          <SuprButton
            disabled={disabled}
            variant="ghost"
            size="sm"
            onPress={() =>
              Alert.alert(
                'Forget this invitation?',
                'This clears your code on this phone. Disconnect apps first if you also want to revoke access.',
                [
                  {text: 'Cancel', style: 'cancel'},
                  {
                    text: 'Forget',
                    onPress: () =>
                      run(async signal => {
                        await storeInvite(profile);
                        if (signal.aborted) return;
                        setSaved(undefined);
                        show([]);
                      }),
                  },
                ],
              )
            }>
            Forget invitation
          </SuprButton>
        </>
      ) : !working ? (
        <>
          <Text style={muted}>
            Use the invitation from a service you trust. Your code stays in
            secure storage and goes only to that server. It can read results
            from apps you authorize.
          </Text>
          <SuprInput
            label="Service URL"
            placeholder="https://…"
            keyboardType="url"
            autoCapitalize="none"
            value={server}
            onChangeText={v => {
              setServer(v);
              setCode('');
            }}
            error={
              server && !serviceOrigin(server)
                ? 'Enter an HTTPS address like https://threads.example.'
                : undefined
            }
          />
          <SuprInput
            label="Personal access code"
            secureTextEntry
            autoCapitalize="none"
            value={code}
            error={
              serviceOrigin(server) && code && !draft
                ? 'Paste the full invitation code.'
                : undefined
            }
            onChangeText={setCode}
          />
          <SuprButton
            disabled={!draft}
            onPress={() =>
              draft &&
              run(async signal => {
                const list = await connectService(draft).accounts(signal);
                if (signal.aborted) return;
                await storeInvite(profile, draft);
                if (signal.aborted) return;
                setCode('');
                setServer('');
                setSaved(draft);
                show(list);
              })
            }>
            Use invitation
          </SuprButton>
          <Text style={muted}>
            No invitation? Use My project with your own Composio key.
          </Text>
        </>
      ) : null}
    </>
  );
}
