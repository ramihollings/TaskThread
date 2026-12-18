import {standalone, syncComingSoon} from '../../config/distribution';
import React, {useEffect, useState} from 'react';
import {Alert, AppState, Share, StyleSheet, Text, View} from 'react-native';
import {
  lines as termsOf,
  organize,
  questions,
} from '../../../firebase/hosting/public/recap';
import {readDrafts, writeDrafts, type Draft} from './privateDrafts';
import {ReviewReply} from './ReviewReply';
import {v4 as uuid} from 'uuid';
import {observer} from 'mobx-react-lite';
import type {
  Finding,
  OwnerCommand,
  OwnerResult,
  OwnerView,
  Replay,
} from '../../../firebase/functions/src/agreements';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {
  ResolutionEditor,
  ReviewNotes,
  type ResolutionAction,
} from './DeliveryResolution';
import {
  AgreementReminder,
  requestReminderPermission,
  syncReminder,
} from './AgreementReminder';
import {DeliveryChecklist} from './DeliveryChecklist';
import {SampleReview} from './SampleReview';
import {EvidenceReview, RecapAnalysis} from './EvidenceReview';
import {MoreOptions} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {firebaseCloudClient} from '../../services/firebase';
import {isCloudUiVisible} from '../../services/privacy/cloudVisibility';
import {threadHubStore} from '../../store/ThreadHubStore';
import {
  WorkspaceEditor,
  useWorkspaceOperation,
} from '../ProjectsScreen/TaskEditor';

const styles = StyleSheet.create({finding: {gap: 8}});
const latest = (item: OwnerView) => item.history[item.history.length - 1];
function status(item: OwnerView) {
  if (item.closedAt) return 'Closed by you';
  if (item.declinedAt) return 'Declined';
  const last = latest(item);
  if (!last.confirmedAt)
    return last.author === 'owner'
      ? 'Waiting for ' + item.reviewer
      : 'Your review requested';
  const previous = item.deliveries[item.deliveries.length - 1];
  if (previous?.revision !== item.history.length) return 'Confirmed by both';
  if (previous.exception) return 'Ready with exception';
  if (previous.correction?.reply) return 'Reply received';
  if (previous.correction) return 'Correction requested';
  return previous.findings.every(f => f === 'Matched')
    ? 'Ready to close'
    : 'Needs attention';
}

export const AgreementEntry = observer(
  ({
    initial,
    onClose,
    compact,
    resume,
    sample,
  }: {
    initial?: string;
    onClose?: () => void;
    compact?: boolean;
    resume?: Draft;
    sample?: boolean;
  }) => {
    const [open, setOpen] = useState(false);
    const user = threadHubStore.user;
    const cloud = isCloudUiVisible() && user?.provider !== 'anonymous';
    const start = () => setOpen(true);
    return (
      <>
        {onClose ? null : initial !== undefined ? (
          <SuprButton
            testID="start-recap"
            disabled={initial.length > 2000}
            onPress={start}>
            Start recap
          </SuprButton>
        ) : compact ? (
          <SuprButton size="sm" variant="ghost" onPress={start}>
            My agreements
          </SuprButton>
        ) : (
          <WorkspaceLink
            title="Agreements"
            icon="clipboard-check-outline"
            description={
              standalone
                ? 'Recap a decision or check a delivery on this device.'
                : 'Recap a decision, invite a reviewer or check a delivery.'
            }
            onPress={start}
          />
        )}
        {(open || !!onClose) && (
          <AgreementEditor
            key={user.uid + String(cloud)}
            uid={user.uid}
            cloud={cloud}
            initial={initial}
            resume={resume}
            startWithSample={sample}
            onClose={onClose ?? (() => setOpen(false))}
          />
        )}
      </>
    );
  },
);

export function AgreementEditor({
  uid,
  cloud,
  initial,
  resume,
  startWithSample = false,
  onClose,
}: {
  uid: string;
  cloud: boolean;
  initial?: string;
  resume?: Draft;
  startWithSample?: boolean;
  onClose: () => void;
}) {
  const {colors} = useSuprTheme();
  const {busy, error, perform, setError} = useWorkspaceOperation();
  const [draft, setDraft] = useState<Draft | null>(
    () =>
      resume ??
      (initial !== undefined
        ? {id: uuid(), terms: initial, reviewer: ''}
        : null),
  );
  const [unsplit, setUnsplit] = useState<string>();
  const [sample, setSample] = useState(startWithSample);
  const [preview, setPreview] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [items, setItems] = useState<OwnerView[]>();
  const [cursor, setCursor] = useState<string>();
  const [item, setItem] = useState<OwnerView>();
  const [syncNote, setSyncNote] = useState('');
  const [update, setUpdate] = useState<OwnerView>();
  const [invite, setInvite] = useState<OwnerResult['invite']>();
  const [findings, setFindings] = useState<Finding[]>([]);
  const [evidence, setEvidence] = useState('');
  const [resolution, setResolution] = useState<ResolutionAction>();
  const [preparingReplay, setPreparingReplay] = useState(false);
  const [keep, setKeep] = useState<Replay>();
  const [replay, setReplay] = useState<{check: number; data: Replay}>();
  const [checking, setChecking] = useState(false);
  const [history, setHistory] = useState(false);
  const hint = {color: colors.textMuted};
  const body = {color: colors.text};
  const save = async (
    entry: Draft,
    action: 'save' | 'delete' | 'publish' = 'save',
  ) => {
    const remaining = (await readDrafts(uid)).filter(d => d.id !== entry.id);
    if (action === 'save') remaining.unshift(entry);
    // Sharing consumes the invitation ID. Keep private work under a fresh ID.
    if (action === 'publish' && entry.check)
      remaining.unshift({...entry, id: uuid()});
    await writeDrafts(uid, remaining);
    setDrafts(remaining);
    if (action !== 'publish') select();
  };
  const select = (next?: OwnerView) => {
    setItem(next);
    setUpdate(undefined);
    setSyncNote('');
    setError(null);
    setUnsplit(undefined);
    setDraft(null);
    setInvite(undefined);
    setPreview(false);
    setChecking(false);
    setKeep(undefined);
    setPreparingReplay(false);
    setReplay(undefined);
    setResolution(undefined);
    setHistory(false);
    setEvidence('');
    setFindings([]);
  };
  // Only sync a visible shared view. Never overwrite an edit, an evidence
  // note or an in-flight write with a slower response from a previous screen.
  const watchList = !!items && items.length <= 10;
  useEffect(() => {
    if (
      !cloud ||
      sample ||
      busy ||
      draft ||
      checking ||
      resolution ||
      (!item && !watchList)
    )
      return;
    let active = AppState.currentState === 'active';
    let inFlight: AbortController | undefined;
    const sync = async () => {
      if (!active || inFlight) return;
      const read = new AbortController();
      inFlight = read;
      const timeout = setTimeout(() => read.abort(), 20000);
      try {
        const result = await firebaseCloudClient.agreement(
          uid,
          item
            ? {
                action: 'get',
                id: item.id,
                version: item.version,
                accessUntil: item.accessUntil,
                reminderVersion: item.reminderVersion,
              }
            : {action: 'list'},
          read.signal,
        );
        if (read.signal.aborted) return;
        setSyncNote('');
        if (result.unchanged) return;
        const next = result.agreement;
        if (next && item) {
          setItems(prev => prev?.map(a => (a.id === next.id ? next : a)));
          if (
            next.accessUntil !== item.accessUntil ||
            next.version !== item.version
          )
            setInvite(undefined);
          setReplay(prev =>
            prev && next.replayChecks?.includes(prev.check) ? prev : undefined,
          );
          if (next.history.length !== item.history.length) setUpdate(next);
          else setItem(next);
        } else if (result.items) {
          setItems(result.items);
          setCursor(result.after);
        }
      } catch (failure) {
        if (!active) return;
        const responseStatus = (failure as {status?: number})?.status;
        if (responseStatus === 403 || responseStatus === 401) {
          setItems(undefined);
          setCursor(undefined);
          setItem(undefined);
          setReplay(undefined);
          setUpdate(undefined);
          setInvite(undefined);
          setSyncNote(
            'Access ended. Reopen shared agreements to check your account.',
          );
        } else {
          setSyncNote('Updates paused. Reconnecting…');
        }
      } finally {
        clearTimeout(timeout);
        inFlight = undefined;
      }
    };
    const timer = setInterval(sync, item ? 15000 : 30000);
    const listener = AppState.addEventListener('change', state => {
      active = state === 'active';
      if (active) sync();
      else inFlight?.abort();
    });
    return () => {
      active = false;
      listener.remove();
      clearInterval(timer);
      inFlight?.abort();
    };
  }, [uid, cloud, sample, busy, draft, checking, resolution, item, watchList]);

  const request = (command: OwnerCommand) =>
    perform(async () => {
      if (command.action === 'scheduleReminder')
        await requestReminderPermission();
      const result = await firebaseCloudClient.agreement(uid, command);
      if (command.action === 'replay') {
        if (!result.replay) throw new Error('Private replay unavailable.');
        setReplay({check: command.check, data: result.replay});
        return;
      }
      if (command.action === 'list') {
        const list = result.items!;
        setCursor(result.after);
        setItems(prev =>
          command.after && prev
            ? [
                ...prev.filter(entry => !list.some(x => x.id === entry.id)),
                ...list,
              ]
            : list,
        );
        select();
        return;
      }
      const next = result.agreement;
      setItems(
        prev =>
          prev && [
            ...(next ? [next] : []),
            ...prev.filter(x => x.id !== command.id),
          ],
      );
      select(next);
      setInvite(result.invite);
      if (item && command.action !== 'get' && item.id === command.id) {
        await syncReminder(uid, item, next);
      }
      if (
        command.action === 'publish' &&
        draft &&
        (drafts.some(d => d.id === draft.id) || resume?.id === draft.id)
      ) {
        await save(draft, 'publish');
      }
    });
  const list = () => request({action: 'list'});
  const btn = (
    label: string,
    onPress: () => void,
    primary = false,
    disabled = false,
  ) => (
    <SuprButton
      variant={primary ? 'primary' : 'secondary'}
      disabled={busy || disabled}
      onPress={onPress}>
      {label}
    </SuprButton>
  );

  const newRecap = () => {
    select();
    setSample(false);
    setDraft({id: uuid(), terms: '', reviewer: ''});
  };
  if (sample)
    return (
      <SampleReview
        onClose={startWithSample ? onClose : () => setSample(false)}
        onStart={newRecap}
      />
    );
  const checklist = (lines: string[]) => (
    <DeliveryChecklist
      terms={lines}
      disabled={busy}
      findings={findings}
      note={evidence}
      onNote={setEvidence}
      onDecide={setFindings}
    />
  );
  const incomplete = (lines: string[]) =>
    preparingReplay ||
    !evidence.trim() ||
    !lines.length ||
    !lines.every((_, i) => findings[i]);
  const editor = () => {
    if (!draft) return null;
    const terms = termsOf(draft.terms);
    const invalid = !terms.length || terms.length > 20;
    const previous = draft.check;
    const split = organize(draft.terms);
    const prompts = questions(draft.terms);
    const matches = previous?.terms === terms.join('\n');
    if (checking)
      return (
        <>
          <Text style={hint}>
            Your recap, note and findings stay on this device.{' '}
            {previous && 'You can revisit up to five previous checks.'}
          </Text>
          <EvidenceReview
            uid={uid}
            disabled={busy}
            localOnly
            onPreparing={setPreparingReplay}
          />
          {checklist(terms)}
          {btn(
            'Save private check',
            () =>
              perform(() =>
                save({
                  ...draft,
                  ...(previous && {
                    earlier: [previous, ...(draft.earlier ?? [])].slice(0, 5),
                  }),
                  check: {
                    terms: terms.join('\n'),
                    findings,
                    note: evidence.trim(),
                  },
                }),
              ),
            true,
            incomplete(terms),
          )}
          {btn('Cancel private check', () => {
            setChecking(false);
            setPreparingReplay(false);
            setError(null);
          })}
        </>
      );
    if (preview)
      return (
        <>
          <Text style={hint}>
            Only these terms and the reviewer name will be published to
            Firebase. Both people can see revisions and saved delivery checks.
          </Text>
          {previous && (
            <Text style={hint}>
              Your private check stays on this device. The reviewer only sees
              the proposed terms.
            </Text>
          )}
          <Text style={body}>For {draft.reviewer.trim()}</Text>
          <Text selectable style={body}>
            {terms.join('\n')}
          </Text>
          {btn(
            item
              ? 'Confirm and propose changes'
              : 'Confirm and create invitation',
            () =>
              request(
                item
                  ? {
                      action: 'propose',
                      id: item.id,
                      version: item.version,
                      terms: draft.terms,
                    }
                  : {
                      action: 'publish',
                      id: draft.id,
                      terms: draft.terms,
                      reviewer: draft.reviewer,
                    },
              ),
            true,
          )}
          {btn('Edit terms', () => setPreview(false))}
        </>
      );
    return (
      <>
        <Text style={hint}>
          {item
            ? 'A change needs fresh confirmation.'
            : 'Private until you confirm. Add one checkable term per line, including currency and year where needed.'}
        </Text>
        <SuprInput
          label="Terms"
          accessibilityLabel="Terms"
          value={draft.terms}
          onChangeText={value => {
            setUnsplit(undefined);
            setDraft({...draft, terms: value});
          }}
          editable={!busy}
          multiline
          maxLength={2000}
          numberOfLines={5}
          placeholder="What did you agree to?"
        />
        {unsplit !== undefined ? (
          <SuprButton
            variant="ghost"
            size="sm"
            onPress={() => {
              setDraft({...draft, terms: unsplit});
              setUnsplit(undefined);
            }}>
            Undo split
          </SuprButton>
        ) : split !== draft.terms.trim() &&
          termsOf(split).length > terms.length &&
          termsOf(split).length <= 20 &&
          split.length <= 2000 ? (
          <SuprButton
            variant="secondary"
            onPress={() => {
              setUnsplit(draft.terms);
              setDraft({...draft, terms: split});
            }}>
            {'Split into ' + termsOf(split).length + ' checks'}
          </SuprButton>
        ) : null}
        {!!prompts.length && (
          <Text style={hint}>{'Before you share · ' + prompts.join(' ')}</Text>
        )}
        {!item && terms.length <= 20 && (
          <RecapAnalysis
            uid={uid}
            cloud={cloud}
            terms={terms}
            disabled={busy}
            onDraft={value => setDraft({...draft, terms: value})}
          />
        )}
        {terms.length > 20 ? (
          <Text style={hint}>Use up to 20 terms.</Text>
        ) : null}
        {previous && (
          <>
            <Text style={hint}>
              {matches
                ? 'Private check · On this device'
                : 'Earlier private check · Terms changed'}
            </Text>
            {matches && <ReviewReply key={draft.id} check={previous} />}
            <Text selectable style={body}>
              {previous.note}
            </Text>
            {termsOf(previous.terms).map((term, i) => (
              <Text key={i} style={body}>
                {previous.findings[i]} · {term}
              </Text>
            ))}
          </>
        )}
        {!!draft.earlier?.length && (
          <MoreOptions title="Previous checks">
            {draft.earlier.map((check, index) => (
              <View key={index} style={styles.finding}>
                <Text selectable style={body}>
                  {check.note}
                </Text>
                {termsOf(check.terms).map((term, i) => (
                  <Text key={i} style={hint}>
                    {check.findings[i]} · {term}
                  </Text>
                ))}
              </View>
            ))}
          </MoreOptions>
        )}
        {!item &&
          !invalid &&
          btn(matches ? 'Edit private check' : 'Check privately', () => {
            setEvidence(matches && previous ? previous.note : '');
            setFindings(matches && previous ? previous.findings : []);
            setChecking(true);
            setError(null);
          })}
        {!item &&
          btn(
            'Save on this device',
            () => perform(() => save(draft)),
            true,
            invalid,
          )}
        {item ? (
          cloud &&
          btn(
            'Preview for review',
            () => setPreview(true),
            true,
            invalid ||
              !draft.reviewer.trim() ||
              terms.join('\n') === latest(item).terms,
          )
        ) : (
          <MoreOptions title={cloud ? 'Invite a reviewer' : 'Reviewer details'}>
            <SuprInput
              label={
                cloud ? 'Reviewer name for sharing' : 'Reviewer name (optional)'
              }
              accessibilityLabel="Reviewer name"
              value={draft.reviewer}
              onChangeText={reviewer => setDraft({...draft, reviewer})}
              editable={!busy}
              maxLength={80}
            />
            {cloud ? (
              btn(
                'Preview for review',
                () => setPreview(true),
                false,
                invalid || !draft.reviewer.trim(),
              )
            ) : (
              <Text style={hint}>
                {standalone
                  ? syncComingSoon
                  : 'To share, sign in under Settings → Account & sync with cloud features enabled. Private drafts stay in the profile that saved them.'}
              </Text>
            )}
          </MoreOptions>
        )}
        {!item &&
          (drafts.some(d => d.id === draft.id) || resume?.id === draft.id) &&
          btn('Delete local draft', () =>
            Alert.alert('Delete this draft?', undefined, [
              {text: 'Cancel'},
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => perform(() => save(draft, 'delete')),
              },
            ]),
          )}
        {btn('Cancel', () => select(item))}
      </>
    );
  };

  const detail = (a: OwnerView) => {
    if (update)
      return (
        <>
          <Text style={body} accessibilityLiveRegion="polite">
            The terms changed on another device.
          </Text>
          {btn(
            'Review version ' + update.history.length,
            () => select(update),
            true,
          )}
        </>
      );
    const last = latest(a),
      lines = termsOf(last.terms);
    const base = {id: a.id, version: a.version};
    const done = Boolean(a.closedAt || a.declinedAt);
    const check = a.deliveries.length;
    const recent = a.deliveries[check - 1];
    const current = recent?.revision === a.history.length ? recent : undefined;
    const unresolved =
      current &&
      !current.exception &&
      current.findings.some(f => f !== 'Matched');
    if (resolution)
      return (
        <ResolutionEditor
          agreement={a}
          action={resolution}
          busy={busy}
          onCancel={() => select(a)}
          onSave={message =>
            request({...base, check, action: resolution, message})
          }
        />
      );
    if (checking)
      return (
        <>
          <Text style={hint}>
            Check version {a.history.length}. The reviewer can see the note and
            every finding you save.
          </Text>
          {current && (
            <Text style={hint}>
              This will be check {check + 1}. Earlier findings stay in history.
              Review every term again.
            </Text>
          )}
          <EvidenceReview
            uid={uid}
            disabled={busy}
            agreement={base}
            onKeep={setKeep}
            onPreparing={setPreparingReplay}
          />
          {checklist(lines)}
          {btn(
            'Save shared check',
            () =>
              request(
                keep
                  ? {
                      ...base,
                      action: 'checkWithReplay',
                      findings,
                      evidence,
                      replay: keep,
                    }
                  : {...base, action: 'check', findings, evidence},
              ),
            true,
            incomplete(lines),
          )}
          {btn('Cancel', () => select(a))}
        </>
      );
    return (
      <>
        <Text style={hint}>
          For {a.reviewer} · Version {a.history.length}
        </Text>
        <Text accessibilityRole="header" style={body}>
          {status(a)}
        </Text>
        {!current && (
          <Text selectable style={body}>
            {last.terms}
          </Text>
        )}
        {invite && (
          <>
            <Text style={hint}>
              Share just the link. Tell {a.reviewer} the code in person or over
              a different verified channel. Anyone with both can respond. The
              code works once for 15 minutes. Browser access lasts up to 7 days.
            </Text>
            <Text selectable style={body}>
              Code · {invite.code}
            </Text>
            {btn(
              'Share link only',
              () =>
                perform(() =>
                  Share.share({
                    message:
                      firebaseCloudClient.config.hostingOrigin +
                      '/review.html#' +
                      a.id +
                      '.' +
                      invite.key,
                  }),
                ),
              true,
            )}
          </>
        )}
        {!done &&
          !last.confirmedAt &&
          last.author === 'reviewer' &&
          btn(
            'Confirm this version',
            () => request({...base, action: 'confirm'}),
            true,
          )}
        {a.history.length > 1 && !last.confirmedAt && (
          <Text style={hint}>
            Previous version{'\n'}
            {a.history[a.history.length - 2].terms}
          </Text>
        )}
        {current && (
          <>
            <Text style={hint}>
              Check {check} · {new Date(current.checkedAt).toLocaleDateString()}
            </Text>
            <Text style={body} selectable>
              {current.evidence}
            </Text>
            {current.findings.map((f, i) => (
              <Text key={i} selectable style={f === 'Matched' ? hint : body}>
                {f} · {lines[i]}
              </Text>
            ))}
            <ReviewNotes delivery={current} reviewer={a.reviewer} />
          </>
        )}
        {!done &&
          unresolved &&
          !current.correction &&
          (a.reviewerConnected && a.accessUntil > Date.now() ? (
            btn(
              'Draft correction',
              () => setResolution('requestCorrection'),
              true,
            )
          ) : (
            <Text style={hint}>
              To request a correction, have {a.reviewer} open the invitation.
              Replace an expired link under History and access.
            </Text>
          ))}
        {!done &&
          last.confirmedAt &&
          btn(
            current ? 'Check a new delivery' : 'Check a delivery',
            () => setChecking(true),
            !current || !!current.correction?.reply,
          )}
        {!done &&
          unresolved &&
          btn('Review an exception', () => setResolution('except'))}
        {!done &&
          current &&
          !unresolved &&
          last.confirmedAt &&
          btn(
            'Accept and close',
            () => request({...base, action: 'close'}),
            true,
          )}
        {a.closedAt
          ? btn('Reopen agreement', () => request({...base, action: 'reopen'}))
          : null}
        {!done &&
          btn('Propose changes', () =>
            setDraft({id: a.id, reviewer: a.reviewer, terms: last.terms}),
          )}
        {!done && !!last.confirmedAt && (
          <AgreementReminder
            key={a.id + '-' + (a.reminderVersion ?? 0)}
            busy={busy}
            item={a}
            change={command => request({...base, ...command})}
          />
        )}
        {btn('Refresh', () => request({action: 'get', id: a.id}))}
        {btn(history ? 'Hide history' : 'History and access', () => {
          setHistory(!history);
          setReplay(undefined);
        })}
        {history && (
          <>
            {a.history.map((rev, i) => (
              <Text key={i} style={body}>
                Version {i + 1} · {rev.author === 'owner' ? 'You' : a.reviewer}{' '}
                · {rev.confirmedAt ? 'Confirmed' : 'Proposed'}
                {'\n'}
                {rev.terms}
              </Text>
            ))}
            {a.deliveries
              .map((entry, i) => {
                const number = i + 1;
                const oldTerms = termsOf(a.history[entry.revision - 1].terms);
                return (
                  <View key={number} style={styles.finding}>
                    <Text style={hint}>
                      Check {number} · Version {entry.revision} ·{' '}
                      {new Date(entry.checkedAt).toLocaleString()}
                    </Text>
                    <Text style={body} selectable>
                      {entry.evidence}
                      {'\n'}
                      {entry.findings
                        .map((f, k) => f + ' — ' + oldTerms[k])
                        .join('\n')}
                    </Text>
                    <ReviewNotes delivery={entry} reviewer={a.reviewer} />
                    {a.replayChecks?.includes(number) &&
                      (replay?.check === number ? (
                        <>
                          <EvidenceReview
                            uid={uid}
                            saved={replay.data}
                            decisions={entry.findings}
                            disabled={busy}
                            onDismiss={() => setReplay(undefined)}
                          />
                          {btn('Delete private replay', () =>
                            Alert.alert(
                              'Delete private replay?',
                              'Removes the saved suggestions and fingerprints from your Firebase account. Shared findings stay in history.',
                              [
                                {text: 'Cancel'},
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () =>
                                    request({
                                      ...base,
                                      action: 'forgetReplay',
                                      check: number,
                                    }),
                                },
                              ],
                            ),
                          )}
                        </>
                      ) : (
                        btn('Replay check ' + number, () =>
                          request({...base, action: 'replay', check: number}),
                        )
                      ))}
                  </View>
                );
              })
              .reverse()}
            {a.accessUntil > Date.now() ? (
              btn('Revoke guest access', () =>
                request({...base, action: 'revoke'}),
              )
            ) : (
              <Text style={hint}>Guest access inactive</Text>
            )}
            {!a.declinedAt &&
              btn('Replace invitation', () =>
                Alert.alert(
                  'Replace invitation?',
                  'This ends the previous link and guest session. Send the new link and code separately to the same reviewer.',
                  [
                    {text: 'Cancel'},
                    {
                      text: 'Replace',
                      onPress: () => request({...base, action: 'invite'}),
                    },
                  ],
                ),
              )}
            {btn('Delete agreement', () =>
              Alert.alert(
                'Delete shared agreement?',
                'This removes all revisions and checks for both people.',
                [
                  {text: 'Cancel'},
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => request({...base, action: 'delete'}),
                  },
                ],
              ),
            )}
          </>
        )}
        {btn('All agreements', () => select())}
      </>
    );
  };
  return (
    <WorkspaceEditor
      title={
        draft && checking
          ? 'Private check'
          : preview
            ? 'Preview'
            : draft
              ? 'My understanding'
              : checking
                ? 'Check delivery'
                : 'Agreements'
      }
      error={error}
      busy={busy}
      onClose={onClose}>
      {!!syncNote && (
        <Text style={hint} accessibilityLiveRegion="polite">
          {syncNote}
        </Text>
      )}
      {draft ? (
        editor()
      ) : item ? (
        detail(item)
      ) : (
        <>
          <Text style={hint}>
            {standalone
              ? 'Start with what you remember. Review the delivery privately on this phone.'
              : 'Start with what you remember. Check a delivery privately or invite someone to confirm the terms.'}
          </Text>
          {btn('New recap', newRecap, true)}
          <WorkspaceLink
            title="Try a sample review"
            description="Check a design video or try the fence invoice."
            icon="play-circle-outline"
            disabled={busy}
            onPress={() => {
              setError(null);
              setSample(true);
            }}
          />
          {btn('Open device drafts', () =>
            perform(async () => {
              const local = await readDrafts(uid);
              setDrafts(local);
              if (!local.length) setError('No drafts on this device.');
            }),
          )}
          {drafts.map(d => (
            <WorkspaceLink
              key={d.id}
              title={termsOf(d.terms)[0]}
              description={
                d.check ? 'Private draft · Check saved' : 'Private draft'
              }
              disabled={busy}
              icon="file-edit-outline"
              onPress={() => setDraft(d)}
            />
          ))}
          {cloud &&
            btn(
              items ? 'Refresh shared agreements' : 'Open shared agreements',
              list,
            )}
          {items?.length === 0 && (
            <Text style={hint}>No shared agreements yet.</Text>
          )}
          {items?.map(a => (
            <WorkspaceLink
              key={a.id}
              title={a.reviewer}
              description={
                (a.reminder &&
                !a.reminder.paused &&
                a.reminder.at <= Date.now() &&
                a.accessUntil > Date.now()
                  ? 'Follow-up due · '
                  : '') +
                status(a) +
                ' · ' +
                latest(a).terms
              }
              disabled={busy}
              icon="clipboard-check-outline"
              onPress={() => select(a)}
            />
          ))}
          {cursor &&
            btn('Load more', () => request({action: 'list', after: cursor}))}
        </>
      )}
    </WorkspaceEditor>
  );
}
