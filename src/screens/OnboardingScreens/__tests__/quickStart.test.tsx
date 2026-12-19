import React from 'react';
import {act, fireEvent, render} from '../../../../jest/test-utils';
import {Onboarding1Screen} from '../Onboarding1Screen';
import {tutorialStore} from '../../Tutorial/tutorialStore';
import {uiStore} from '../../../store';
import {interests} from '../../../services/interests/store';
afterEach(() => jest.restoreAllMocks());

it('goes straight to a private workspace without a required model or a second tour', () => {
  const complete = jest
    .spyOn(uiStore, 'completeOnboarding')
    .mockImplementation(() => {});
  const dismiss = jest
    .spyOn(tutorialStore, 'dismissTutorial')
    .mockImplementation(() => {});
  try {
    const page = render(<Onboarding1Screen />, {
      withNavigation: true,
      withSafeArea: true,
    });
    expect(complete).not.toHaveBeenCalled();
    expect(page.getByTestId('onboarding-primary')).toBeTruthy();
    fireEvent.press(page.getByText('Start privately'));
    expect(dismiss).toHaveBeenCalled();
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({modelId: null}),
    );
  } finally {
    complete.mockRestore();
    dismiss.mockRestore();
  }
});

it('starts with real knowledge, waits for a successful save, and retains text on failure', async () => {
  const complete = jest
    .spyOn(uiStore, 'completeOnboarding')
    .mockImplementation(() => {});
  jest.spyOn(tutorialStore, 'dismissTutorial').mockImplementation(() => {});
  const save = jest
    .spyOn(interests, 'capture')
    .mockRejectedValueOnce(Error('disk full'))
    .mockResolvedValueOnce('a');
  const page = render(<Onboarding1Screen />, {
    withNavigation: true,
    withSafeArea: true,
  });
  expect(
    page.queryByText(/Plan a trip|Check a quote|review a design/),
  ).toBeNull();
  expect(save).not.toHaveBeenCalled();
  const note = 'Ravens remember faces #birds #memory';
  fireEvent.changeText(page.getByTestId('first-knot'), note);
  expect(page.queryByTestId('onboarding-primary')).toBeNull();
  await act(async () => fireEvent.press(page.getByText('Review knot')));
  expect(save).not.toHaveBeenCalled();
  expect(page.getByText('Your text')).toBeTruthy();
  await act(async () => fireEvent.press(page.getByText('Save to 2 threads')));
  expect(complete).not.toHaveBeenCalled();
  expect(page.getByRole('alert')).toBeTruthy();
  expect(page.getByText(note)).toBeTruthy();
  fireEvent.press(page.getByText('Back to edit'));
  expect(page.getByTestId('first-knot').props.value).toBe(note);
  await act(async () => fireEvent.press(page.getByText('Review knot')));
  await act(async () => fireEvent.press(page.getByText('Save to 2 threads')));
  expect(save).toHaveBeenLastCalledWith(note);
  expect(complete).toHaveBeenCalledTimes(1);
});
