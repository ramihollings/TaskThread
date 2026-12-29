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

  it('opens one key form at a time with no unavailable subscriptions', () => {
    const view = render(<ConnectedAccountsSection />);
    expect(view.queryByText(/Coming soon/)).toBeNull();
    expect(view.queryByTestId('plan-connect-chatgpt')).toBeNull();
    expect(view.getByTestId('provider-key-openai').props.secureTextEntry).toBe(
      true,
    );
    for (const id of [
      'anthropic',
      'xai',
      'gemini',
      'openrouter',
      'custom',
      'openai',
    ]) {
      fireEvent.press(view.getByText('Other providers'));
      fireEvent.press(view.getByTestId('choose-provider-' + id));
      expect(view.queryByTestId('plan-connect-grok')).toBeNull();
      expect(view.getByTestId('provider-card-' + id)).toBeTruthy();
      expect(view.getAllByTestId(/^provider-editor-/)).toHaveLength(1);
      if (id === 'anthropic' || id === 'gemini') {
        expect(
          view.getByText(
            "Use an API key — subscription sign-in isn't allowed in other apps.",
          ),
        ).toBeTruthy();
      }
    }
  });

  it('offers OpenAI text chat ahead of xAI without selecting media or a paid model automatically', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        modelsResponse([
          'gpt-image-1',
          'gpt-4o-mini-tts',
          'gpt-4o-mini',
          'gpt-4o',
        ]),
      ) as any;
    const view = render(<ConnectedAccountsSection />);
    expect(view.getByTestId('provider-card-openai')).toBeTruthy();
    expect(view.queryByTestId('provider-card-xai')).toBeNull();
    fireEvent.changeText(view.getByTestId('provider-key-openai'), 'example');
    fireEvent.press(view.getByTestId('provider-connect-openai'));
    await waitFor(() =>
      expect(view.getByText('Use gpt-4o-mini for chat')).toBeTruthy(),
    );
    expect(serverStore.userSelectedModels).toHaveLength(0);
  });

  it('offers a chat model directly after xAI discovery and excludes media models', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        modelsResponse(['grok-imagine-image', 'grok-4-fast']),
      ) as any;
    const {getByTestId, getByText} = render(<ConnectedAccountsSection />);
    fireEvent.press(getByText('Other providers'));
    fireEvent.press(getByTestId('choose-provider-xai'));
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
      expect(getByText(/Connected · 1 model available/)).toBeTruthy();
    });
    expect(findProviderServer(getApiKeyPreset('openai')!)).toBeTruthy();

    fireEvent.press(getByTestId('provider-disconnect-openai'));
    expect(findProviderServer(getApiKeyPreset('openai')!)).toBeUndefined();
  });
});
