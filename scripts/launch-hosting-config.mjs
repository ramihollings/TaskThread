// Retain the existing Hosting rewrites. Only redirect old demo entry points.
// Use a separate config so local Hosting tests still exercise the actual page.
import {readFileSync} from 'node:fs';
const {hosting} = JSON.parse(
  readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'),
);
const redirects = ['/demo', '/demo/', '/demo/index.html'].map(source => ({
  source,
  destination: 'https://task-thread.subdued-ellipse.workers.dev/demo/',
  type: 302,
}));
hosting.redirects = [...redirects, ...(hosting.redirects ?? [])];
console.log(
  JSON.stringify({
    hosting,
    emulators: {hosting: {host: '127.0.0.1', port: 5010}},
  }),
);
