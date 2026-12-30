const {Miniflare, convertV4MiniflareOptions} = require('miniflare');
const {join} = require('node:path');
const {readFileSync, mkdtempSync, rmSync} = require('node:fs');
const {randomBytes} = require('node:crypto');
const {execFileSync, spawn} = require('node:child_process');
const {once} = require('node:events');
const assert = require('node:assert/strict');
// The shell runner sets the working directory to android/. No live services
// or credentials. Test only the SQLite Durable Object in this local workerd.
const tmp = mkdtempSync(join(process.cwd(), 'app/build/cloud-tls-'));
const cert = join(tmp, 'cert.pem');
const key = join(tmp, 'key.pem');
async function run() {
  const password = randomBytes(36).toString('base64url');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-days',
      '1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    {stdio: 'ignore'},
  );
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      modulesRoot: join(process.cwd(), '../tools/thread-sync'),
      scriptPath: join(process.cwd(), '../tools/thread-sync/worker.mjs'),
      compatibilityDate: '2026-01-01',
      host: '127.0.0.1',
      port: 0,
      cf: false,
      https: true,
      httpsKey: readFileSync(key, 'utf8'),
      httpsCert: readFileSync(cert, 'utf8'),
      durableObjects: {
        NOTEBOOK: {className: 'PersonalNotebook', useSQLite: true},
      },
      bindings: {SYNC_PASSWORD: password},
      outboundService: () => new Response(null, {status: 403}),
    }),
  );
  try {
    const url = await worker.ready;
    assert.equal(url.protocol, 'https:');
    assert.equal(url.hostname, '127.0.0.1');
    const args = [
      '-cp',
      process.argv[2],
      'com.taskthread.app.CloudWorkerTestKt',
      cert,
      url.port,
    ];
    const child = spawn('java', args, {
      stdio: 'inherit',
      timeout: 180000,
      env: {
        PATH: process.env.PATH,
        E2E_APP_PASSWORD: password,
        E2E_PASSPHRASE: randomBytes(32).toString('base64url'),
      },
    });
    const [code] = await once(child, 'exit');
    assert.equal(code, 0);
  } finally {
    await worker.dispose();
  }
}
run()
  .catch(e => {
    console.error('Local Cloud Worker test failed', e.name, e.code);
    process.exitCode = 1;
  })
  .finally(() => rmSync(tmp, {recursive: true, force: true}));
