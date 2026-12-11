import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Module from 'node:module';

const require = createRequire(import.meta.url);

// Stub firebase-admin before loading compiled firebase/functions/lib/index.js
let activePolicy = {};

const fakeFirestore = {
  doc(path) {
    return {
      async get() {
        if (path.endsWith('/settings/policy')) {
          return {
            exists: true,
            data: () => activePolicy,
          };
        }
        return {exists: false, data: () => undefined};
      },
      async set() {},
      collection() {
        return {
          async add() {},
        };
      },
    };
  },
};

const fakeAdmin = {
  apps: [{options: {projectId: 'test-project'}}],
  initializeApp() {},
  app() {
    return {options: {projectId: 'test-project'}};
  },
  firestore: Object.assign(() => fakeFirestore, {
    FieldValue: {
      arrayUnion: (...args) => args,
    },
  }),
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'firebase-admin') {
    return fakeAdmin;
  }
  return originalLoad.call(this, request, parent, isMain);
};

const {extractInnerComposioSlugs, checkPolicyForUser} = require('../lib/index.js');

Module._load = originalLoad;

test('extractInnerComposioSlugs fails closed on empty, whitespace, null, and partially malformed input.tools', () => {
  assert.deepEqual(
    extractInnerComposioSlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: ''}],
    }),
    ['COMPOSIO_MULTI_EXECUTE_TOOL'],
  );

  assert.deepEqual(
    extractInnerComposioSlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: '   '}, {slug: ''}],
    }),
    ['COMPOSIO_MULTI_EXECUTE_TOOL'],
  );

  assert.deepEqual(
    extractInnerComposioSlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: 'memory_search'}, {tool_slug: ''}],
    }),
    ['memory_search', 'COMPOSIO_MULTI_EXECUTE_TOOL'],
  );

  assert.deepEqual(
    extractInnerComposioSlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [null, 42, {tool_slug: 'memory_search'}],
    }),
    ['memory_search', 'COMPOSIO_MULTI_EXECUTE_TOOL'],
  );

  assert.deepEqual(
    extractInnerComposioSlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: 'memory_search'}, {slug: 'COMPOSIO_SEARCH_TOOLS'}],
    }),
    ['memory_search', 'COMPOSIO_SEARCH_TOOLS'],
  );

  assert.deepEqual(extractInnerComposioSlugs('   ', {}), []);
});

test('checkPolicyForUser blocks vacuous meta-tool, case-variant blocked slug, and never-email external recipient', async () => {
  activePolicy = {
    allowed: [],
    blocked: ['COMPOSIO_MULTI_EXECUTE_TOOL', 'GMAIL_SEND_EMAIL'],
    rules: ['Never email external contacts'],
  };

  const vacuousGate = await checkPolicyForUser(
    'u1',
    'COMPOSIO_MULTI_EXECUTE_TOOL',
    {tools: [{tool_slug: ''}]},
  );
  const caseGate = await checkPolicyForUser('u1', 'gmail_send_email', {
    to: 'user@example.com',
  });
  const emailRuleGate = await checkPolicyForUser('u1', 'GMAIL_SEND_EMAIL_V2', {
    to: 'outside@other-domain.example',
    subject: 'Test',
  });
  const wrappedReadOnlyWhenMetaBlocked = await checkPolicyForUser(
    'u1',
    'COMPOSIO_MULTI_EXECUTE_TOOL',
    {tools: [{tool_slug: 'memory_search'}]},
  );

  assert.equal(vacuousGate, 'block');
  assert.equal(caseGate, 'block');
  assert.equal(emailRuleGate, 'block');
  assert.equal(wrappedReadOnlyWhenMetaBlocked, 'block');
});

test('checkPolicyForUser confirms malformed or empty slug lists when meta-tool is not blocked', async () => {
  activePolicy = {
    allowed: ['CUSTOM_SAFE_TOOL'],
    blocked: ['GMAIL_SEND_EMAIL'],
    rules: ['Never email external contacts'],
  };

  // Empty slug entry -> confirm (never vacuous allow)
  assert.equal(
    await checkPolicyForUser('u1', 'COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: ''}],
    }),
    'confirm',
  );

  // Mixed read-only + malformed entry -> confirm
  assert.equal(
    await checkPolicyForUser('u1', 'COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: 'memory_search'}, {tool_slug: ''}],
    }),
    'confirm',
  );

  // Mixed blocked + malformed entry -> block
  assert.equal(
    await checkPolicyForUser('u1', 'COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [{tool_slug: 'gmail_send_email'}, null],
    }),
    'block',
  );

  // Empty outer toolName -> confirm (never vacuous allow)
  assert.equal(await checkPolicyForUser('u1', '   ', {}), 'confirm');

  // Valid read-only and allowed slugs (including mixed case) -> allow
  assert.equal(
    await checkPolicyForUser('u1', 'COMPOSIO_MULTI_EXECUTE_TOOL', {
      tools: [
        {tool_slug: 'MEMORY_SEARCH'},
        {slug: 'custom_safe_tool'},
        {tool_slug: 'composio_search_tools'},
      ],
    }),
    'allow',
  );
});

test('checkPolicyForUser supports optional internalDomains allowlist for never-email rules', async () => {
  activePolicy = {
    allowed: [],
    blocked: [],
    rules: ['Never email external contacts'],
    internalDomains: ['company.example'],
  };

  assert.equal(
    await checkPolicyForUser('u1', 'GMAIL_SEND_EMAIL_V2', {
      to: 'teammate@company.example',
      subject: 'Standup',
    }),
    'confirm',
  );

  assert.equal(
    await checkPolicyForUser('u1', 'GMAIL_SEND_EMAIL_V2', {
      to: 'outside@other-domain.example',
      subject: 'Hello',
    }),
    'block',
  );

  // No email address present in payload fails closed to block
  assert.equal(
    await checkPolicyForUser('u1', 'GMAIL_SEND_EMAIL_V2', {
      subject: 'Missing recipient',
    }),
    'block',
  );
});
