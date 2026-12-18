/* eslint-env node, es2021 */
// Build only the static launch pages. Keep Firebase APIs, review tokens, Hub
// and project-sharing surfaces out of the public demo deployment.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const from = join(root, 'firebase/hosting/public');
const to = resolve(process.argv[2] || 'dist/launch');
if (existsSync(to)) throw Error('Choose an empty output path');
const host = new URL(process.argv[3]);
if (
  host.protocol !== 'https:' ||
  host.username ||
  host.password ||
  host.href !== host.origin + '/'
)
  throw Error('Supply a public HTTPS origin');
const files = [
  'index.html',
  'desk.js',
  'desk.css',
  'recap.js',
  'cover.png',
  'thread.svg',
  'label.svg',
  'attention.svg',
  'done.svg',
  'terms.html',
  'android/index.html',
  'android/app.css',
  'android/Task-Thread-0.50.0-guide.pdf',
  'android/Task-Thread-0.51.0-guide.pdf',
  'demo/index.html',
  'demo/demo.css',
  'demo/demo.js',
  'demo/participate.js',
  'demo/participate.css',
  'demo/cover.jpg',
  'demo/Inter-Regular.woff',
  'demo/Inter-SemiBold.woff',
  'demo/OFL.txt',
  'demo/icon.svg',
  'demo/avatar.svg',
  'demo/revision.png',
  'demo/replays.json',
  'demo/review.vtt',
  'demo/walkthrough.mp4',
  'demo/fence.json',
  'demo/field/index.html',
  'demo/field/field.css',
  'demo/field/field.js',
  ...['A', 'B', 'C'].flatMap(t => [
    'demo/review-' + t + '.mp4',
    'demo/poster-' + t + '.jpg',
    'demo/thread-' + t + '.mp3',
  ]),
];
mkdirSync(join(to, 'demo/field'), {recursive: true});
mkdirSync(join(to, 'android'));
for (const dest of [...files, 'demo/check.html', 'privacy.html']) {
  const src =
    dest === 'demo/check.html'
      ? 'index.html'
      : dest === 'privacy.html'
        ? 'privacy-policy.html'
        : dest;
  const target = join(to, dest);
  if (/\.(html|js|css)$/.test(src)) {
    let content = readFileSync(join(from, src), 'utf8').replaceAll(
      'https://task-thread-e8aad.web.app',
      host.origin,
    );
    if (
      /\/v1\/|cloudfunctions\.net|\.firebaseapp\.com|\.web\.app|\bsk-(?:proj-)?[a-zA-Z0-9_-]{35,}/.test(
        content,
      )
    )
      throw Error('Unexpected network endpoint or credential in ' + src);
    if (['demo/index.html', 'demo/field/index.html'].includes(src))
      content = content.replace(
        '</head>',
        '<meta name="sample-counter" content="anonymous"></head>',
      );
    writeFileSync(target, content);
  } else {
    cpSync(join(from, src), target);
  }
}
const headers = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'))
  .hosting.headers;
const policy = prefix =>
  headers
    .find(rule => rule.source.startsWith(prefix))
    .headers.find(h => h.key === 'Content-Security-Policy').value;
const privatePage = policy('/{,index');
const sample = policy('/demo');
writeFileSync(
  join(to, '_headers'),
  [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), display-capture=()',
    '  Cache-Control: no-cache',
    ...['/', '/index.html', '/android', '/android/*'].flatMap(path => [
      path,
      '  Content-Security-Policy: ' + privatePage,
    ]),
    '/demo/*',
    '  Content-Security-Policy: ' + sample,
    '',
  ].join('\n'),
);
console.log(
  'Staged ' + (files.length + 2) + ' static assets and security headers.',
);
