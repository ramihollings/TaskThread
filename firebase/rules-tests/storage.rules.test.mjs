import assert from 'node:assert/strict';
import {after, before, beforeEach, describe, it} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {doc, getDoc, setDoc, writeBatch, runTransaction} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  ref,
  uploadBytes,
} from 'firebase/storage';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = 'demo-taskthread';
const ITEM_ID = 'hub_item_1';
const MISSING_ITEM_ID = 'hub_item_missing';
const MALFORMED_ITEM_ID = 'hub_item_no_creator';
const CREATOR_UID = 'creator-user-1';
const OTHER_UID = 'other-user-2';
const ANON_UID = 'anon-user-3';

function parseEmulatorHost(envVar, defaultHost, defaultPort) {
  const raw = process.env[envVar];
  if (!raw) {
    return {host: defaultHost, port: defaultPort};
  }
  const [host, portStr] = raw.split(':');
  return {
    host: host || defaultHost,
    port: Number(portStr) || defaultPort,
  };
}

let testEnv;

async function seedHubItem(itemId, data) {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'hub_items', itemId), data);
  });
}

async function seedStorageFile(path, bytes, contentType = 'application/json') {
  await testEnv.withSecurityRulesDisabled(async context => {
    const storage = context.storage();
    await uploadBytes(ref(storage, path), bytes, {contentType});
  });
}

describe('Firebase Storage rules: /hub/{itemId}/{fileName}', () => {
  before(async () => {
    const firestoreEmulator = parseEmulatorHost(
      'FIRESTORE_EMULATOR_HOST',
      '127.0.0.1',
      8080,
    );
    const storageEmulator = parseEmulatorHost(
      'FIREBASE_STORAGE_EMULATOR_HOST',
      '127.0.0.1',
      9199,
    );

    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: firestoreEmulator.host,
        port: firestoreEmulator.port,
        rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
      },
      storage: {
        host: storageEmulator.host,
        port: storageEmulator.port,
        rules: readFileSync(resolve(__dirname, '../storage.rules'), 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.clearStorage();
    await seedHubItem(ITEM_ID, {
      id: ITEM_ID,
      creatorId: CREATOR_UID,
      kind: 'skill',
      title: 'Test Skill',
      description: 'Test skill bundle',
      moderationStatus: 'approved',
      updatedAt: Date.now(),
    });
  });

  it('denies launch budget access to signed-in and anonymous clients', async () => {
    const path = 'evidenceLimits/astra-launch';
    await testEnv.withSecurityRulesDisabled(context =>
      setDoc(doc(context.firestore(), path), {ledger: 'reserved'}),
    );
    for (const client of [
      testEnv.authenticatedContext(CREATOR_UID),
      testEnv.unauthenticatedContext(),
    ]) {
      const budget = doc(client.firestore(), path);
      await assertFails(getDoc(budget));
      await assertFails(setDoc(budget, {ledger: 'reset'}));
    }
  });

  it('allows all nine private sync categories and rejects unknown categories', async () => {
    const db = testEnv.authenticatedContext(CREATOR_UID).firestore();
    const publish = channel => {
      const path = `users/${CREATOR_UID}/syncHeads/${channel}`;
      const batch = writeBatch(db);
      batch.set(doc(db, path), {version: 1, revision: 1, count: 1});
      batch.set(doc(db, path + '/parts/0'), {revision: 1, data: 'W10='});
      return batch.commit();
    };
    for (const channel of [
      'workspace', 'memories', 'dots', 'chats', 'skills', 'spaces', 'documents', 'meetings', 'interests',
    ]) {
      await assertSucceeds(publish(channel));
    }
    await assertFails(publish('unknown'));
  });

  it('requires an atomic private revision for every synced workspace part', async () => {
    const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
    const other = testEnv.authenticatedContext(OTHER_UID).firestore();
    const path = `users/${CREATOR_UID}/syncHeads/workspace`;
    const write = (db, revision, count = 1, previous = 0) => {
      const batch = writeBatch(db);
      batch.set(doc(db,path),{version:1,revision,count});
      for(let i=0;i<count;i++) batch.set(doc(db,path+'/parts/'+i),{revision,data:'e30='});
      for(let i=count;i<previous;i++) batch.delete(doc(db,path+'/parts/'+i));
      return batch.commit();
    };
    await assertFails(write(other,1));
    await assertFails(write(owner,2));
    await assertSucceeds(write(owner,1,10));
    await assertFails(write(owner,1));
    await assertFails(getDoc(doc(other,path+'/parts/0')));
    await assertFails(setDoc(doc(owner,path+'/parts/0'),{revision:1,data:'changed'}));
    await assertSucceeds(write(owner,2,1,10));
    await assertSucceeds(getDoc(doc(owner,path+'/parts/0')));
    await assertFails(setDoc(doc(owner,path),{version:1,revision:3,count:11}));
  });

  it('rejects a second phone racing the same revision and returns complete data on retry', async () => {
    const device = () => testEnv.authenticatedContext(CREATOR_UID).firestore();
    const a = device(), b = device();
    const path = `users/${CREATOR_UID}/syncHeads/workspace`;
    const publish = (db, revision, text) => runTransaction(db, async tx => {
      const head = doc(db, path);
      const current = (await tx.get(head)).data()?.revision ?? 0;
      if (current !== revision - 1) throw new Error('Stale revision');
      tx.set(head, {version: 1, revision, count: 1});
      tx.set(doc(db,path + '/parts/0'),{revision,data:Buffer.from(text).toString('base64')});
    });
    const outcomes = await Promise.allSettled([publish(a,1,'first'),publish(b,1,'second')]);
    assert.equal(outcomes.filter(result=>result.status==='fulfilled').length,1);
    const read = async db => {
      const part=(await getDoc(doc(db,path+'/parts/0'))).data();
      assert.equal(part.revision,(await getDoc(doc(db,path))).data().revision);
      return Buffer.from(part.data,'base64').toString();
    };
    const text=await read(b);
    assert.ok(['first','second'].includes(text));
    await publish(b,2,text+' ✓');
    assert.equal(await read(a),text+' ✓');
  });

  it('uses parent project membership for tasks and messages',async()=>{
    const owner=testEnv.authenticatedContext(CREATOR_UID).firestore();
    const peer=testEnv.authenticatedContext(OTHER_UID).firestore();
    const parent=doc(owner,'projects/shared');
    const project={id:'shared',ownerId:CREATOR_UID,memberIds:[OTHER_UID],name:'Team',updatedAt:1};
    await assertSucceeds(setDoc(parent,project));
    for(const kind of ['tasks','messages']){
      const path='projects/shared/'+kind+'/a';
      await assertSucceeds(setDoc(doc(peer,path),{text:'update'}));
      await assertSucceeds(getDoc(doc(owner,path)));
      await assertFails(getDoc(doc(testEnv.authenticatedContext('other').firestore(),path)));
    }
    await setDoc(parent,{...project,memberIds:[]});
    await assertFails(getDoc(doc(peer,'projects/shared/tasks/a')));
  });

  it('keeps a single private draft and rejects stale writes, including after clearing', async () => {
    const path = `users/${CREATOR_UID}/handoff/draft`;
    const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
    const other = testEnv.authenticatedContext(OTHER_UID).firestore();
    const anon = testEnv.authenticatedContext(ANON_UID, {
      firebase: {sign_in_provider: 'anonymous'},
    }).firestore();
    const ref = doc(owner, path);
    const data = {text: 'Draft', revision: 1, updatedAt: Date.now()};
    await assertFails(setDoc(doc(other, path), data));
    await assertFails(setDoc(doc(anon, `users/${ANON_UID}/handoff/draft`), data));
    await assertFails(setDoc(doc(owner, path + '2'), data));
    await assertFails(setDoc(ref, {...data, text: 'x'.repeat(4001)}));
    await assertFails(setDoc(ref, {...data, messages: []}));
    await assertFails(setDoc(ref, {...data, revision: 2}));
    await assertSucceeds(setDoc(ref, data));
    await assertSucceeds(getDoc(ref));
    await assertFails(getDoc(doc(other, path)));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), path)));
    await assertFails(setDoc(ref, {...data, text: 'stale'}));
    await assertSucceeds(setDoc(ref, {...data, revision: 2, text: ''}));
    await assertFails(setDoc(ref, {...data, revision: 2}));
    await assertSucceeds(setDoc(ref, {...data, revision: 3}));
  });

  it('limits schedule changes to the signed-in owner and the three supported check-ins', async () => {
    const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
    const other = testEnv.authenticatedContext(OTHER_UID).firestore();
    const id = 'wake_morning_brief';
    const path = `users/${CREATOR_UID}/wakes/${id}`;
    const prefs = {version: 2, id, enabled: true, timeZone: 'America/New_York',
      updatedAt: Date.now(), nextRunAt: Date.now() + 3600000};
    await assertFails(setDoc(doc(other,path),prefs));
    await assertFails(setDoc(doc(owner,path),{...prefs,leaseUntil:100}));
    await assertFails(setDoc(doc(owner,path),{...prefs,id:'other'}));
    await assertFails(setDoc(doc(owner,path),{...prefs,nextRunAt:0}));
    const evening='wake_evening_brief';
    await assertSucceeds(setDoc(doc(owner,`users/${CREATOR_UID}/wakes/${evening}`),{...prefs,id:evening}));
    await assertSucceeds(setDoc(doc(owner,path),prefs));
    await assertFails(getDoc(doc(other,path)));
    await assertFails(setDoc(doc(owner,path),{lastRunAt:100},{merge:true}));
    await assertFails(setDoc(doc(owner,path),{prompt:'unexpected'},{merge:true}));
    await testEnv.withSecurityRulesDisabled(context =>
      setDoc(doc(context.firestore(),path),{lastRunAt:Date.now()},{merge:true}));
    await assertSucceeds(setDoc(doc(owner,path),{enabled:false},{merge:true}));
  });

  it('keeps check-in results private and server-written', async () => {
    const path=`users/${CREATOR_UID}/wakeResults/wake_3am_dream`;
    const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
    const other = testEnv.authenticatedContext(OTHER_UID).firestore();
    await assertFails(setDoc(doc(owner,path), {text:'forged'}));
    await testEnv.withSecurityRulesDisabled(context =>
      setDoc(doc(context.firestore(),path), {text:'private'}));
    await assertFails(getDoc(doc(other,path)));
    await assertSucceeds(getDoc(doc(owner,path)));
  });

  it('restricts project snapshots to owners and explicitly listed members', async () => {
    const path = 'projects/private';
    await testEnv.withSecurityRulesDisabled(context =>
      setDoc(doc(context.firestore(), path), {
        ownerId: CREATOR_UID,
        memberIds: [OTHER_UID],
        project: {id: 'private', name: 'Private'},
      }),
    );
    const read = uid => getDoc(doc(testEnv.authenticatedContext(uid).firestore(), path));
    await assertSucceeds(read(CREATOR_UID));
    await assertSucceeds(read(OTHER_UID));
    await assertFails(read(ANON_UID));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), path)));
  });

  after(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  describe('Firestore assistant data', () => {
    it('keeps memory readable and editable only by its owner', async () => {
      const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
      const other = testEnv.authenticatedContext(OTHER_UID).firestore();
      const path = 'users/' + CREATOR_UID + '/core/memory';
      const value = {kind: 'memory', content: 'Local test', updatedAt: 123};
      await assertSucceeds(setDoc(doc(owner, path), value));
      await assertSucceeds(getDoc(doc(owner, path)));
      await assertFails(getDoc(doc(other, path)));
      await assertFails(setDoc(doc(other, path), value));
    });

    it('leaves approval and audit writes to the backend', async () => {
      const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
      for (const collection of ['pendingActions', 'audit']) {
        const path = 'users/' + CREATOR_UID + '/' + collection + '/sample';
        await assertFails(setDoc(doc(owner, path), {status: 'approved'}));
      }
    });

    it('validates assistant policy settings', async () => {
      const owner = testEnv.authenticatedContext(CREATOR_UID).firestore();
      const policy = doc(owner, 'users/' + CREATOR_UID + '/settings/policy');
      await assertFails(setDoc(policy, {allowed: true}));
      await assertSucceeds(setDoc(policy, {allowed: [], blocked: [], rules: [], updatedAt: 42}));
    });
  });

  describe('public reads', () => {
    it('allows unauthenticated and authenticated users to read hub bundles', async () => {
      const payload = new TextEncoder().encode('{"name":"skill"}');
      await seedStorageFile(`hub/${ITEM_ID}/bundle.json`, payload);

      const unauthStorage = testEnv.unauthenticatedContext().storage();
      await assertSucceeds(getBytes(ref(unauthStorage, `hub/${ITEM_ID}/bundle.json`)));

      const otherStorage = testEnv.authenticatedContext(OTHER_UID).storage();
      await assertSucceeds(getBytes(ref(otherStorage, `hub/${ITEM_ID}/bundle.json`)));
    });
  });

  describe('creator create, update, and delete', () => {
    it('allows the item creator to create allowed bundle types under 2 MiB', async () => {
      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();

      await assertSucceeds(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/manifest.json`),
          new TextEncoder().encode('{"version":1}'),
          {contentType: 'application/json'},
        ),
      );

      await assertSucceeds(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/README.md`),
          new TextEncoder().encode('# Skill docs'),
          {contentType: 'text/markdown'},
        ),
      );

      await assertSucceeds(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/bundle.zip`),
          new Uint8Array([0x50, 0x4b, 0x05, 0x06]),
          {contentType: 'application/zip'},
        ),
      );
    });

    it('allows the item creator to update an existing bundle', async () => {
      await seedStorageFile(
        `hub/${ITEM_ID}/manifest.json`,
        new TextEncoder().encode('{"version":1}'),
        'application/json',
      );

      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();
      await assertSucceeds(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/manifest.json`),
          new TextEncoder().encode('{"version":2}'),
          {contentType: 'application/json'},
        ),
      );
    });

    it('allows the item creator to delete an existing bundle', async () => {
      await seedStorageFile(
        `hub/${ITEM_ID}/manifest.json`,
        new TextEncoder().encode('{"version":1}'),
        'application/json',
      );

      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();
      await assertSucceeds(
        deleteObject(ref(creatorStorage, `hub/${ITEM_ID}/manifest.json`)),
      );
    });
  });

  describe('unauthorized writes and deletes', () => {
    it('denies create, update, and delete for another authenticated user', async () => {
      await seedStorageFile(
        `hub/${ITEM_ID}/existing.json`,
        new TextEncoder().encode('{"version":1}'),
        'application/json',
      );

      const otherStorage = testEnv.authenticatedContext(OTHER_UID).storage();

      await assertFails(
        uploadBytes(
          ref(otherStorage, `hub/${ITEM_ID}/new.json`),
          new TextEncoder().encode('{"hijacked":true}'),
          {contentType: 'application/json'},
        ),
      );

      await assertFails(
        uploadBytes(
          ref(otherStorage, `hub/${ITEM_ID}/existing.json`),
          new TextEncoder().encode('{"hijacked":true}'),
          {contentType: 'application/json'},
        ),
      );

      await assertFails(
        deleteObject(ref(otherStorage, `hub/${ITEM_ID}/existing.json`)),
      );
    });

    it('denies create, update, and delete for an anonymous user who is not the creator', async () => {
      await seedStorageFile(
        `hub/${ITEM_ID}/existing.json`,
        new TextEncoder().encode('{"version":1}'),
        'application/json',
      );

      const anonStorage = testEnv
        .authenticatedContext(ANON_UID, {
          firebase: {sign_in_provider: 'anonymous'},
        })
        .storage();

      await assertFails(
        uploadBytes(
          ref(anonStorage, `hub/${ITEM_ID}/anon.json`),
          new TextEncoder().encode('{"anon":true}'),
          {contentType: 'application/json'},
        ),
      );

      await assertFails(
        uploadBytes(
          ref(anonStorage, `hub/${ITEM_ID}/existing.json`),
          new TextEncoder().encode('{"anon":true}'),
          {contentType: 'application/json'},
        ),
      );

      await assertFails(
        deleteObject(ref(anonStorage, `hub/${ITEM_ID}/existing.json`)),
      );
    });

    it('denies create, update, and delete for unauthenticated callers', async () => {
      await seedStorageFile(
        `hub/${ITEM_ID}/existing.json`,
        new TextEncoder().encode('{"version":1}'),
        'application/json',
      );

      const unauthStorage = testEnv.unauthenticatedContext().storage();

      await assertFails(
        uploadBytes(
          ref(unauthStorage, `hub/${ITEM_ID}/new.json`),
          new TextEncoder().encode('{"unauth":true}'),
          {contentType: 'application/json'},
        ),
      );

      await assertFails(
        deleteObject(ref(unauthStorage, `hub/${ITEM_ID}/existing.json`)),
      );
    });

    it('denies uploads when the matching Firestore hub_items document does not exist', async () => {
      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();

      await assertFails(
        uploadBytes(
          ref(creatorStorage, `hub/${MISSING_ITEM_ID}/manifest.json`),
          new TextEncoder().encode('{"version":1}'),
          {contentType: 'application/json'},
        ),
      );
    });

    it('denies uploads when the Firestore hub_items document has no creatorId', async () => {
      await seedHubItem(MALFORMED_ITEM_ID, {
        id: MALFORMED_ITEM_ID,
        kind: 'skill',
        title: 'Malformed',
      });

      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();

      await assertFails(
        uploadBytes(
          ref(creatorStorage, `hub/${MALFORMED_ITEM_ID}/manifest.json`),
          new TextEncoder().encode('{"version":1}'),
          {contentType: 'application/json'},
        ),
      );
    });
  });

  describe('content type and size validation', () => {
    it('denies disallowed content types even for the item creator', async () => {
      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();

      await assertFails(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/index.html`),
          new TextEncoder().encode('<script>alert(1)</script>'),
          {contentType: 'text/html'},
        ),
      );

      await assertFails(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/payload.js`),
          new TextEncoder().encode('console.log(1)'),
          {contentType: 'application/javascript'},
        ),
      );

      await assertFails(
        uploadBytes(
          ref(creatorStorage, `hub/${ITEM_ID}/icon.svg`),
          new TextEncoder().encode('<svg/>'),
          {contentType: 'image/svg+xml'},
        ),
      );
    });

    it('denies uploads of 2 MiB or larger even for the item creator', async () => {
      const creatorStorage = testEnv.authenticatedContext(CREATOR_UID).storage();
      const twoMiB = new Uint8Array(2 * 1024 * 1024);

      await assertFails(
        uploadBytes(ref(creatorStorage, `hub/${ITEM_ID}/large.json`), twoMiB, {
          contentType: 'application/json',
        }),
      );
    });
  });

  describe('private /users/{uid}/vault access', () => {
    it('allows owner upload, read and delete and denies other users', async () => {
      const ownerStorage = testEnv.authenticatedContext(CREATOR_UID).storage();
      const otherStorage = testEnv.authenticatedContext(OTHER_UID).storage();

      await assertSucceeds(
        uploadBytes(
          ref(ownerStorage, `users/${CREATOR_UID}/vault/note.bin`),
          new Uint8Array([1, 2, 3]),
          {contentType: 'application/octet-stream'},
        ),
      );

      await assertFails(
        uploadBytes(
          ref(otherStorage, `users/${CREATOR_UID}/vault/note.bin`),
          new Uint8Array([4, 5, 6]),
          {contentType: 'application/octet-stream'},
        ),
      );
      const vaultPath = `users/${CREATOR_UID}/vault/note.bin`;
      await assertSucceeds(getBytes(ref(ownerStorage, vaultPath)));
      await assertFails(getBytes(ref(otherStorage, vaultPath)));
      await assertFails(deleteObject(ref(otherStorage, vaultPath)));
      await assertSucceeds(deleteObject(ref(ownerStorage, vaultPath)));
    });
  });
});
