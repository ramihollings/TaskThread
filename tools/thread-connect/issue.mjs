// Run locally on a private terminal. No network or filesystem writes.
import {randomBytes, randomUUID, createHash} from 'node:crypto';

const code = randomBytes(32).toString('base64url');
const digest = createHash('sha256').update(code).digest('hex');
const owner = process.argv[2] || 'tt_' + randomUUID();
if (!/^tt_[A-Za-z0-9_-]{16,64}$/.test(owner)) throw Error('Invalid owner');
console.log('Send only this access code to its owner\n' + code);
console.log(
  'Private ACCESS secret entry\n' + JSON.stringify({[digest]: owner}),
);
