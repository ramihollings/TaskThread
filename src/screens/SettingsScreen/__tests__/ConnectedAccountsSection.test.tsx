import React from 'react';

import {render, fireEvent, waitFor} from '../../../../jest/test-utils';

import {ConnectedAccountsSection} from '../ConnectedAccountsSection';
import {getApiKeyPreset} from '../../../api/providerConnect/presets';
import {findProviderServer} from '../../../api/providerConnect/connect';
import {serverStore} from '../../../store/ServerStore';
import {runInAction} from 'mobx';

function modelsResponse(modelIds: string[]) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: {forEach: (_cb: (v: string, k: string) => void) => {}},
    json: async () => ({
      data: modelIds.map(id => ({id, object: 'model', owned_by: 'test'})),
    }),
  };
}

describe('ConnectedAccountsSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    runInAction(() => {
      serverStore.servers = [];
      serverStore.serverModels.clear();
      serverStore.userSelectedModels = [];
    });
  });

  it('lists every provider with the plan cards honestly pending', () => {
    const {getByText, getByTestId, getAllByText} = render(
      <ConnectedAccountsSection />,
    );

    expect(getByText('Connected accounts')).toBeTruthy();
    // Plan sign-in is flag-off: pending notes show, buttons disabled.
    expect(getByText(/waiting for OpenAI partner approval/)).toBeTruthy();
    expect(getByText(/Grok plan sign-in is not available yet/)).toBeTruthy();
    expect(
      getByTestId('plan-connect-chatgpt').props.accessibilityState.disabled,
    ).toBe(true);
    expect(
      getByTestId('plan-connect-grok').props.accessibilityState.disabled,
    ).toBe(true);
    // Every API-key provider gets a card.
    for (const id of [
      'openai',
      'anthropic',
      'xai',
      'gemini',
      'openrouter',
      'custom',
    ]) {
      expect(getByTestId(`provider-card-${id}`)).toBeTruthy();
    }
    // The key-only rule is stated on the Anthropic and Google cards.
    expect(
      getAllByText(
        "Use an API key — subscription sign-in isn't allowed in other apps.",
      ),
    ).toHaveLength(2);
  });

  it('offers a chat model directly after xAI discovery and excludes media models', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        modelsResponse(['grok-imagine-image', 'grok-4-fast']),
      ) as any;
    const {getByTestId, getByText} = render(<ConnectedAccountsSection />);
    fireEvent.changeText(getByTestId('provider-key-xai'), 'example');
    fireEvent.press(getByTestId('provider-connect-xai'));
    await waitFor(() =>
      expect(getByText('Use grok-4-fast for chat')).toBeTruthy(),
    );
  });

  it('connects OpenAI with a pasted key and shows the model count', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(modelsResponse(['gpt-a']))
      .mockResolvedValueOnce(modelsResponse(['gpt-a'])) as any;

    const {getByTestId, getByText} = render(<ConnectedAccountsSection />);
    fireEvent.changeText(getByTestId('provider-key-openai'), 'sk-live');
    fireEvent.press(getByTestId('provider-connect-openai'));

    await waitFor(() => {
      expect(getByText(/Connected — 1 models available/)).toBeTruthy();
    });
    expect(findProviderServer(getApiKeyPreset('openai')!)).toBeTruthy();

    fireEvent.press(getByTestId('provider-disconnect-openai'));
    expect(findProviderServer(getApiKeyPreset('openai')!)).toBeUndefined();
  });
});
