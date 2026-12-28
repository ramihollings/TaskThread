// css-select 5 and cheerio-select 2 still read domhandler predicates from
// domutils. Keep the patched parser and restore only those old re-exports.
// Remove when both consumers import the predicates from domhandler directly.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const project = createRequire(path.resolve('package.json'));
const entry = project.resolve('domutils');
const predicates = [
  'isTag',
  'isCDATA',
  'isText',
  'isComment',
  'isDocument',
  'hasChildren',
];
const dom = project('domutils');
const missing = predicates.filter(name => typeof dom[name] !== 'function');
if (missing.length) {
  const handler = createRequire(entry)('domhandler');
  if (!missing.every(name => typeof handler[name] === 'function')) {
    throw Error('Unexpected domhandler version');
  }
  const exportsLine =
    '\nexport { ' + missing.join(', ') + " } from 'domhandler';\n";
  fs.appendFileSync(entry, exportsLine);
}
