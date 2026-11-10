/**
 * OSS loopback gating: in the default Jest posture
 * (`__PHONE_AGENT__` = false, the prod Play posture) the OSS flag is
 * false, the commercial flag stays false, and the OSS connect refuses
 * before touching the listener or browser. A second test proves the
 * flag itself follows `__PHONE_AGENT__` via jest.resetModules, the
 * same mechanism the babel transform-define inlines at build time.
 */
jest.mock('../../../specs/NativeLoopback', () => ({
  __esModule: true,
  default: null,
}));

import {connectChatGPTOssLoopback} from '../ossLoopback';
import {chatgptOssLoopbackEnabled, chatgptPlanEnabled} from '../config';

describe('OSS loopback gating (prod posture)', () => {
  it('both ChatGPT flags are false by default', () => {
    expect((global as any).__PHONE_AGENT__).toBe(false);
    expect(chatgptOssLoopbackEnabled).toBe(false);
    expect(chatgptPlanEnabled).toBe(false);
  });

  it('connect refuses without starting a listener', async () => {
    const loopback = {
      startListener: jest.fn(async () => 51234),
      waitForCallback: jest.fn(),
      stopListener: jest.fn(async () => true),
    };
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          loopback: loopback as any,
          openBrowser: jest.fn(async () => {}),
          fetchImpl: jest.fn() as any,
          randomBytes: (n: number) => Array(n).fill(1),
        },
      ),
    ).rejects.toThrow(/not enabled in this build/);
    expect(loopback.startListener).not.toHaveBeenCalled();
  });

  it('chatgptOssLoopbackEnabled follows __PHONE_AGENT__ at import time', () => {
    jest.resetModules();
    (global as any).__PHONE_AGENT__ = true;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sideloadConfig = require('../config');
    expect(sideloadConfig.chatgptOssLoopbackEnabled).toBe(true);
    expect(sideloadConfig.chatgptPlanEnabled).toBe(false);

    jest.resetModules();
    (global as any).__PHONE_AGENT__ = false;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const prodConfig = require('../config');
    expect(prodConfig.chatgptOssLoopbackEnabled).toBe(false);
  });
});
