import React from 'react';
import {Alert} from 'react-native';
import {runInAction} from 'mobx';
import {render, fireEvent, waitFor} from '../../../../../jest/test-utils';
import {modelStore} from '../../../../store';
import {setCatalogFeed} from '../../../../services/deviceRules/catalog';
import {CatalogPanel} from '../CatalogPanel';

jest.mock('../../../../services/deviceRules/catalog', () => ({
  setCatalogFeed: jest.fn(),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
const original = {
  models: modelStore.models,
  refresh: modelStore.refreshModelCatalog,
  status: modelStore.catalogStatus,
};
beforeEach(() => {
  jest.clearAllMocks();
  runInAction(() => {
    modelStore.models = [];
    modelStore.refreshModelCatalog = jest.fn().mockResolvedValue(undefined);
    modelStore.catalogStatus = {
      source: 'bundled',
      version: '2026-11-16.1',
      feedUrl: '',
      message:
        'Included with this app. Public catalog updates are not configured.',
    };
  });
});
afterAll(() => {
  runInAction(() => {
    modelStore.models = original.models;
    modelStore.refreshModelCatalog = original.refresh;
    modelStore.catalogStatus = original.status;
  });
});
it('reports bundled provenance, manually refreshes and opens the existing benchmark screen', () => {
  const screen = render(<CatalogPanel />);
  expect(
    screen.getByText(/Public catalog updates are not configured/),
  ).toBeTruthy();
  fireEvent.press(screen.getByText('Check catalog'));
  expect(modelStore.refreshModelCatalog).toHaveBeenCalledWith(true);
  fireEvent.press(screen.getByText('Measure performance'));
  expect(mockNavigate).toHaveBeenCalledWith('Benchmark');
});
it('saves a reviewed source and refreshes after persistence succeeds', async () => {
  (setCatalogFeed as jest.Mock).mockResolvedValue(undefined);
  const screen = render(<CatalogPanel />);
  fireEvent.press(screen.getByText('Update source'));
  fireEvent.changeText(
    screen.getByTestId('catalog-feed-url'),
    'https://catalog.example/android.json',
  );
  fireEvent.press(screen.getByText('Save source'));
  await waitFor(() =>
    expect(modelStore.refreshModelCatalog).toHaveBeenCalledWith(true),
  );
  expect(setCatalogFeed).toHaveBeenCalledWith(
    'https://catalog.example/android.json',
  );
});
it('preserves the current catalog and editor when a source setting cannot be saved', async () => {
  (setCatalogFeed as jest.Mock).mockRejectedValue(
    new Error('Could not save source'),
  );
  const alert = jest.spyOn(Alert, 'alert');
  const screen = render(<CatalogPanel />);
  fireEvent.press(screen.getByText('Update source'));
  fireEvent.press(screen.getByText('Save source'));
  await waitFor(() =>
    expect(alert).toHaveBeenCalledWith(
      'Catalog settings',
      'Could not save source',
    ),
  );
  expect(modelStore.refreshModelCatalog).not.toHaveBeenCalled();
  expect(screen.getByText('Save source')).toBeTruthy();
});
