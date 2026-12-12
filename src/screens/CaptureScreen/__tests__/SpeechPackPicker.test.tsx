import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {SpeechPackPicker} from '../components/SpeechPackPicker';
import {sttStore} from '../../../store/STTStore';

jest.mock('../../../store/STTStore', () => ({
  sttStore: {
    init: jest.fn(async () => {}),
    selectedPackId: 'tiny.en',
    modelState: 'not-installed',
    selectSpeechPack: jest.fn(async () => {}),
    ensureModelDownload: jest.fn(async () => {}),
  },
}));

it('shows memory and storage tradeoffs before opt-in, and keeps downloading separate from selection', () => {
  const screen = render(<SpeechPackPicker />);
  expect(screen.getByText('Fast English · 78 MB')).toBeTruthy();
  fireEvent.press(screen.getByText('Change speech pack or language'));
  expect(screen.getByText(/more memory and time/)).toBeTruthy();
  expect(screen.getByText('English precision · 190 MB')).toBeTruthy();
  expect(screen.getByText('Multilingual precision · 190 MB')).toBeTruthy();
  expect(sttStore.selectSpeechPack).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('speech-pack-small-q5_1'));
  expect(sttStore.selectSpeechPack).toHaveBeenCalledWith(
    'small-q5_1',
    undefined,
  );
  expect(sttStore.ensureModelDownload).not.toHaveBeenCalled();
});
