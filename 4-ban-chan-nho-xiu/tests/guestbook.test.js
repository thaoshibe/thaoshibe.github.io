'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/guestbook.js'), 'utf8');

async function settle() {
  for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve));
}

async function load(notes = [], fail = false, options = {}) {
  const canvases = [], revoked = [], posts = [];
  let elapsed = 0;
  let completePing;
  function element(tag) {
    const node = {
      children: [], events: {}, value: '', validity: '', style: {}, dataset: {}, scrollHeight: 44,
      hidden: true, required: true,
      submissions: 0,
      requestSubmit() { this.submissions++; },
      focus() { this.focused = true; },
      click() {},
      remove() { this.removed = true; },
      addEventListener(name, callback) { this.events[name] = callback; },
      setCustomValidity(message) { this.validity = message; },
      reportValidity() { this.reported = true; },
      setAttribute(name, value) { this[name] = value; },
      replaceChildren() { this.children = []; },
      appendChild(child) { this.children.push(child); }
    };
    if (tag === 'canvas') {
      node.getContext = () => ({ fillRect() {}, drawImage() {} });
      node.toDataURL = () => 'data:image/jpeg;base64,/9j/AQL/2Q==';
      canvases.push(node);
    }
    return node;
  }
  const form = element(), input = element(), wall = element(), events = {};
  const attach = element(), files = element(), preview = element(), status = element();
  const privacy = element(), send = element();
  privacy.hidden = false;
  form.querySelector = () => send;
  if (options.backend) form.dataset.scriptUrl = 'https://script.google.com/macros/s/test-deployment/exec';
  const window = { addEventListener() {} };
  class TestURL extends URL {
    static createObjectURL() { return 'blob:local-test'; }
    static revokeObjectURL(url) { revoked.push(url); }
  }
  class TestImage {
    set src(value) {
      this.naturalWidth = 3200;
      this.naturalHeight = 2000;
      queueMicrotask(() => this.onload());
    }
  }
  const document = {
    documentElement: { dataset: { lang: 'vi' } },
    head: {
      appendChild(script) {
        const url = new URL(script.src);
        const isPing = url.searchParams.get('guestbook') === 'ping';
        const response = isPing
          ? options.ping || { ok: true, service: 'pet-guestbook', version: 1 }
          : options.receipt ? options.receipt(posts.at(-1)) : { ok: true, id: posts.at(-1).id, imageCount: posts.at(-1).attachments.length };
        const complete = () => window[url.searchParams.get('callback')](response);
        if (isPing && options.deferPing) completePing = complete;
        else setImmediate(complete);
      }
    },
    getElementById: id => ({
      'guestbook-form': form, 'guestbook-message': input, 'guestbook-notes': wall,
      'guestbook-attach': attach, 'guestbook-files': files, 'guestbook-attachments': preview,
      'guestbook-status': status, 'guestbook-privacy': privacy
    })[id],
    createElement: element,
    addEventListener(name, callback) { events[name] = callback; }
  };
  vm.runInNewContext(source, {
    document, window, URL: TestURL, Image: TestImage,
    crypto: require('node:crypto').webcrypto, AbortController,
    Date: class extends Date { static now() { return Date.now() + elapsed; } },
    setTimeout(callback, delay) {
      if (delay === 1500) return setTimeout(() => { elapsed += 50000; callback(); }, 0);
      return setTimeout(callback, delay);
    },
    clearTimeout,
    fetch: async (url, init) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(init.body));
        return { type: 'opaque', ok: false };
      }
      return { ok: !fail, json: async () => ({ notes }) };
    }
  });
  await settle();
  return { document, form, input, wall, events, attach, files, preview, status, privacy, posts, canvases, revoked, completePing };
}

test('only manually published notes appear, as plain text with preserved line breaks', async () => {
  const text = '<img src=x onerror=alert(1)>\nHello, Bơ!';
  const { wall } = await load([{ text }, { text: '' }, null, { text: 42 }]);
  assert.equal(wall.hidden, false);
  assert.equal(wall.children.length, 1);
  const textNotes = wall.children[0].children[0];
  assert.equal(textNotes.children.length, 2);
  assert.equal(textNotes.children[0].children[0].textContent, text);
  assert.equal(textNotes.children[0].children[0].innerHTML, undefined);
});

test('text-only notes share a column with the localized invitation without duplicating on language changes', async () => {
  const { wall, document, events } = await load([{ text: 'An approved note' }, { text: 'Another note' }]);
  assert.equal(wall.children.length, 1);
  const textNotes = wall.children[0].children[0];
  assert.equal(textNotes.children.length, 3);
  const invitation = textNotes.children[2];
  assert.match(invitation.className, /guestbook-prompt/);
  assert.equal(invitation.children.length, 1);
  assert.match(invitation.children[0].textContent, /Lời nhắn của bạn/);
  document.documentElement.dataset.lang = 'en';
  events.sitelanguagechange();
  assert.equal(wall.children.length, 1);
  assert.equal(wall.children[0].children[0].children.length, 3);
  assert.equal(wall.children[0].children[0].children[2].children[0].textContent, 'Your note could be here 💌');
});

test('approved notes render local photos without loading remote or unsafe image paths', async () => {
  const { wall } = await load([
    { text: 'With a photo', image: './guestbook/visitor-photo.jpg', imageAlt: 'Two dogs on a walk' },
    { text: 'Text only' },
    { text: 'Remote image', image: 'https://example.com/tracking.jpg' },
    { text: 'Outside the guestbook', image: './guestbook/../photo.jpg' },
    { text: 'Invalid source', image: 'javascript:alert(1)' }
  ]);
  const photo = wall.children[0].children[1];
  assert.equal(photo.src, './guestbook/visitor-photo.jpg');
  assert.equal(photo.alt, 'Two dogs on a walk');
  assert.equal(wall.children.length, 2);
  const textNotes = wall.children[1].children[0];
  assert.equal(textNotes.children.length, 5);
  for (const card of textNotes.children) assert.equal(card.children.length, 1);
});

test('an empty approved feed stays hidden; submission does not add unreviewed notes', async () => {
  const { form, input, wall } = await load();
  input.value = '  A private note  ';
  let blocked = false;
  form.events.submit({ preventDefault() { blocked = true; } });
  assert.equal(blocked, false);
  assert.equal(input.value, 'A private note');
  assert.equal(wall.hidden, true);
  assert.equal(wall.children.length, 0);
});

test('whitespace-only notes are blocked and validation updates with language changes', async () => {
  const { form, input, document, events } = await load();
  input.value = ' \n ';
  let blocked = false;
  form.events.submit({ preventDefault() { blocked = true; } });
  assert.equal(blocked, true);
  assert.match(input.validity, /Bạn viết/);
  input.events.input();
  assert.equal(input.validity, '');
  input.value = 'An unsent draft';
  document.documentElement.dataset.lang = 'en';
  events.sitelanguagechange();
  assert.match(input.placeholder, /What’s on your mind/);
  assert.equal(input.value, 'An unsent draft');
});

test('the native Google Form remains usable if the optional public-note feed fails', async () => {
  const { form, input, wall } = await load([], true);
  input.value = 'Hello!';
  let blocked = false;
  form.events.submit({ preventDefault() { blocked = true; } });
  assert.equal(blocked, false);
  assert.equal(wall.hidden, true);
});

test('the chat input grows and shrinks with its text', async () => {
  const { input } = await load();
  input.scrollHeight = 116;
  input.events.input();
  assert.equal(input.style.height, '116px');
  input.scrollHeight = 44;
  input.events.input();
  assert.equal(input.style.height, '44px');
});

test('Enter, Shift+Enter and IME confirmation preserve native editing without submitting', async () => {
  const { form, input } = await load();
  let prevented = 0;
  function press(options) {
    input.events.keydown?.({ key: 'Enter', preventDefault() { prevented++; }, ...options });
  }
  press({ shiftKey: true });
  press({ isComposing: true });
  press({ keyCode: 229 });
  press({});
  assert.equal(form.submissions, 0);
  assert.equal(prevented, 0);
});

test('uploads stay disabled and native Forms submission remains intact without a ready backend', async () => {
  const { attach, form, input } = await load([], false, { backend: true, ping: { ok: false } });
  assert.equal(attach.hidden, false);
  assert.equal(attach.disabled, true);
  assert.equal(input.required, true);
  input.value = 'Fallback message';
  let prevented = false;
  form.events.submit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
});

test('the paperclip is visible before readiness and enables only after confirmation', async () => {
  const app = await load([], false, { backend: true, deferPing: true });
  assert.equal(app.attach.hidden, false);
  assert.equal(app.attach.disabled, true);
  assert.equal(app.attach.title, 'Tối đa 3 ảnh');
  app.completePing();
  await settle();
  assert.equal(app.attach.hidden, false);
  assert.equal(app.attach.disabled, false);
  app.document.documentElement.dataset.lang = 'en';
  app.events.sitelanguagechange();
  assert.equal(app.attach.title, 'Up to 3 photos');
});

test('the private-submission hint stays visible with either backend', async () => {
  for (const options of [{}, { backend: true }, { backend: true, ping: { ok: false } }]) {
    const { privacy } = await load([], false, options);
    assert.equal(privacy.hidden, false);
  }
});

test('pasted photos get previews, are resized, and stay with the draft until a matching receipt confirms saving', async () => {
  let confirmed = false;
  const app = await load([], false, {
    backend: true,
    receipt: post => ({ ok: confirmed, id: post.id, imageCount: 1, error: 'save_failed' })
  });
  assert.equal(app.attach.hidden, false);
  app.input.value = 'Private caption';
  let prevented = false;
  app.input.events.paste({
    preventDefault() { prevented = true; },
    clipboardData: { items: [{ kind: 'file', getAsFile: () => ({ name: 'memory.png', type: 'image/png', size: 1024 }) }] }
  });
  await settle();
  assert.equal(prevented, true);
  assert.equal(app.preview.children.length, 1);
  assert.equal(app.canvases[0].width, 1600);
  assert.equal(app.canvases[0].height, 1000);
  assert.equal(app.revoked.length, 1);
  app.form.events.submit({ preventDefault() {} });
  await settle();
  assert.equal(app.input.value, 'Private caption');
  assert.equal(app.preview.children.length, 1);
  assert.match(app.status.textContent, /Chưa lưu/);
  confirmed = true;
  app.form.events.submit({ preventDefault() {} });
  await settle();
  assert.equal(app.posts.length, 2);
  assert.equal(app.posts[0].id, app.posts[1].id);
  assert.equal(app.posts[1].attachments[0].type, 'image/jpeg');
  assert.equal(app.posts[1].attachments[0].name, 'memory.jpg');
  assert.equal(app.input.value, '');
  assert.equal(app.preview.hidden, true);
  assert.match(app.status.textContent, /Đã gửi/);
  assert.equal(app.wall.children.length, 0);
});

test('selection caps photos at three, supports removing previews and accepts photo-only notes', async () => {
  const app = await load([], false, { backend: true });
  app.files.files = Array.from({ length: 4 }, (_, i) => ({ name: i + '.png', type: 'image/png', size: 100 }));
  app.files.events.change();
  await settle();
  assert.equal(app.preview.children.length, 3);
  assert.match(app.status.textContent, /tối đa 3/);
  app.preview.children[0].children[1].events.click();
  assert.equal(app.preview.children.length, 2);
  app.form.events.submit({ preventDefault() {} });
  await settle();
  assert.equal(app.posts[0].message, '');
  assert.equal(app.posts[0].attachments.length, 2);
  assert.match(app.status.textContent, /Đã gửi/);
});

test('pasting again while the first photo is preparing queues both photos', async () => {
  const app = await load([], false, { backend: true });
  for (const name of ['first.png', 'second.png']) {
    app.input.events.paste({
      preventDefault() {},
      clipboardData: { items: [{ kind: 'file', getAsFile: () => ({ name, type: 'image/png', size: 100 }) }] }
    });
  }
  await settle();
  assert.equal(app.preview.children.length, 2);
  app.form.events.submit({ preventDefault() {} });
  await settle();
  assert.deepEqual(app.posts[0].attachments.map(photo => photo.name), ['first.jpg', 'second.jpg']);
});

test('an opaque response without a receipt never clears the unsent draft or claims delivery', async () => {
  const app = await load([], false, { backend: true, receipt: post => ({ ok: null, id: post.id }) });
  app.input.value = 'Keep this if delivery cannot be confirmed';
  app.form.events.submit({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 20));
  await settle();
  assert.equal(app.input.value, 'Keep this if delivery cannot be confirmed');
  assert.match(app.status.textContent, /Chưa xác nhận/);
  assert.equal(app.input.readOnly, false);
  app.document.documentElement.dataset.lang = 'en';
  app.events.sitelanguagechange();
  assert.match(app.status.textContent, /could not be confirmed/);
});
