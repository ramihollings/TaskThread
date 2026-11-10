#!/usr/bin/env node
/**
 * Curate Patterns — builds src/assets/patterns.json from the fabric
 * pattern library (danielmiessler/fabric, MIT).
 *
 * Usage:
 *   node scripts/curate-patterns/index.js
 *   FABRIC_PATTERNS_DIR=/path/to/patterns node scripts/curate-patterns/index.js
 *
 * Deterministic & idempotent: same input tree always produces byte-identical
 * output (dirs walked in sorted order, entries sorted by id, fixed formatting).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const {CATEGORIES, isExcluded, buildEntry, validateEntry} = require('./lib');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_PATTERNS_DIR = path.resolve(
  REPO_ROOT,
  '..',
  'fabric',
  'data',
  'patterns',
);
const PATTERNS_DIR = process.env.FABRIC_PATTERNS_DIR || DEFAULT_PATTERNS_DIR;
const OUTPUT_PATH = path.join(REPO_ROOT, 'src', 'assets', 'patterns.json');

function readFileOrEmpty(dir, filename) {
  try {
    return fs.readFileSync(path.join(dir, filename), 'utf-8');
  } catch {
    return '';
  }
}

function main() {
  if (!fs.existsSync(PATTERNS_DIR)) {
    console.error(`Patterns dir not found: ${PATTERNS_DIR}`);
    console.error(
      'Set FABRIC_PATTERNS_DIR to the fabric data/patterns directory.',
    );
    process.exit(1);
  }

  const dirNames = fs
    .readdirSync(PATTERNS_DIR, {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort();

  const entries = [];
  const excluded = [];
  const errors = [];

  for (const dirName of dirNames) {
    const dir = path.join(PATTERNS_DIR, dirName);
    const systemMd = readFileOrEmpty(dir, 'system.md');
    const userMd = readFileOrEmpty(dir, 'user.md');

    if (isExcluded(dirName, systemMd)) {
      excluded.push(dirName);
      continue;
    }

    const entry = buildEntry(dirName, systemMd, userMd);
    const entryErrors = validateEntry(entry);
    if (entryErrors.length > 0) {
      errors.push(`${dirName}: ${entryErrors.join('; ')}`);
      continue;
    }
    entries.push(entry);
  }

  if (errors.length > 0) {
    console.error('Validation failed for curated entries:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  // Deterministic order.
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const output = JSON.stringify(entries, null, 2) + '\n';
  fs.mkdirSync(path.dirname(OUTPUT_PATH), {recursive: true});
  const previous = fs.existsSync(OUTPUT_PATH)
    ? fs.readFileSync(OUTPUT_PATH, 'utf-8')
    : null;
  fs.writeFileSync(OUTPUT_PATH, output);

  const byCategory = {};
  for (const category of CATEGORIES) {
    byCategory[category] = 0;
  }
  for (const entry of entries) {
    byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
  }
  const freeCount = entries.filter(e => e.isFree).length;

  console.log(`Scanned:   ${dirNames.length} pattern dirs`);
  console.log(`Excluded:  ${excluded.length}`);
  console.log(`Curated:   ${entries.length} -> ${OUTPUT_PATH}`);
  console.log(`Free tier: ${freeCount}`);
  console.log('By category:');
  for (const category of CATEGORIES) {
    console.log(`  ${category}: ${byCategory[category]}`);
  }
  if (previous !== null) {
    console.log(
      previous === output
        ? 'Output unchanged (idempotent).'
        : 'Output updated.',
    );
  }
}

main();
