import {resolveSttSource} from '../selectSource';

const cloudTarget = {
  serverId: 'server-1',
  remoteModelId: 'openai/whisper-1',
  serverName: 'OpenAI',
  isPlan: false,
  isOpenRouterAuto: false,
};

describe('resolveSttSource', () => {
  it('auto prefers on-device when the model is ready', () => {
    expect(
      resolveSttSource({preference: 'auto', modelReady: true, cloudTarget}),
    ).toEqual({source: 'on-device'});
  });

  it('auto falls back to cloud when the model is missing', () => {
    expect(
      resolveSttSource({preference: 'auto', modelReady: false, cloudTarget}),
    ).toEqual({source: 'cloud'});
  });

  it('auto is unavailable when neither backend exists', () => {
    expect(
      resolveSttSource({
        preference: 'auto',
        modelReady: false,
        cloudTarget: undefined,
      }),
    ).toEqual({source: undefined, reason: 'unavailable'});
  });

  it('on-device never silently falls back to cloud', () => {
    expect(
      resolveSttSource({
        preference: 'on-device',
        modelReady: false,
        cloudTarget,
      }),
    ).toEqual({source: undefined, reason: 'no-model'});
    expect(
      resolveSttSource({
        preference: 'on-device',
        modelReady: true,
        cloudTarget: undefined,
      }),
    ).toEqual({source: 'on-device'});
  });

  it('cloud requires a connected provider', () => {
    expect(
      resolveSttSource({
        preference: 'cloud',
        modelReady: true,
        cloudTarget: undefined,
      }),
    ).toEqual({source: undefined, reason: 'no-provider'});
    expect(
      resolveSttSource({preference: 'cloud', modelReady: false, cloudTarget}),
    ).toEqual({source: 'cloud'});
  });
});
