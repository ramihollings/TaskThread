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

it('tries both comparisons without saving examples or starting setup', () => {
  const complete = jest
    .spyOn(uiStore, 'completeOnboarding')
    .mockImplementation(() => {});
  const {interests} = require('../../../services/interests/store');
  const capture = jest.spyOn(interests, 'capture');
  try {
    const page = render(<Onboarding1Screen />, {
      withNavigation: true,
      withSafeArea: true,
    });
    fireEvent.press(page.getByText('Plan a trip'));
    expect(page.getByText(/75 min after/)).toBeTruthy();
    fireEvent.press(page.getByText('Try an earlier train'));
    expect(page.getByText(/90 min before/)).toBeTruthy();
    fireEvent.press(page.getByText('Check a quote'));
    expect(page.getByText(/250 over budget/)).toBeTruthy();
    fireEvent.press(page.getByText('Try a lower quote'));
    expect(page.getByText(/150 under budget/)).toBeTruthy();
    expect(page.getByText('Start privately')).toBeTruthy();
    expect(complete).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  } finally {
    complete.mockRestore();
    capture.mockRestore();
  }
});
