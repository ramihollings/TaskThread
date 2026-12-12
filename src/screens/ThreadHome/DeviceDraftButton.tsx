import React, {useState} from 'react';
import {Platform, Pressable, StyleSheet, Text} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react';
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {isCloudUiVisible} from '../../services/privacy/cloudVisibility';
import {threadHubStore} from '../../store/ThreadHubStore';
import {
  deviceDraft,
  DRAFT_LIMIT,
  type DeviceDraft,
} from '../../services/firebase/deviceDraft';

type Props = {draft: string; onUse: (text: string) => void};

export const DeviceDraftButton = observer((props: Props) => {
  const user = threadHubStore.user;
  if (
    Platform.OS !== 'android' ||
    !user?.uid ||
    user.provider === 'anonymous' ||
    !isCloudUiVisible()
  )
    return null;
  return <DraftControl key={user.uid} uid={user.uid} {...props} />;
});

function DraftControl({uid, draft, onUse}: Props & {uid: string}) {
  const {colors} = useSuprTheme();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<DeviceDraft>();
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<'replace' | 'clear'>();
  const update = async (text?: string) => {
    if (busy) return;
    setBusy(true);
    setConfirm(undefined);
    setNotice('');
    try {
      const change =
        text !== undefined && saved
          ? {revision: saved.revision, text}
          : undefined;
      const result = await deviceDraft(uid, change);
      setSaved(result);
      if (change)
        setNotice(text ? 'Saved to Firebase.' : 'Cloud draft cleared.');
    } catch {
      setSaved(undefined);
      setNotice(
        'Couldn’t confirm the latest draft. Check your connection and account, then reload. Your local text is unchanged.',
      );
    } finally {
      setBusy(false);
    }
  };
  const local = !!draft.trim();
  const remote = saved?.text;
  const different = draft !== remote;
  const actions = () => {
    if (busy) return null;
    if (!saved)
      return <SuprButton onPress={() => update()}>Reload draft</SuprButton>;
    if (confirm) {
      const clear = confirm === 'clear';
      return (
        <>
          <Text style={{color: colors.text}}>
            {clear
              ? 'Clear the saved text for all your phones?'
              : 'Replace the saved text with your current Home draft?'}
          </Text>
          <SuprButton onPress={() => update(clear ? '' : draft)}>
            {clear ? 'Confirm clear' : 'Confirm replacement'}
          </SuprButton>
          <SuprButton variant="ghost" onPress={() => setConfirm(undefined)}>
            Cancel
          </SuprButton>
        </>
      );
    }
    const tooLong = draft.length > DRAFT_LIMIT;
    return (
      <>
        {remote ? (
          <>
            <Text style={{color: colors.textMuted}}>
              Saved {new Date(saved.updatedAt).toLocaleString()}
            </Text>
            <Text selectable style={{color: colors.text}}>
              {remote}
            </Text>
            {different && (
              <SuprButton
                onPress={() => {
                  onUse(remote);
                  setOpen(false);
                }}>
                {local ? 'Append to my draft' : 'Use on Home'}
              </SuprButton>
            )}
          </>
        ) : (
          <Text style={{color: colors.text}}>
            {local
              ? 'No cloud draft yet.'
              : 'Type on Home first to save a draft.'}
          </Text>
        )}
        {tooLong && (
          <Text style={{color: colors.text}}>
            Shorten your Home draft to {DRAFT_LIMIT} characters to save it.
          </Text>
        )}
        {local && different && !tooLong && (
          <SuprButton
            onPress={() => (remote ? setConfirm('replace') : update(draft))}>
            {remote ? 'Replace cloud draft' : 'Save to Firebase'}
          </SuprButton>
        )}
        {!!remote && (
          <SuprButton variant="ghost" onPress={() => setConfirm('clear')}>
            Clear cloud draft
          </SuprButton>
        )}
      </>
    );
  };
  return (
    <>
      <Pressable
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Draft on other devices"
        onPress={() => {
          setOpen(true);
          void update();
        }}>
        <Icon name="cellphone-arrow-down" size={22} color={colors.text} />
      </Pressable>
      <Sheet
        title="Draft on other devices"
        isVisible={open}
        onClose={() => {
          setOpen(false);
          setConfirm(undefined);
        }}
        snapPoints={['60%', '90%']}>
        {open && (
          <Sheet.ScrollView contentContainerStyle={styles.body}>
            <Text style={{color: colors.textMuted}}>
              Save one Home draft to your Firebase account. Only the text you
              choose to save is shared between your phones.
            </Text>
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {busy ? 'Checking with Firebase…' : notice}
            </Text>
            {actions()}
          </Sheet.ScrollView>
        )}
      </Sheet>
    </>
  );
}
const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {padding: 16, gap: 12, paddingBottom: 40},
});
