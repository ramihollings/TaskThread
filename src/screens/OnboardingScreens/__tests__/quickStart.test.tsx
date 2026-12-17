import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {Onboarding1Screen} from '../Onboarding1Screen';
import {tutorialStore} from '../../Tutorial/tutorialStore';
import {uiStore} from '../../../store';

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
