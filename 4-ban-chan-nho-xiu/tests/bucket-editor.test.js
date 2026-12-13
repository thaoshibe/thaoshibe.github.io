'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../assets/js/bucket-editor.js'), 'utf8');

test('bucket editing is only available for the local Vietnamese bucket page', () => {
  for (const [hostname, language, src] of [
    ['thaoshibe.github.io', 'vi', './39-42-dieu-hai-chi-em-cung-lam/bo_bucket.json'],
    ['127.0.0.1', 'en', './39-42-dieu-hai-chi-em-cung-lam/bo_bucket.json'],
    ['127.0.0.1', 'vi', './other.json']
  ]) {
    const context = { window: { location: { hostname } }, fetch() { assert.fail('No private API request expected'); } };
    vm.runInNewContext(script, context);
    context.window.setupBucketEditor({ getAttribute() { return src; } }, {}, language, () => {});
  }
});
