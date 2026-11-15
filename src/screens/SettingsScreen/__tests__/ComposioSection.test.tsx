import React from 'react';
import {runInAction} from 'mobx';

import {render, fireEvent, waitFor} from '../../../../jest/test-utils';

import {ComposioSection} from '../ComposioSection';
import {composioStore} from '../../../store/ComposioStore';

describe('ComposioSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    runInAction(() => {
      composioStore.hasApiKey = false;
      composioStore.connections = [];
      composioStore.status = 'idle';
      composioStore.errorMessage = null;
    });
  });

  it('explains Composio plainly and asks for the user\u2019s own key', () => {
    const {getByText, getByTestId} = render(<ComposioSection />);
    expect(getByText('Connect apps with Composio')).toBeTruthy();
    expect(getByText(/runs through Composio/)).toBeTruthy();
    expect(getByText(/bring your own Composio account/)).toBeTruthy();
    expect(getByTestId('composio-api-key-input')).toBeTruthy();
    expect(getByTestId('composio-save-key')).toBeTruthy();
  });

  it('with a key saved, lists the popular apps to connect', () => {
    runInAction(() => {
      composioStore.hasApiKey = true;
    });
    const {getByTestId, getByText} = render(<ComposioSection />);
    for (const slug of [
      'gmail',
      'googlecalendar',
      'github',
      'slack',
      'notion',
    ]) {
      expect(getByTestId(`composio-toolkit-${slug}`)).toBeTruthy();
    }
    expect(getByText(/No apps connected yet/)).toBeTruthy();
    expect(getByTestId('composio-remove-key')).toBeTruthy();
  });

  it('shows connected apps with their status', () => {
    runInAction(() => {
      composioStore.hasApiKey = true;
      composioStore.connections = [
        {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
      ];
    });
    const {getByTestId, getByText} = render(<ComposioSection />);
    expect(getByTestId('composio-connection-gmail')).toBeTruthy();
    expect(getByText(/gmail — ACTIVE/)).toBeTruthy();
  });

  it('saving a key calls the store with the pasted value', async () => {
    const spy = jest
      .spyOn(composioStore, 'setApiKey')
      .mockResolvedValue(undefined);
    const {getByTestId} = render(<ComposioSection />);
    fireEvent.changeText(getByTestId('composio-api-key-input'), 'ak-typed');
    fireEvent.press(getByTestId('composio-save-key'));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('ak-typed');
    });
    spy.mockRestore();
  });
});
