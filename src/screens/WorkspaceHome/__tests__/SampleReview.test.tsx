import React from 'react';
import archive from '../../../../firebase/hosting/public/demo/replays.json';
import * as Keychain from 'react-native-keychain';
import {act, fireEvent, render} from '../../../../jest/test-utils';
import NativeEvidencePlayer from '../../../specs/NativeEvidencePlayer';
import {firebaseCloudClient} from '../../../services/firebase';
import {AgreementEditor} from '../Agreements';
import {SampleReview} from '../SampleReview';

jest.mock('../../../specs/NativeEvidencePlayer', () => ({
  speakSample: jest.fn().mockResolvedValue(null),
  stopSampleVoice: jest.fn(),
  playSample: jest.fn().mockResolvedValue(null),
  play: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

// Keep the archived fixture testable outside the user's agreement flow.
function Practice() {
  const [mode, setMode] = React.useState<'sample' | 'recap' | 'closed'>(
    'sample',
  );
  if (mode === 'closed') return null;
  if (mode === 'recap')
    return (
      <AgreementEditor
        initial=""
        cloud={false}
        uid="anon_test"
        onClose={() => setMode('closed')}
      />
    );
  return (
    <SampleReview
      onClose={() => setMode('closed')}
      onStart={() => setMode('recap')}
    />
  );
}
const sample = () => render(<Practice />, {withSafeArea: true});
it('keeps the archived launch example outside the agreement editor', () => {
  const view = render(
    <AgreementEditor cloud={false} uid="anon_test" onClose={jest.fn()} />,
    {withSafeArea: true},
  );
  expect(view.getByText('New recap')).toBeTruthy();
  expect(view.queryByText('Try a sample review')).toBeNull();
});

it('opens a bundled example and keeps sample notes and files out of real recaps', async () => {
  const cloud = jest.spyOn(firebaseCloudClient, 'agreement');
  const evidence = jest.spyOn(firebaseCloudClient, 'evidence');
  const save = jest.spyOn(Keychain, 'setGenericPassword');
  const page = sample();
  const press = (label: string) => fireEvent.press(page.getByText(label));
  fireEvent(page.getByTestId('sample-label'), 'load');
  fireEvent.press(page.getByLabelText('Enlarge proof'));
  fireEvent.press(page.getByLabelText('Show full proof'));
  press('Looks right');
  expect(page.queryByText('Draft correction')).toBeNull();
  await act(async () => {
    fireEvent.press(page.getByLabelText('Play feedback'));
  });
  expect(NativeEvidencePlayer?.playSample).toHaveBeenCalledWith('A', 0);
  press('Looks right');
  expect(page.getByText('The designer kept the wrong symbol.')).toBeTruthy();
  await act(async () => {
    press('Hear Thread');
  });
  expect(NativeEvidencePlayer?.speakSample).toHaveBeenCalledWith('A');
  press('See checklist');
  for (const [stamp, ms] of [
    ['0:03', 2340],
    ['0:06', 5400],
    ['0:07', 6970],
  ] as const) {
    await act(async () => {
      press(stamp);
    });
    expect(NativeEvidencePlayer?.playSample).toHaveBeenLastCalledWith('A', ms);
  }
  expect(page.getByText(/word below the waves/)).toBeTruthy();
  press('Draft correction');
  fireEvent.changeText(page.getByLabelText('Your reply'), 'I want the moon');
  press('Back to review');
  press('Take B');
  expect(page.queryByText('Draft correction')).toBeNull();
  press('Transcript');
  expect(page.getByText(/pointer moves to the amber sun/)).toBeTruthy();
  fireEvent(page.getByTestId('sample-label'), 'load');
  press('Looks right');
  press('Review approval');
  expect(page.getByLabelText('Your reply').props.value).toContain('amber sun');
  press('Back to review');
  press('Take C');
  press('Transcript');
  fireEvent(page.getByTestId('sample-label'), 'load');
  press('Ask first');
  expect(page.getByText('Needs clarification')).toBeTruthy();
  press('Draft a question');
  expect(page.getByLabelText('Your reply').props.value).toContain(
    'amber sun or the teal moon',
  );
  press('Back to review');
  press('Take A');
  press('Transcript');
  fireEvent(page.getByTestId('sample-label'), 'load');
  press('Needs edits');
  press('Draft correction');
  expect(page.getByLabelText('Your reply').props.value).toBe('I want the moon');
  press('Back to review');
  press('Start my own recap');
  expect(page.getByLabelText('Terms').props.value).toBe('');
  expect(page.queryByLabelText('Reviewer name')).toBeNull();
  press('Reviewer details');
  expect(page.getByLabelText('Reviewer name').props.value).toBe('');
  expect(NativeEvidencePlayer?.play).not.toHaveBeenCalled();
  expect(cloud).not.toHaveBeenCalled();
  expect(evidence).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

it('blocks a match when playback fails and allows a successful retry', async () => {
  const page = sample();
  fireEvent.press(page.getByText('Take B'));
  fireEvent(page.getByTestId('sample-label'), 'load');
  (NativeEvidencePlayer?.playSample as jest.Mock).mockRejectedValueOnce(
    new Error(),
  );
  const play = () =>
    act(async () => {
      fireEvent.press(page.getByLabelText('Play feedback'));
    });
  await play();
  expect(page.getByText(/clip couldn’t play/)).toBeTruthy();
  expect(page.getByText(/pointer moves to the amber sun/)).toBeTruthy();
  expect(page.queryByText('Looks right')).toBeNull();
  await play();
  fireEvent.press(page.getByText('Looks right'));
  expect(page.getByText('Review approval')).toBeTruthy();
  fireEvent(page.getByTestId('sample-label'), 'error');
  expect(page.queryByText('Review approval')).toBeNull();
  expect(page.getByText(/label couldn’t load/)).toBeTruthy();
});

it('clears the draft when the practice session ends', () => {
  let page = sample();
  fireEvent.press(page.getByText('Transcript'));
  fireEvent(page.getByTestId('sample-label'), 'load');
  fireEvent.press(page.getByText('Needs edits'));
  fireEvent.press(page.getByText('Draft correction'));
  fireEvent.changeText(page.getByLabelText('Your reply'), 'temporary');
  fireEvent.press(page.getByLabelText('Close editor'));
  fireEvent.press(page.getByLabelText('Close editor'));
  expect(page.queryByText('Transcript')).toBeNull();
  page.unmount();
  page = sample();
  expect(page.queryByText('temporary')).toBeNull();
  expect(page.queryByText('Draft correction')).toBeNull();
  expect(page.getByText('Transcript')).toBeTruthy();
});

it('stops voice on take changes and leaves the review usable after an audio failure', async () => {
  const page = sample();
  const press = (label: string) => fireEvent.press(page.getByText(label));
  const reveal = () => {
    fireEvent(page.getByTestId('sample-label'), 'load');
    press('Transcript');
    press('Ask first');
  };
  expect(page.queryByText('Hear Thread')).toBeNull();
  reveal();
  let finish!: () => void;
  (NativeEvidencePlayer?.speakSample as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
      }),
  );
  press('Hear Thread');
  expect(page.getByText('Stop voice')).toBeTruthy();
  press('Take C');
  expect(NativeEvidencePlayer?.stopSampleVoice).toHaveBeenCalled();
  await act(async () => finish());
  reveal();
  (NativeEvidencePlayer?.speakSample as jest.Mock).mockRejectedValueOnce(
    new Error('audio'),
  );
  await act(async () => {
    press('Hear Thread');
  });
  expect(page.getByText(/Voice unavailable/)).toBeTruthy();
  expect(page.getByText('Draft a question')).toBeTruthy();
});

it.each(archive.takes)(
  'opens saved Astra evidence and seeks each source in take $take',
  async ({take, suggestions}) => {
    const page = sample();
    const press = (label: string) => fireEvent.press(page.getByText(label));
    press('Take ' + take);
    fireEvent(page.getByTestId('sample-label'), 'load');
    press('Transcript');
    expect(page.queryByText('Saved Astra review')).toBeNull();
    press('Ask first');
    expect(page.getByText('Saved Astra review')).toBeTruthy();
    for (const [i, row] of suggestions.entries()) {
      if (i > 0) press(row.term);
      for (const copy of [
        row.source,
        row.location,
        row.observation,
        row.next,
      ].filter(Boolean))
        expect(page.getByText(copy)).toBeTruthy();
      await act(async () => {
        fireEvent.press(page.getByText(/^Replay 0:/));
      });
      expect(NativeEvidencePlayer?.playSample).toHaveBeenLastCalledWith(
        take,
        row.startMs,
      );
    }
  },
);

it('updates the field check when evidence changes and keeps drafts separate', () => {
  const page = sample();
  const press = (label: string) => fireEvent.press(page.getByText(label));
  press('Try the fence invoice');
  expect(page.getByText('Accepted quote · $660')).toBeTruthy();
  expect(page.getByText('Invoice · $810')).toBeTruthy();
  press('Compare totals');
  expect(page.getByText('$150 needs approval')).toBeTruthy();
  fireEvent.changeText(page.getByLabelText('Your reply'), 'Please check');
  press('Add signed change order');
  expect(page.getByText('Matches revised order')).toBeTruthy();
  expect(page.getByLabelText('Your reply').props.value).toContain('ten panels');
  press('Remove change order');
  expect(page.getByLabelText('Your reply').props.value).toBe('Please check');
  press('Back to the design video');
  expect(page.getByText('Take A')).toBeTruthy();
  press('Try the fence invoice');
  press('Compare totals');
  press('Start my own recap');
  expect(page.getByLabelText('Terms').props.value).toBe('');
  expect(NativeEvidencePlayer?.playSample).not.toHaveBeenCalled();
});

it('separates a hypothetical suggestion from the real saved findings', () => {
  const page = sample();
  fireEvent.press(page.getByText('Take C'));
  fireEvent.press(page.getByText('Transcript'));
  fireEvent(page.getByTestId('sample-label'), 'load');
  fireEvent.press(page.getByText('Ask first'));
  expect(page.getByText('Unclear')).toBeTruthy();
  expect(page.getAllByText('Requested')).toHaveLength(2);
  fireEvent.press(page.getByText('Simulate client confirmation'));
  expect(page.getByText(/Requested · Include/)).toBeTruthy();
  fireEvent.press(page.getByText('Undo confirmation'));
  expect(page.getByText(/Suggested · Ask/)).toBeTruthy();
});
