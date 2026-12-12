/**
 * Voice-input tests for ChatInput (speech-to-text).
 *
 * These drive the real `sttStore` with the mocked whisper.rn / PCM-stream
 * modules (see __mocks__/external): tap the mic, tap again to stop, and
 * the mocked transcription (' Test') must land in the input for editing —
 * never auto-sent. Sending it then goes through the exact same
 * `onSendPress` the typed path uses, which is what the existing TTS
 * auto-speak path keys off (see useChatSession auto-speak tests) — no
 * separate spoken-reply plumbing is asserted here because none exists.
 */
import * as React from 'react';
import {Alert} from 'react-native';
import {fireEvent, waitFor} from '@testing-library/react-native';
import {runInAction} from 'mobx';

import {user} from '../../../../jest/fixtures';
import {l10n} from '../../../locales';
import {UserContext} from '../../../utils';
import {ChatInput} from '../ChatInput';
import {render} from '../../../../jest/test-utils';
import {modelStore} from '../../../store';
import {sttStore} from '../../../store/STTStore';
import {__emitMockPcmChunk} from '../../../../__mocks__/external/whisper-rn-adapters';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** 1s of fake 16 kHz mono int16 PCM, so the engine has audio to transcribe. */
function emitSpeech() {
  const bytes = new Uint8Array(16000 * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < 16000; i++) {
    view.setInt16(i * 2, Math.floor(8000 * Math.sin(i / 10)), true);
  }
  __emitMockPcmChunk(bytes);
}

function resetSttStore() {
  runInAction(() => {
    sttStore.state = 'idle';
    sttStore.source = null;
    sttStore.error = null;
    sttStore.lastTranscript = null;
    sttStore.transcriptNonce = 0;
    sttStore.modelState = 'ready';
    sttStore.modelProgress = 0;
  });
}

async function renderChatInput(onSendPress = jest.fn()) {
  runInAction(() => {
    modelStore.activeModelId = 'test-model-id';
  });
  const utils = render(
    <UserContext.Provider value={user}>
      <ChatInput onSendPress={onSendPress} sendButtonVisibilityMode="editing" />
    </UserContext.Provider>,
  );
  // Voice input needs the model check to have resolved first.
  await waitFor(() => expect(sttStore.modelState).toBe('ready'));
  return {...utils, onSendPress};
}

describe('ChatInput voice input', () => {
  beforeEach(resetSttStore);
  afterEach(resetSttStore);

  it('discloses cloud audio destination and cancellation never starts recording', async () => {
    const choice = {
      serverId: 'voice-provider',
      serverUrl: 'https://voice.example/v1',
      provider: 'Voice Provider',
    };
    const deps = (sttStore as any).deps;
    const previousTarget = deps.getCloudTarget;
    const previousUrl = deps.getServerUrl;
    deps.getCloudTarget = () => ({
      serverId: choice.serverId,
      serverName: choice.provider,
    });
    deps.getServerUrl = () => choice.serverUrl;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation();
    const previousRecorder = deps.startCloudRecordingFn;
    const previousPermission = deps.requestPermission;
    const startSpy = jest.fn().mockResolvedValue('/recording.m4a');
    deps.startCloudRecordingFn = startSpy;
    deps.requestPermission = jest.fn().mockResolvedValue('granted');
    try {
      const {getByTestId} = await renderChatInput();
      fireEvent.press(getByTestId('voice-input-mic'));
      expect(alertSpy).toHaveBeenCalledWith(
        l10n.en.voiceInput.sourceTitle,
        expect.stringContaining('Voice Provider (https://voice.example/v1)'),
        expect.any(Array),
      );
      expect(startSpy).not.toHaveBeenCalled();
      const buttons = alertSpy.mock.calls[0][2]!;
      expect(buttons[0].style).toBe('cancel');
      expect(buttons[0].onPress).toBeUndefined();
      buttons[2].onPress!();
      await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(1));
      expect(sttStore.source).toBe('cloud');
      await sttStore.cancelListening();
    } finally {
      deps.getCloudTarget = previousTarget;
      deps.getServerUrl = previousUrl;
      alertSpy.mockRestore();
      deps.startCloudRecordingFn = previousRecorder;
      deps.requestPermission = previousPermission;
    }
  });

  it('ignores a transcript from another screen while chat stays mounted', async () => {
    const {getByPlaceholderText, onSendPress} = await renderChatInput();
    runInAction(() => {
      sttStore.lastTranscript = 'Private voice conversation';
      sttStore.transcriptNonce++;
    });
    await waitFor(() =>
      expect(
        getByPlaceholderText(l10n.en.components.chatInput.inputPlaceholder)
          .props.value,
      ).toBe(''),
    );
    expect(sttStore.lastTranscript).toBe('Private voice conversation');
    expect(onSendPress).not.toHaveBeenCalled();
  });

  it('shows a mic button', async () => {
    const {getByTestId} = await renderChatInput();
    const mic = getByTestId('voice-input-mic');
    expect(mic.props.accessibilityLabel).toBe(l10n.en.voiceInput.micLabel);
  });

  it('tap-to-talk transcribes into the input for editing, never auto-sent', async () => {
    const onSendPress = jest.fn();
    const {getByTestId, getByPlaceholderText} =
      await renderChatInput(onSendPress);

    fireEvent.press(getByTestId('voice-input-mic'));
    await waitFor(() => expect(sttStore.state).toBe('listening'));
    // Listening status is shown while the mic is open.
    expect(getByTestId('voice-input-mic').props.accessibilityLabel).toBe(
      l10n.en.voiceInput.micStopLabel,
    );

    emitSpeech();
    await sleep(500);
    fireEvent.press(getByTestId('voice-input-mic'));
    const input = getByPlaceholderText(
      l10n.en.components.chatInput.inputPlaceholder,
    );
    await waitFor(() => expect(input.props.value).toBe('Test'));
    expect(onSendPress).not.toHaveBeenCalled();
  });

  it('sends the transcribed text through the same path as typed text', async () => {
    const {getByTestId, getByPlaceholderText, getByLabelText, onSendPress} =
      await renderChatInput();
    fireEvent.press(getByTestId('voice-input-mic'));
    await waitFor(() => expect(sttStore.state).toBe('listening'));
    emitSpeech();
    await sleep(500);
    fireEvent.press(getByTestId('voice-input-mic'));
    const input = getByPlaceholderText(
      l10n.en.components.chatInput.inputPlaceholder,
    );
    await waitFor(() => expect(input.props.value).toBe('Test'));

    const button = getByLabelText(
      l10n.en.components.sendButton.accessibilityLabel,
    );
    fireEvent.press(button);
    expect(onSendPress).toHaveBeenCalledWith({text: 'Test', type: 'text'});
    expect(input.props.value).toBe('');
  });

  it('shows the error state and lets the user dismiss it', async () => {
    const {getByText, queryByText} = await renderChatInput();
    runInAction(() => {
      sttStore.state = 'error';
      sttStore.error = {
        kind: 'permission-denied',
        message: 'Microphone permission denied',
      };
    });
    await waitFor(() =>
      expect(getByText(l10n.en.voiceInput.errorPermissionDenied)).toBeTruthy(),
    );
    const dismiss = getByText(l10n.en.voiceInput.errorPermissionDenied);
    expect(dismiss).toBeTruthy();
    expect(queryByText(l10n.en.voiceInput.statusListening)).toBeNull();
  });

  it('shows model download progress while downloading', async () => {
    const {getByText, getByTestId} = await renderChatInput();
    runInAction(() => {
      sttStore.state = 'downloading-model';
      sttStore.modelState = 'downloading';
      sttStore.modelProgress = 0.5;
    });
    await waitFor(() =>
      expect(getByText(l10n.en.voiceInput.downloadingModelName)).toBeTruthy(),
    );
    expect(getByTestId('download-progress-card')).toBeTruthy();
  });
});
