'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../assets/js/review-editor.js'), 'utf8');

test('review editing never requests private APIs on public, unrelated, or non-Vietnamese pages', () => {
  for (const [hostname, post, language] of [
    ['thaoshibe.github.io', 'review-lon-xon-ve-viec-nuoi-cho-meo', 'vi'],
    ['127.0.0.1', 'life-of-bo', 'vi'],
    ['localhost', 'review-lon-xon-ve-viec-nuoi-cho-meo', 'en']
  ]) {
    const context = {
      window: { location: { hostname, search: '?post=' + post } },
      document: { documentElement: { lang: language } },
      URLSearchParams,
      fetch() { assert.fail('No private request expected'); }
    };
    vm.runInNewContext(script, context);
    context.window.setupReviewArticleEditor({});
    context.window.setupReviewCardEditor({ getAttribute() { return './review-lon-xon-ve-viec-nuoi-cho-meo/products.json'; } }, {}, () => {});
  }
});
