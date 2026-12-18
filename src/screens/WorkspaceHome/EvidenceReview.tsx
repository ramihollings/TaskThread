import React, {useEffect, useRef, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import {
  pick,
  errorCodes,
  isErrorWithCode,
} from '@react-native-documents/picker';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import type {Replay, Finding} from '../../../firebase/functions/src/agreements';
import type {
  EvidenceProvider,
  Suggestion,
} from '../../../firebase/functions/src/evidenceTypes';
import {feedbackIntent} from '../../../firebase/hosting/public/recap';
import NativeBoundedFile from '../../specs/NativeBoundedFile';
import NativeEvidencePlayer from '../../specs/NativeEvidencePlayer';
import {firebaseCloudClient} from '../../services/firebase';
import {observer} from 'mobx-react-lite';
import {
  personalConnection,
  personalReview,
  personalError,
} from '../../services/personalEvidence';
import {
  assertContentNetworkAllowed,
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';

const styles = StyleSheet.create({
  panel: {
    padding: 14,
    gap: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: {width: '100%', height: 210},
  row: {gap: 5, paddingVertical: 6},
  title: {fontWeight: '600'},
});
const folder = RNFS.CachesDirectoryPath + '/evidence';
type Snapshot = {id: string; path: string};
type Selection = {image?: Snapshot; video?: Snapshot};
const remove = (file?: Snapshot) => {
  if (file) RNFS.unlink(file.path).catch(() => {});
};
const timestamp = (ms: number) =>
  '0:' + (ms / 1000).toFixed(1).padStart(4, '0');

type Props = {
  uid: string;
  localOnly?: boolean;
  personal?: {serverId: string; terms: string[]};
  disabled: boolean;
  agreement?: {id: string; version: number};
  onDraft?: (terms: string) => void;
  onKeep?: (replay?: Replay) => void;
  onPreparing?: (preparing: boolean) => void;
  saved?: Replay;
  decisions?: Finding[];
  onDismiss?: () => void;
};

// A personal review is a separate, explicitly paid action. Never upgrade
// 'Check privately' to a network request, or fall back to a sponsored call.
export const RecapAnalysis = observer(function RecapAnalysis({
  uid,
  cloud,
  disabled,
  terms,
  onDraft,
}: {
  uid: string;
  cloud: boolean;
  disabled: boolean;
  terms: string[];
  onDraft: (value: string) => void;
}) {
  const allowed = React.useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const serverId =
    allowed && NativeEvidencePlayer?.analyzePersonal && personalConnection();
  if (serverId)
    return (
      <EvidenceReview
        key={JSON.stringify([uid, serverId, terms])}
        uid={uid}
        disabled={disabled}
        personal={{serverId, terms}}
        onDraft={terms.length ? undefined : onDraft}
      />
    );
  return cloud && !terms.length ? (
    <EvidenceReview
      key={'pilot-' + uid}
      uid={uid}
      disabled={disabled}
      onDraft={onDraft}
    />
  ) : null;
});

// Only the open editor owns these snapshots. No original URI, media, or model
// output enters shared history. Only an explicit opt-in keeps a separate owner replay.
export function EvidenceReview({
  uid,
  localOnly = false,
  personal,
  disabled,
  agreement,
  onDraft,
  onKeep,
  onPreparing,
  saved,
  decisions,
  onDismiss,
}: Props) {
  const {colors} = useSuprTheme();
  const [open, setOpen] = useState(!!saved || localOnly);
  const [manual, setManual] = useState(localOnly);
  const [keep, setKeep] = useState(false);
  const [provider, setProvider] = useState<EvidenceProvider | undefined>(
    personal ? 'openai' : undefined,
  );
  const personalCheck = !!personal?.terms.length;
  const direct = !!personal;
  const [working, setWorking] = useState('');
  const [problem, setProblem] = useState('');
  const [rows, setRows] = useState<Suggestion[]>(saved?.suggestions ?? []);
  const [files, setFiles] = useState<Selection>({});
  const snapshots = useRef<Selection>({});
  const active = useRef<AbortController | null>(null);
  const muted = {color: colors.textMuted};
  const ink = {color: colors.text};
  const stop = () => {
    active.current?.abort();
    active.current = null;
    remove(snapshots.current.video);
    remove(snapshots.current.image);
    snapshots.current = {};
  };
  // Probe account eligibility without sending a term, recording or file path.
  // Keep the manual editor unchanged if the pilot is offline or unavailable.
  useEffect(() => {
    if (saved || localOnly || direct) return stop;
    const controller = new AbortController();
    firebaseCloudClient
      .evidence(uid, {mode: 'available'}, controller.signal)
      .then(result => {
        if (
          !controller.signal.aborted &&
          (result.provider === 'google' || result.provider === 'openai')
        )
          setProvider(result.provider);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      stop();
    };
  }, [uid, saved, localOnly, direct]);
  const discardReplay = () => {
    setKeep(false);
    onKeep?.();
  };
  const close = () => {
    discardReplay();
    onPreparing?.(false);
    onDismiss?.();
    stop();
    setWorking('');
    setRows([]);
    setFiles({});
    setOpen(false);
    setProblem('');
  };
  const run = async (
    message: string,
    operation: (signal: AbortSignal) => Promise<void>,
  ) => {
    if (active.current || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    setWorking(message);
    onPreparing?.(true);
    setProblem('');
    try {
      await operation(controller.signal);
    } catch (e) {
      if (
        controller.signal.aborted ||
        (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED)
      )
        return;
      if (manual) {
        setProblem(
          'Couldn’t open this image. Choose a PNG or JPEG up to 2 MB, or continue without one.',
        );
        return;
      }
      if (personal) {
        setProblem(personalError(e) + ' You can continue by hand.');
        return;
      }
      const status = (e as {status?: number})?.status;
      const reason =
        status === 422
          ? 'This file differs from the original. Select the exact file used for this check.'
          : status === 409
            ? 'The agreement changed. Reopen it to check the latest terms.'
            : status === 429
              ? 'The analysis limit has been reached.'
              : status === 503 && provider === 'openai' && files.video
                ? 'Cleanup could not be verified. Uploaded clips expire within an hour.'
                : status === 400
                  ? 'Reopen the check to verify available file types and upload limits.'
                  : 'Couldn’t verify the evidence. Check the files or try again.';
      setProblem(reason + ' You can continue by hand.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        onPreparing?.(false);
        setWorking('');
      }
    }
  };
  const button = (label: string, action: () => void, primary = false) => (
    <SuprButton
      size="sm"
      disabled={disabled || !!working}
      onPress={action}
      variant={primary ? 'primary' : 'ghost'}>
      {label}
    </SuprButton>
  );
  if (!saved && !localOnly && !agreement && provider !== 'openai') return null;
  if (!open)
    return button(
      personal
        ? personalCheck
          ? 'Check with my OpenAI key'
          : 'Review a recording with my OpenAI key'
        : localOnly || !provider
          ? 'Compare on device'
          : agreement
            ? 'Check with Task Thread'
            : 'Draft from a recording',
      () => {
        setManual(localOnly || !provider);
        setOpen(true);
      },
    );

  const replace = (kind: keyof Selection, file?: Snapshot) => {
    remove(snapshots.current[kind]);
    snapshots.current = {...snapshots.current, [kind]: file};
    setFiles(snapshots.current);
    discardReplay();
    if (!saved) setRows([]);
    setProblem('');
  };
  const choose = (kind: keyof Selection) =>
    run('Opening file…', async signal => {
      const video = kind === 'video';
      const [source] = await pick({
        type: video ? ['video/mp4'] : ['image/jpeg', 'image/png'],
        allowMultiSelection: false,
      });
      if (signal.aborted) return;
      const limit = (video ? 6 : 2) * 1024 * 1024;
      if (
        !NativeBoundedFile ||
        !source.uri.startsWith('content://') ||
        (source.size ?? 0) > limit
      )
        throw Object.assign(new Error(), {status: 400});
      const id = uuid();
      const path = folder + '/' + id + (video ? '.mp4' : '.image');
      await RNFS.mkdir(folder);
      if (signal.aborted) return;
      const cancel = () => {
        NativeBoundedFile?.cancelCopy(id).catch(() => {});
      };
      signal.addEventListener('abort', cancel);
      try {
        await NativeBoundedFile.copyFile(source.uri, path, limit, id);
        try {
          if (
            saved &&
            (await RNFS.hash(path, 'sha256')) !==
              (video ? saved.videoHash : saved.imageHash)
          )
            throw Object.assign(new Error(), {status: 422});
          if (!signal.aborted) replace(kind, {path, id});
        } finally {
          if (snapshots.current[kind]?.id !== id) remove({path, id});
        }
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    });
  const play = (ms: number) =>
    run('Playing recording…', async () => {
      if (!NativeEvidencePlayer || !files.video) throw new Error();
      await NativeEvidencePlayer.play(files.video.id, ms);
    });
  const analyze = () =>
    run('Checking evidence…', async signal => {
      if (manual || localOnly) return;
      assertContentNetworkAllowed('Checking evidence');
      setRows([]);
      if (personal) {
        const result = await personalReview(
          personal.serverId,
          personal.terms,
          files.video?.id,
          files.image?.id,
          signal,
        );
        if (!signal.aborted) setRows(result.suggestions);
        return;
      }
      const image =
        files.image && (await RNFS.readFile(files.image.path, 'base64'));
      const video =
        files.video && (await RNFS.readFile(files.video.path, 'base64'));
      if (signal.aborted) return;
      const request =
        agreement && image && provider
          ? {mode: 'check' as const, ...agreement, image, video, provider}
          : !agreement && video && provider === 'openai'
            ? {mode: 'draft' as const, video, provider}
            : null;
      if (!request) throw new Error();
      const result = await firebaseCloudClient.evidence(
        uid,
        {...request, consent: true},
        signal,
      );
      if (!signal.aborted) setRows(result.suggestions);
    });
  const remember = () =>
    run('Preparing private replay…', async signal => {
      if (!files.image || !onKeep) return;
      const imageHash = await RNFS.hash(files.image.path, 'sha256');
      const videoHash =
        files.video && (await RNFS.hash(files.video.path, 'sha256'));
      if (signal.aborted) return;
      onKeep({imageHash, ...(videoHash && {videoHash}), suggestions: rows});
      setKeep(true);
    });
  const intent = (row: Suggestion) =>
    row.intent ??
    (row.status === 'Needs clarification'
      ? 'Unclear'
      : feedbackIntent(row.source));
  const canAdopt = (row: Suggestion) =>
    row.status !== 'Needs clarification' && intent(row) !== 'Unclear';
  const draft = rows
    .filter(
      row =>
        canAdopt(row) &&
        intent(row) === 'Requested' &&
        (row.status === 'Draft' || (personal && !personalCheck)),
    )
    .map(row => row.term)
    .join('\n');
  return (
    <View style={[styles.panel, {borderColor: colors.textMuted}]}>
      <Text style={[styles.title, ink]}>
        {personal
          ? 'Astra · Your OpenAI account'
          : manual
            ? 'Compare on device'
            : saved
              ? 'Private replay'
              : agreement
                ? 'Private second look'
                : 'Draft from a recording'}
      </Text>

      {saved && (
        <Text style={muted}>
          Select an original file to inspect it. Task Thread checks the file on
          this device. No new analysis runs.
        </Text>
      )}
      {manual && (
        <Text style={muted}>
          Optional. Compare the image yourself. Task Thread clears its temporary
          copy when you leave this check.
        </Text>
      )}
      {(agreement || saved || manual || personal) && (
        <>
          <Text style={muted}>
            {personal && !personalCheck ? 'Optional delivery' : 'Delivery'} ·
            PNG or JPEG up to 2 MB
          </Text>
          {files.image && (
            <Image
              source={{uri: 'file://' + files.image.path}}
              style={styles.image}
              resizeMode="contain"
              accessible
              onError={() => {
                if (!manual || snapshots.current.image !== files.image) return;
                replace('image');
                setProblem(
                  'Couldn’t display this image. Try another PNG or JPEG.',
                );
              }}
              accessibilityLabel="Selected delivery"
            />
          )}
          {button(files.image ? 'Change image' : 'Choose image', () =>
            choose('image'),
          )}
          {personal &&
            files.image &&
            button('Remove image', () => replace('image'))}
        </>
      )}
      {((!manual && !saved && provider === 'openai') || saved?.videoHash) && (
        <>
          <Text style={muted}>
            {agreement || personalCheck ? 'Optional feedback' : 'Feedback'} ·
            Narrated MP4 up to 30 seconds and 6 MB
          </Text>
          {files.video ? (
            <>
              {button('Play recording', () => play(0))}
              {button('Remove recording', () => replace('video'))}
            </>
          ) : (
            button('Choose recording', () => choose('video'))
          )}
        </>
      )}
      {!manual &&
        !saved &&
        !rows.length &&
        (agreement || personalCheck ? files.image : files.video) && (
          <>
            {personal ? (
              <Text style={ink}>
                OpenAI bills your API account for one GPT-6.3 Astra review. Only
                send files everyone has authorized.{' '}
                {personalCheck
                  ? 'The terms shown above and your selected files'
                  : 'Your selected files'}{' '}
                go directly to OpenAI, including metadata. No Firebase upload.
                Cost varies with usage.
              </Text>
            ) : (
              <Text style={ink}>
                Only use files everyone has authorized for AI review. Task
                Thread pays for one check{' '}
                {provider === 'google'
                  ? 'with OpenAI through Google Cloud.'
                  : 'through Firebase and OpenAI.'}{' '}
                {agreement
                  ? 'Your confirmed terms and selected files'
                  : 'Your selected recording'}{' '}
                will be sent, including file metadata.
              </Text>
            )}
            <Text style={muted}>
              The app clears temporary copies on exit from this review.{' '}
              {provider === 'google'
                ? 'Google Cloud may log prompts and responses in the US for up to 30 days for safety.'
                : 'We request clip deletion after the check and set a one-hour expiry. OpenAI may retain safety logs for up to 30 days.'}{' '}
              The reviewer won’t see this analysis.
            </Text>
            {button(
              personal
                ? 'I have permission · Bill my OpenAI account'
                : 'I have permission · Send once',
              analyze,
              true,
            )}
          </>
        )}
      {!!rows.length && !saved && (
        <Text style={muted}>
          Suggestions only. Inspect the evidence before you decide.
        </Text>
      )}
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          <Text style={[styles.title, ink]}>
            {row.status === 'Draft' ? row.term : row.status + ' · ' + row.term}
          </Text>
          {onDraft && (
            <>
              <Text style={muted}>{intent(row)}</Text>
              {canAdopt(row) &&
                button(
                  intent(row) === 'Suggested'
                    ? 'Client confirmed this'
                    : 'Treat as a suggestion',
                  () =>
                    setRows(current =>
                      current.map(item =>
                        item === row
                          ? {
                              ...item,
                              intent:
                                intent(item) === 'Suggested'
                                  ? 'Requested'
                                  : 'Suggested',
                            }
                          : item,
                      ),
                    ),
                )}
            </>
          )}
          {decisions && (
            <Text style={muted}>You recorded · {decisions[i]}</Text>
          )}
          {(files.video || saved?.videoHash) && (
            <Text selectable style={ink}>
              {row.source}
            </Text>
          )}
          {row.startMs !== null &&
            row.endMs !== null &&
            (files.video ? (
              button(
                'Play ' + timestamp(row.startMs) + ' – ' + timestamp(row.endMs),
                () => play(row.startMs ?? 0),
              )
            ) : (
              <Text style={muted}>
                {timestamp(row.startMs)} – {timestamp(row.endMs)}
              </Text>
            ))}
          {!!row.location && <Text style={muted}>{row.location}</Text>}
          {!!row.observation && (
            <Text selectable style={ink}>
              {row.observation}
            </Text>
          )}
          {!!row.next && (
            <Text selectable style={ink}>
              {row.next}
            </Text>
          )}
        </View>
      ))}
      {onKeep && !!rows.length && (
        <>
          <Text style={muted}>
            Optional · Keep suggestions, quotes, timestamps and file
            fingerprints in your private Firebase history until you delete them.
            Original files stay out of history.
          </Text>
          {button(
            keep
              ? 'Remove private replay from this check'
              : 'Keep private replay when I save',
            keep ? discardReplay : remember,
          )}
        </>
      )}
      {rows.some(row => !canAdopt(row) || intent(row) !== 'Requested') &&
        onDraft && (
          <Text style={muted}>
            Suggestions and unresolved questions stay out of the draft. Confirm
            with the client first.
          </Text>
        )}
      {!!draft &&
        onDraft &&
        button(
          'Use clear terms in draft',
          () => {
            close();
            onDraft(draft);
          },
          true,
        )}
      {!!working && (
        <Text accessibilityLiveRegion="polite" style={muted}>
          {working}
        </Text>
      )}
      {!!problem && (
        <Text accessibilityRole="alert" style={ink}>
          {problem}
        </Text>
      )}
      <SuprButton size="sm" variant="ghost" onPress={close}>
        {manual
          ? working
            ? 'Cancel file selection'
            : 'Dismiss image preview'
          : working
            ? saved
              ? 'Cancel replay'
              : 'Cancel analysis'
            : saved
              ? 'Close replay'
              : 'Dismiss'}
      </SuprButton>
    </View>
  );
}
