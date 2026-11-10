import {resolveRoute} from '../resolveRoute';

const CLOUD = {
  serverId: 'server-1',
  remoteModelId: 'gpt-4o',
  serverName: 'OpenAI',
};

describe('resolveRoute', () => {
  it('routes a light task to local', () => {
    const decision = resolveRoute({text: 'hi', localModelId: 'a/model'});
    expect(decision.tier).toBe('local');
    expect(decision.cloudUnavailable).toBe(false);
    expect(decision.localModelId).toBe('a/model');
  });

  it('routes a hard task to cloud when a cloud target exists', () => {
    const decision = resolveRoute({
      text: 'write an essay about the fall of Rome',
      cloudTarget: CLOUD,
      localModelId: 'a/model',
    });
    expect(decision.tier).toBe('cloud');
    expect(decision.cloudTarget).toBe(CLOUD);
    expect(decision.cloudUnavailable).toBe(false);
    expect(decision.reasons[0]).toContain('OpenAI');
  });

  it('stays local and says so when the task needs cloud but none is connected', () => {
    const decision = resolveRoute({
      text: 'write an essay about the fall of Rome',
      localModelId: 'a/model',
    });
    expect(decision.tier).toBe('local');
    expect(decision.cloudUnavailable).toBe(true);
    expect(decision.reasons[0]).toContain('No cloud connected');
  });

  it('stays local and says so for images without local vision and no cloud', () => {
    const decision = resolveRoute({
      text: 'what is in this photo?',
      hasImages: true,
      localVisionActive: false,
      localModelId: 'a/model',
    });
    expect(decision.tier).toBe('local');
    expect(decision.cloudUnavailable).toBe(true);
  });

  it('routes images to cloud when a cloud target exists', () => {
    const decision = resolveRoute({
      text: 'what is in this photo?',
      hasImages: true,
      localVisionActive: false,
      cloudTarget: CLOUD,
    });
    expect(decision.tier).toBe('cloud');
  });

  it('flags localUnavailable when no local model is downloaded', () => {
    const decision = resolveRoute({text: 'hi'});
    expect(decision.tier).toBe('local');
    expect(decision.localUnavailable).toBe(true);
  });

  it('is deterministic', () => {
    const input = {
      text: 'debug this crash: ' + 'error. '.repeat(60),
      historyTurns: 9,
      cloudTarget: CLOUD,
    };
    expect(resolveRoute(input)).toEqual(resolveRoute(input));
  });
});
