'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../guestbook/Code.gs'), 'utf8');
const id = '12345678-1234-1234-1234-123456789abc';
const jpeg = Buffer.from([255, 216, 255, 1, 2, 255, 217]).toString('base64');
const photo = { name: 'Bơ.jpg', type: 'image/jpeg', base64: jpeg };

function load() {
  const sheets = [], spreadsheets = [], folders = [], properties = {}, cache = new Map(), files = [];
  const state = {
    failFile: 0, failRow: false, failHeader: false, committedError: false,
    failReadAfterAppend: false, appended: false, locked: false, released: 0
  };
  function sheet(name, rows = []) {
    const result = { name, rows };
    sheets.push(result);
    return result;
  }
  function spreadsheet(appOwned = false) {
    const document = {
      id: 'spreadsheet-' + spreadsheets.length, tabs: [], public: false, appOwned,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      insertSheet(name) {
        const tab = sheet(name);
        this.tabs.push(tab);
        return tab;
      }
    };
    spreadsheets.push(document);
    return document;
  }
  const bound = spreadsheet();
  bound.insertSheet('Sheet1');
  function folder(name) {
    const result = {
      name, id: 'folder-' + folders.length, public: false, appOwned: true,
      mimeType: 'application/vnd.google-apps.folder',
      createFile(blob) {
        if (state.failFile && files.length + 1 === state.failFile) throw Error('Drive unavailable');
        const file = {
          id: 'file-' + files.length, blob, folder: this, public: false,
          trashed: false, mimeType: blob.type, appOwned: true
        };
        files.push(file);
        return file;
      }
    };
    folders.push(result);
    return result;
  }
  function authorized(id) {
    const file = [...spreadsheets, ...folders, ...files].find(file => file.id === id);
    if (!file?.appOwned) throw Error('Not accessible under drive.file');
    return file;
  }
  const context = {
    Sheets: {
      Spreadsheets: {
        create(body) {
          const document = spreadsheet(true);
          document.insertSheet(body.sheets[0].properties.title);
          return { spreadsheetId: document.id };
        },
        Values: {
          get(id, range) {
            assert.match(range, /!A1:F1$/);
            return { values: authorized(id).tabs[0].rows.slice(0, 1) };
          },
          update(body, id, range, options) {
            assert.equal(options.valueInputOption, 'RAW');
            assert.match(range, /!A1:F1$/);
            if (state.failHeader) throw Error('Header write failed');
            authorized(id).tabs[0].rows[0] = Array.from(body.values[0]);
          },
          batchGet(id, options) {
            if (state.failReadAfterAppend && state.appended) throw Error('Reads unavailable');
            assert.match(options.ranges[0], /!B2:B$/);
            assert.match(options.ranges[1], /!D2:D$/);
            const rows = authorized(id).tabs[0].rows.slice(1);
            return { valueRanges: [
              { values: rows.map(row => [row[1]]) }, { values: rows.map(row => [row[3]]) }
            ] };
          },
          append(body, id, range, options) {
            assert.equal(options.valueInputOption, 'RAW');
            assert.equal(options.insertDataOption, 'INSERT_ROWS');
            if (state.failRow) throw Error('Sheet unavailable');
            authorized(id).tabs[0].rows.push(Array.from(body.values[0]));
            state.appended = true;
            if (state.committedError) throw Error('RPC response lost');
          }
        }
      }
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties[key] || null,
      setProperty(key, value) { properties[key] = value; }
    }) },
    CacheService: { getScriptCache: () => ({
      get: key => cache.get(key) || null,
      put(key, value) { cache.set(key, value); }
    }) },
    LockService: { getScriptLock: () => ({
      waitLock() {},
      tryLock: () => !state.locked,
      releaseLock() { state.released++; }
    }) },
    Drive: {
      Files: {
        create(body, blob) {
          if (body.mimeType === 'application/vnd.google-apps.folder') return folder(body.name);
          return authorized(body.parents[0]).createFile(blob);
        },
        get: authorized,
        update(body, id) { Object.assign(authorized(id), body); }
      },
      Permissions: {
        list(id) { return { permissions: [{ type: authorized(id).public ? 'anyone' : 'user' }] }; }
      }
    },
    Utilities: {
      base64Decode: value => Array.from(Buffer.from(value, 'base64')),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
      formatDate: () => '20260101_120000'
    },
    ContentService: {
      MimeType: { JSON: 'json', JAVASCRIPT: 'javascript' },
      createTextOutput: content => ({ content, setMimeType(type) { this.type = type; return this; } })
    },
    Logger: { log() {} }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  const post = payload => JSON.parse(context.doPost({ postData: { contents: JSON.stringify(payload) } }).content);
  const get = parameters => JSON.parse(context.doGet({ parameter: parameters }).content);
  return { context, post, get, sheets, spreadsheets, folders, files, properties, cache, state };
}

test('only app-created storage is used; private notes are confirmed and deduplicated after cache loss', () => {
  const app = load();
  app.context.setupGuestbook();
  app.context.setupGuestbook();
  const payload = { kind: 'pet_guestbook', id, message: '=HYPERLINK("bad")', attachments: [photo] };
  assert.deepEqual(app.post(payload), { ok: true, id, imageCount: 1 });
  assert.deepEqual(app.get({ guestbook: 'receipt', id }), { ok: true, id, imageCount: 1 });
  app.cache.clear();
  assert.deepEqual(app.post(payload), { ok: true, id, imageCount: 1 });
  const rows = app.sheets.find(s => s.name === 'pet_guestbook').rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[1][2], '=HYPERLINK("bad")');
  assert.equal(rows[1][5], 'pending');
  assert.equal(app.spreadsheets[0].tabs.length, 1);
  assert.equal(app.spreadsheets.length, 2);
  assert.equal(app.spreadsheets[1].public, false);
  assert.equal(app.sheets[0].rows.length, 0);
  assert.equal(app.folders.length, 1);
  assert.equal(app.files.length, 1);
  assert.equal(app.files[0].public, false);
  assert.equal(app.files[0].folder.public, false);
  assert.match(rows[1][4], /Bơ\.jpg → https:\/\/drive.google.com/);
  const publicReply = app.context.doGet({ parameter: {
    guestbook: 'receipt', id, callback: 'guestbook_' + id.replace(/-/g, '')
  } });
  assert.equal(publicReply.type, 'javascript');
  assert.doesNotMatch(publicReply.content, /drive.google|HYPERLINK|Bơ|pending/);
});

test('invalid images and messages are rejected before creating files or rows', () => {
  for (const change of [
    { message: ' \n ', attachments: [] },
    { message: 'x'.repeat(10001) },
    { attachments: [photo, photo, photo, photo] },
    { attachments: [{ ...photo, type: 'image/svg+xml' }] },
    { attachments: [{ ...photo, base64: Buffer.from('<html>not an image</html>').toString('base64') }] },
    { attachments: [{ ...photo, base64: 'a'.repeat(1400000) }] }
  ]) {
    const app = load();
    app.context.setupGuestbook();
    const result = app.post({ kind: 'pet_guestbook', id, message: 'Hello', attachments: [photo], ...change });
    assert.equal(result.ok, false);
    assert.equal(app.files.length, 0);
    assert.equal(app.sheets[1].rows.length, 1);
  }
});

test('photo-only notes work; partial upload and Sheet failures keep no orphaned photos', () => {
  for (const failure of ['failFile', 'failRow']) {
    const app = load();
    app.context.setupGuestbook();
    app.state[failure] = failure === 'failFile' ? 2 : true;
    const payload = { kind: 'pet_guestbook', id, message: '', attachments: [photo, photo] };
    assert.equal(app.post(payload).ok, false);
    assert.ok(app.files.every(file => file.trashed));
    assert.equal(app.sheets[1].rows.length, 1);
    app.state[failure] = false;
    assert.deepEqual(app.post(payload), { ok: true, id, imageCount: 2 });
    assert.equal(app.sheets[1].rows.length, 2);
  }
});

test('a committed Sheet write survives a lost RPC response without deleting its images', () => {
  const app = load();
  app.context.setupGuestbook();
  app.state.committedError = true;
  assert.deepEqual(app.post({ kind: 'pet_guestbook', id, message: 'Hello', attachments: [photo] }), { ok: true, id, imageCount: 1 });
  assert.equal(app.files[0].trashed, false);
  assert.equal(app.sheets[1].rows.length, 2);
});

test('blog-only daily limits allow retries of an already saved note', () => {
  const app = load();
  app.context.setupGuestbook();
  const payload = { kind: 'pet_guestbook', id, message: 'Hello', attachments: [] };
  assert.equal(app.post(payload).ok, true);
  app.properties.PET_GUESTBOOK_DAILY = JSON.stringify({ day: new Date().toISOString().slice(0, 10), count: 100 });
  assert.equal(app.post(payload).ok, true);
  assert.equal(app.post({ ...payload, id: id.replace('12345678-', 'abcdef12-') }).error, 'daily_limit');
});

test('camroll-style payloads cannot write to this independent guestbook or create public uploads', () => {
  const app = load();
  app.context.setupGuestbook();
  const result = app.post({
    kind: 'question_collection', question: 'Legacy question', q_text: 'Hello camroll',
    session_id: 'old-session', q_attachments_data: [{ ...photo, original_name: 'original.png' }]
  });
  assert.equal(result.ok, false);
  assert.equal(app.files.length, 0);
  assert.equal(app.sheets[1].rows.length, 1);
  assert.equal(JSON.parse(app.context.doGet().content).service, 'pet-guestbook');
});

test('setup leaves existing Sheets untouched and resumes partial initialization without duplicate storage', () => {
  const app = load();
  app.sheets[0].rows.push(['Existing data']);
  app.state.failHeader = true;
  assert.throws(() => app.context.setupGuestbook(), /Header write failed/);
  app.state.failHeader = false;
  app.context.setupGuestbook();
  assert.equal(app.sheets[0].name, 'Sheet1');
  assert.deepEqual(app.sheets[0].rows, [['Existing data']]);
  assert.equal(app.folders.length, 1);
  assert.equal(app.spreadsheets.length, 2);
  assert.equal(app.sheets[1].rows.length, 1);
});

test('missing file-scoped access fails without creating replacement storage or touching other files', () => {
  const app = load();
  app.context.setupGuestbook();
  const storage = JSON.parse(app.properties.PET_GUESTBOOK_FILE_STORAGE);
  storage.spreadsheetId = app.spreadsheets[0].id;
  app.properties.PET_GUESTBOOK_FILE_STORAGE = JSON.stringify(storage);
  assert.throws(() => app.context.setupGuestbook(), /Not accessible under drive.file/);
  assert.equal(app.spreadsheets.length, 2);
  assert.equal(app.folders.length, 1);
  assert.equal(app.files.length, 0);
});

test('a Sheet or photo folder made public cannot receive new private submissions', () => {
  for (const type of ['sheet', 'folder']) {
    const app = load();
    app.context.setupGuestbook();
    (type === 'sheet' ? app.spreadsheets[1] : app.folders[0]).public = true;
    const result = app.post({ kind: 'pet_guestbook', id, message: 'Keep this private', attachments: [photo] });
    assert.equal(result.error, 'storage_not_private');
    assert.equal(app.files.length, 0);
    assert.equal(app.sheets[1].rows.length, 1);
  }
});

test('an uncertain committed write retains its photos until a later retry can confirm the saved row', () => {
  const app = load();
  app.context.setupGuestbook();
  app.state.committedError = true;
  app.state.failReadAfterAppend = true;
  const payload = { kind: 'pet_guestbook', id, message: 'Hello', attachments: [photo] };
  assert.equal(app.post(payload).ok, null);
  assert.equal(app.files[0].trashed, false);
  app.state.failReadAfterAppend = false;
  assert.equal(app.post(payload).ok, true);
  assert.equal(app.files.length, 1);
  assert.equal(app.sheets[1].rows.length, 2);
});

test('failed new submissions consume the daily Drive write budget', () => {
  const app = load();
  app.context.setupGuestbook();
  app.state.failRow = true;
  app.post({ kind: 'pet_guestbook', id, message: 'Hello', attachments: [photo] });
  assert.equal(JSON.parse(app.properties.PET_GUESTBOOK_DAILY).count, 1);
});

test('the deployment manifest enables both APIs with only the non-sensitive file scope', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../guestbook/appsscript.json'), 'utf8'));
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/drive.file']);
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices.map(service => [service.userSymbol, service.serviceId, service.version]), [
    ['Drive', 'drive', 'v3'], ['Sheets', 'sheets', 'v4']
  ]);
});
