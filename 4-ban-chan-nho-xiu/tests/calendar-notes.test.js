'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../assets/js/calendar-notes.js'), 'utf8');

test('the public calendar never requests the private notes API', () => {
  const context = {
    window: { location: { hostname: 'thaoshibe.github.io' } },
    fetch() { assert.fail('Public page must not contact a notes server'); }
  };
  vm.runInNewContext(script, context);
  context.window.setupLifeCalendarNotes({}, {}, 'vi');
});

test('localhost gracefully keeps the calendar read-only when the private server is unavailable', async () => {
  let requests = 0;
  const context = {
    window: { location: { hostname: '127.0.0.1' } },
    fetch(url) {
      assert.equal(url, '/api/notes');
      requests++;
      return Promise.resolve({ ok: false });
    }
  };
  vm.runInNewContext(script, context);
  context.window.setupLifeCalendarNotes({}, {}, 'vi');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 1);
});
