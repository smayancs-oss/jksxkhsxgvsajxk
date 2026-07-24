/**
 * Simple synchronous load/save helper used by payment.js.
 * payment.js must NOT be edited, so this adapter provides
 * the { load, save } API it expects.
 */
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('fs');
const path = require('path');

const DATA_DIR = path.join(process.cwd(), 'data');

function load(filename) {
  const fp = path.join(DATA_DIR, filename);
  if (!existsSync(fp)) return {};
  try {
    return JSON.parse(readFileSync(fp, 'utf-8'));
  } catch {
    return {};
  }
}

function save(filename, data) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(path.join(DATA_DIR, filename), JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { load, save };
