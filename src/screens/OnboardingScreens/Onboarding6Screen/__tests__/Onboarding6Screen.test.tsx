import {fireEvent} from '@testing-library/react-native';
import React from 'react';
import {runInAction} from 'mobx';
import {render, waitFor} from '../../../../../jest/test-utils';
import {L10nContext} from '../../../../utils';
import {l10n} from '../../../../locales';
import {uiStore, modelStore} from '../../../../store';
import {ModelOrigin} from '../../../../utils/types';
import {createModel} from '../../../../../jest/fixtures/models';
import {Onboarding6Screen} from '../Onboarding6Screen';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
  }),
}));
const renderScreen = () =>
  render(
    <L10nContext.Provider value={l10n.en}>
      <Onboarding6Screen />
    </L10nContext.Provider>,
  );
const originalModels = modelStore.models;
afterEach(() => {
  runInAction(() => {
    modelStore.models = originalModels;
  });
});
beforeEach(() => {
  runInAction(() => {
    uiStore.onboardingState = {
      currentStep: 6,
      selectedTopic: 'education',
      selectedModelId: null,
    };
    modelStore.models = [
      createModel({
        id: 'curated/small/model.gguf',
        name: 'Device-sized model',
        size: 123000000,
        origin: ModelOrigin.HF,
        isRulePreset: true,
        catalog: {rulesVersion: '2026-11-16.1', purposes: ['learning']},
      }),
    ];
  });
});
it('uses the device-filtered Library catalog for onboarding and selects its first fit', async () => {
  const {getByText, queryByText} = renderScreen();
  expect(queryByText(/Device-sized model/)).toBeNull();
  fireEvent.press(getByText('Review download options'));
  await waitFor(() => {
    expect(getByText(/Device-sized model/)).toBeTruthy();
    expect(uiStore.setOnboardingModelId).toHaveBeenCalledWith(
      'curated/small/model.gguf',
    );
  });
});
it('shows preparation while catalog hydration is pending and does not fall back to unrelated hardcoded recommendations', () => {
  runInAction(() => {
    modelStore.models = [];
  });
  const {getByText, queryByText} = renderScreen();
  expect(getByText('Preparing recommendations for this device…')).toBeTruthy();
  expect(queryByText(/Gemma 3 1B/)).toBeNull();
});
