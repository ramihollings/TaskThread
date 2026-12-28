// Exercise real dependencies outside Jest's transformer and module mocks.
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const path = require('node:path');

const sample = '<article><p class="quote">Birds &amp; trees</p></article>';
const selector = 'article > p.quote';
const expected = 'Birds & trees';
if (process.argv.includes('--e2e')) {
  const fromE2E = createRequire(path.resolve(__dirname, '../e2e/package.json'));
  const $ = fromE2E('cheerio').load(sample);
  assert.equal($(selector).text(), expected);
  assert.equal($('p').parent().is('article'), true);
} else {
  const {parseDocument, DomUtils} = require('htmlparser2');
  const {selectOne} = require('css-select');
  const node = selectOne(selector, parseDocument(sample));
  assert.ok(node);
  assert.equal(DomUtils.textContent(node), expected);
  assert.match(DomUtils.getOuterHTML(node), /Birds &amp; trees/);
  const {optimize} = require('svgo');
  const svg =
    '<svg><style>.dot{fill:red}</style><circle class="dot" r="2"/></svg>';
  assert.match(optimize(svg).data, /<circle[^>]*fill(?:="red"|:red)/);
}
