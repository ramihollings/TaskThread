/**
 * Voice-input hook for the chat input.
 *
 * Binds `sttStore` to the chat box: tap the mic to start listening, tap
 * again to stop and transcribe. The finished transcription is appended
 * to the input text (never auto-sent) so the user can edit or cancel it.
 * Sending uses the input's ordinary send path, so the reply goes through
 * the existing TTS auto-speak path when enabled — this hook adds no
 * reply plumbing of its own.
 */
import * as React from 'react';
import {Alert} from 'react-native';

import {sttStore} from '../store/STTStore';
import {L10nContext} from '../utils';
import type {SttErrorKind} from '../services/stt';

export interface UseVoiceInputOptions {
  /** Called with the new input text after a transcription lands. */
  onTranscriptText: (text: string) => void;
  /** Current input text, so the transcript can be appended to it. */
  getCurrentText: () => string;
}

export function useVoiceInput({
  onTranscriptText,
  getCurrentText,
}: UseVoiceInputOptions) {
  const l10n = React.useContext(L10nContext);
  const store = sttStore;

  React.useEffect(() => {
    void store.init();
  }, [store]);

  // A finished transcription lands in the input for editing, never
  // auto-sent. `transcriptNonce` fires even for a repeated phrase.
  // Drawer screens can stay mounted while the voice conversation owns the mic.
  const expectedNonce = React.useRef<number | null>(null);
  const nonce = store.transcriptNonce;
  const state = store.state;
  React.useEffect(() => {
    if (state !== 'idle' && state !== 'error') return;
    const mine = expectedNonce.current === nonce;
    expectedNonce.current = null;
    const transcript = store.lastTranscript;
    if (!mine || !transcript) {
      return;
    }
    const current = getCurrentText().trim();
    onTranscriptText(current ? `${current} ${transcript}` : transcript);
    store.clearTranscript();
    // getCurrentText / onTranscriptText are stable closures over the
    // input state in ChatInput; depending on them would re-fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, state]);

  const toggle = React.useCallback(() => {
    if (store.state === 'listening') {
      if (expectedNonce.current !== null) void store.stopListening();
      return;
    }
    if (store.state === 'error') {
      store.dismissError();
    }
    const rationale = {
      title: l10n.voiceInput.permissionTitle,
      message: l10n.voiceInput.permissionMessage,
      buttonPositive: l10n.components.exportUtils.continue,
      buttonNegative: l10n.common.cancel,
    };
    const choice = store.cloudVoiceChoice;
    const start = (consent?: typeof choice) => {
      if (store.isBusy) return;
      expectedNonce.current = store.transcriptNonce + 1;
      store.setSourcePreference(consent ? 'cloud' : 'on-device');
      void store.startListening(rationale, consent);
    };
    if (!choice) {
      start();
      return;
    }
    Alert.alert(
      l10n.voiceInput.sourceTitle,
      `${l10n.voiceInput.sourceDisclosure} ${choice.provider} (${choice.serverUrl}).`,
      [
        {text: l10n.common.cancel, style: 'cancel'},
        {
          text: l10n.voiceInput.localChoice,
          onPress: () => start(),
        },
        {
          text: l10n.voiceInput.cloudChoice,
          onPress: () => start(choice),
        },
      ],
    );
  }, [store, l10n]);

  const cancel = React.useCallback(() => {
    if (
      store.state === 'listening' ||
      store.state === 'transcribing' ||
      store.state === 'requesting-permission'
    ) {
      void store.cancelListening();
    } else if (store.state === 'downloading-model') {
      store.cancelModelDownload();
    } else if (store.state === 'error') {
      store.dismissError();
    }
  }, [store]);

  const statusText = React.useMemo(() => {
    switch (store.state) {
      case 'requesting-permission':
        return l10n.voiceInput.statusRequestingPermission;
      case 'downloading-model':
        return l10n.voiceInput.statusDownloadingModel;
      case 'listening':
        return l10n.voiceInput.statusListening;
      case 'transcribing':
        return l10n.voiceInput.statusTranscribing;
      case 'error': {
        const kind: SttErrorKind | undefined = store.error?.kind;
        switch (kind) {
          case 'cloud-consent-required':
            return l10n.voiceInput.consentRequired;
          case 'permission-denied':
            return l10n.voiceInput.errorPermissionDenied;
          case 'permission-blocked':
            return l10n.voiceInput.errorPermissionBlocked;
          case 'no-model':
            return l10n.voiceInput.errorNoModel;
          case 'no-provider':
            return l10n.voiceInput.errorNoProvider;
          case 'no-network':
            return l10n.voiceInput.errorNoNetwork;
          case 'no-speech':
            return l10n.voiceInput.errorNoSpeech;
          default:
            return l10n.voiceInput.errorTranscribeFailed;
        }
      }
      default:
        return null;
    }
  }, [store.state, store.error, l10n]);

  return {
    state: store.state,
    source: store.source,
    error: store.error,
    modelState: store.modelState,
    modelProgress: store.modelProgress,
    isListening: store.isListening,
    isBusy: store.isBusy,
    statusText,
    toggle,
    cancel,
  };
}
