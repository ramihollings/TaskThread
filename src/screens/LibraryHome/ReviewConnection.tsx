import React, {useEffect, useRef, useState} from 'react';
import {Text} from 'react-native';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {
  firebaseCloudClient,
  type FirebaseBridgeStatus,
} from '../../services/firebase';

export function ReviewConnection({
  status,
  uid,
  onRefresh,
}: {
  status: FirebaseBridgeStatus;
  uid?: string;
  onRefresh: () => void;
}) {
  const {colors} = useSuprTheme();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      active.current?.abort();
    },
    [],
  );
  const test = async () => {
    if (!uid || active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setMessage('');
    const timeout = setTimeout(() => {
      request.abort();
      setMessage('The connection timed out. Check your network and retry.');
      setBusy(false);
      active.current = undefined;
    }, 15000);
    timer.current = timeout;
    try {
      await firebaseCloudClient.verifyReviewConnection(uid, request.signal);
      if (!request.signal.aborted)
        setMessage(
          'Shared reviews are ready. Your account and device passed verification.',
        );
    } catch (error) {
      if (!request.signal.aborted)
        setMessage(
          error instanceof Error
            ? error.message
            : 'Couldn’t connect. Check your network and retry.',
        );
    } finally {
      clearTimeout(timeout);
      if (active.current === request) {
        active.current = undefined;
        setBusy(false);
      }
    }
  };
  return (
    <>
      <SuprButton
        size="sm"
        variant="ghost"
        disabled={busy}
        onPress={() => {
          setMessage('');
          setExpanded(!expanded);
        }}>
        {expanded ? 'Hide connection details' : 'Connection details'}
      </SuprButton>
      {expanded && (
        <>
          <Text style={{color: colors.textMuted}}>
            {status.initialized
              ? 'Firebase · ' +
                status.projectId +
                ' · ' +
                (status.appCheckMode === 'play_integrity'
                  ? 'Play Integrity'
                  : status.appCheckMode)
              : 'Firebase sign-in is unavailable on this build. You can still check a delivery privately.'}
          </Text>
          <SuprButton
            size="sm"
            variant="ghost"
            onPress={onRefresh}
            disabled={busy}>
            Refresh account settings
          </SuprButton>
          {uid && status.initialized && (
            <>
              <Text selectable style={{color: colors.textMuted}}>
                Firebase UID · {uid}
              </Text>
              <Text style={{color: colors.textMuted}}>
                Test your account and device without sending a recap or changing
                sync settings.
              </Text>
              <SuprButton
                size="sm"
                variant="outline"
                disabled={busy}
                onPress={test}>
                {busy ? 'Checking connection…' : 'Test shared reviews'}
              </SuprButton>
              {!!message && (
                <Text
                  accessibilityLiveRegion="polite"
                  style={{color: colors.text}}>
                  {message}
                </Text>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
