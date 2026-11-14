const path = require('path');
const {transformFileSync} = require('@babel/core');
const {minify} = require('terser');

async function compile(phoneAgent) {
  const transformed = transformFileSync(
    path.resolve(__dirname, '../../src/store/ProviderAuthStore.ts'),
    {
      babelrc: false,
      configFile: false,
      presets: ['module:@react-native/babel-preset'],
      plugins: [
        ['@babel/plugin-proposal-decorators', {legacy: true}],
        ['transform-define', {__PHONE_AGENT__: phoneAgent}],
      ],
    },
  );
  return (await minify(transformed.code, {mangle: false, compress: true})).code;
}

test('prod provider store compilation excludes the OSS implementation dependency', async () => {
  expect(await compile(false)).not.toContain('providerConnect/ossLoopback');
});

test('sideload provider store compilation retains OSS and commercial flows', async () => {
  const compiled = await compile(true);
  expect(compiled).toContain('providerConnect/ossLoopback');
  expect(compiled).toContain('connectChatGPTOssLoopback');
  expect(compiled).toContain('refreshChatGPTOssTokens');
  expect(compiled).toContain('refreshChatGPTTokens');
});
