import React, {useEffect, useRef, useState} from 'react';
import {Keyboard, Pressable, StyleSheet, Text} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {pick, types} from '@react-native-documents/picker';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../components/Sheet';
import {SuprButton, useSuprTheme} from '../components/SuprSurface';
import {interests} from '../services/interests/store';
import {
  previewFile,
  previewInput,
  type Intake,
} from '../services/notebook/intake';
import {threadHubStore} from '../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../store/WorkspaceSyncStore';
import {LocalKnotReview} from './KnotReview';

type Props = {
  draft: string;
  compact?: boolean;
  onSaved: (id: string) => void;
};

// Only the confirmed text goes through the existing Notebook write path.
// Reset an open review on account or sync changes before accepting a save.
export const IntakeButton = observer((props: Props) => {
  const uid = threadHubStore.user?.uid;
  const syncs =
    !!uid && sync.enabled && sync.includeInterests && sync.owner === uid;
  return (
    <IntakeControl
      {...props}
      key={JSON.stringify([uid, syncs])}
      syncs={syncs}
    />
  );
});

const IntakeControl = observer(
  ({draft, onSaved, compact, syncs}: Props & {syncs: boolean}) => {
    const {colors} = useSuprTheme();
    const [review, show] = useState<Intake>();
    const [pending, wait] = useState(false);
    const [error, tell] = useState('');
    const request = useRef<AbortController | null>(null);
    const file = !draft.trim();
    useEffect(() => () => request.current?.abort(), []);
    useEffect(() => {
      tell('');
    }, [draft]);
    const close = () => {
      request.current?.abort();
      request.current = null;
      wait(false);
      show(undefined);
      tell('');
    };

    async function start() {
      if (request.current) return;
      Keyboard.dismiss();
      const controller = new AbortController();
      request.current = controller;
      const {signal} = controller;
      wait(true);
      tell('');
      try {
        let result: Intake;
        if (file) {
          const [chosen] = await pick({
            type: [types.plainText, types.pdf, types.docx],
            allowMultiSelection: false,
          });
          if (!chosen || signal.aborted) return;
          result = await previewFile(chosen, signal);
        } else result = previewInput(draft);
        if (signal.aborted) return;
        await interests.load();
        if (!signal.aborted) {
          if (interests.ready) show(result);
          else tell('Couldn’t open Notebook. Try again.');
        }
      } catch (e) {
        const code = (e as {code?: string})?.code;
        if (
          signal.aborted ||
          code === 'OPERATION_CANCELED' ||
          code === 'DOCUMENT_PICKER_CANCELED'
        )
          return;
        tell(
          file
            ? 'Choose a readable TXT, DOCX or text-based PDF up to 10 MiB.'
            : 'Check the link or text and remove any sign-in details.',
        );
      } finally {
        if (!signal.aborted) {
          request.current = null;
          wait(false);
        }
      }
    }

    async function confirm(note: string) {
      if (
        request.current ||
        !review ||
        !note ||
        interests.data.notes.some(n => n.text === note)
      )
        return;
      const controller = new AbortController();
      request.current = controller;
      wait(true);
      tell('');
      try {
        const id = await interests.capture(note);
        if (!controller.signal.aborted) {
          close();
          onSaved(id);
        }
      } catch {
        if (!controller.signal.aborted) {
          request.current = null;
          wait(false);
          tell('Couldn’t save the knot. Check Notebook space and try again.');
        }
      }
    }
    return (
      <>
        {file && compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose a file"
            style={styles.attach}
            disabled={pending}
            onPress={start}>
            <Icon name="paperclip" size={22} color={colors.text} />
          </Pressable>
        ) : (
          <SuprButton
            size="sm"
            disabled={pending || draft.trim().length > 4000}
            variant={file ? 'secondary' : 'primary'}
            onPress={start}>
            {file ? 'Choose a file' : 'Review knot'}
          </SuprButton>
        )}
        {!review && pending && file && (
          <SuprButton size="sm" variant="ghost" onPress={close}>
            Cancel file preview
          </SuprButton>
        )}
        {!review && !!error && (
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {error}
          </Text>
        )}
        {review && (
          <Sheet
            isVisible
            title="Review your knot"
            snapPoints={['85%', '96%']}
            onClose={close}>
            <Sheet.ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled">
              <LocalKnotReview
                review={review}
                syncs={syncs}
                pending={pending}
                save={confirm}
              />
              {!!error && (
                <Text accessibilityRole="alert" style={{color: colors.danger}}>
                  {error}
                </Text>
              )}
              <SuprButton
                size="sm"
                variant="ghost"
                disabled={pending}
                onPress={close}>
                {file ? 'Discard preview' : 'Back to edit'}
              </SuprButton>
            </Sheet.ScrollView>
          </Sheet>
        )}
      </>
    );
  },
);

const styles = StyleSheet.create({
  attach: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {gap: 14, padding: 20, paddingBottom: 52},
});
