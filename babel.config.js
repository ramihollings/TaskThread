module.exports = function (api) {
  const cacheKey = api.cache.using(() => {
    const envName =
      process.env.BABEL_ENV || process.env.NODE_ENV || 'development';
    const variant = process.env.TASKTHREAD_ANDROID_VARIANT;
    if (variant && !/^(prod|e2e)(Debug|Release|ReleaseE2e)$/.test(variant)) {
      throw new Error('Unknown Android bundle variant');
    }
    const isE2E = variant
      ? variant.startsWith('e2e')
      : process.env.E2E_BUILD === 'true';
    // Google Play prohibits accessibility-based autonomous agents, so
    // __PHONE_AGENT__ stays false for every Android bundle variant.
    const isPhoneAgent = variant
      ? false
      : process.env.PHONE_AGENT_BUILD === 'true';
    if (
      variant &&
      process.env.PHONE_AGENT_BUILD &&
      process.env.PHONE_AGENT_BUILD !== 'false'
    ) {
      throw new Error('Android variant conflicts with PHONE_AGENT_BUILD');
    }
    // Default ON for E2E builds; the onboarding spec sets
    // E2E_SKIP_ONBOARDING=false so the flow actually mounts.
    const skipOnboarding = isE2E && process.env.E2E_SKIP_ONBOARDING !== 'false';
    return `${envName}:${isE2E}:${skipOnboarding}:${isPhoneAgent}`;
  });
  const [envName, e2eFlag, skipFlag, phoneAgentFlag] = cacheKey.split(':');
  const isTest = envName === 'test';
  const isE2E = e2eFlag === 'true';
  const skipOnboarding = skipFlag === 'true';
  const isPhoneAgent = phoneAgentFlag === 'true';

  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      ...(!isTest
        ? [
            ['module:react-native-dotenv', {moduleName: '@env'}],
            [
              'transform-define',
              {
                __E2E__: isE2E,
                __E2E_SKIP_ONBOARDING__: skipOnboarding,
                __PHONE_AGENT__: isPhoneAgent,
              },
            ],
          ]
        : []),
      ['@babel/plugin-proposal-decorators', {legacy: true}],
      '@babel/plugin-transform-export-namespace-from', //Zod 4 uses modern JavaScript syntax (export * as) that needs to be transformed by Babel
      // 'react-native-reanimated/plugin', // this is not needed in 4.x
      'react-native-worklets/plugin', // must stay last
    ],
  };
};
