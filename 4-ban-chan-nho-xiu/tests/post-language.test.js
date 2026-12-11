'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/post.js'), 'utf8');

async function loadPost(meta, query = '', missingFile = false, buckets = [], dataBuckets = [], files = {}) {
  const elements = {};
  function element() {
    return {
      hidden: true,
      children: [],
      childNodes: [],
      attributes: {},
      textContent: '',
      innerHTML: '',
      scrollIntoView() { this.scrolled = true; },
      addEventListener() {},
      appendChild(child) { this.children.push(child); },
      setAttribute(name, value) { this.attributes[name] = value; },
      querySelectorAll(selector) { return selector === '.bucket' ? buckets : selector === '.bucket[data-src]' ? dataBuckets : []; }
    };
  }
  const document = {
    documentElement: {},
    getElementById(id) { return elements[id] || (elements[id] = element()); },
    createElement: element,
    querySelectorAll() { return []; }
  };
  const requests = [];
  const url = new URL('https://example.test/post.html?post=story' + query);
  const location = { href: url.href, search: url.search, hash: url.hash };
  const events = {};
  vm.runInNewContext(script, {
    document,
    location,
    URL, URLSearchParams,
    window: { addEventListener(name, listener) { events[name] = listener; } },
    marked: { setOptions() {}, parse(text) { return text; } },
    fetch: async function (request) {
      const file = request.split('?')[0];
      requests.push(file);
      if (files[file]) return { ok: true, json: async () => files[file] };
      return file === './posts.json'
        ? { ok: true, json: async () => ({ site: { brand: 'Blog', author: 'Author' }, posts: [{ slug: 'story', ...meta }] }) }
        : { ok: !missingFile, text: async () => 'Loaded ' + file };
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  return { elements, document, requests, location, events };
}

test('existing Vietnamese posts retain their original file without language controls', async () => {
  const result = await loadPost({ title: 'Original' }, '&lang=en');
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.md']);
  assert.equal(result.document.documentElement.lang, 'vi');
  assert.equal(result.elements['post-languages'], undefined);
  assert.equal(result.elements['post-header'].hidden, false);
});

test('English translation loads its own file and metadata without language controls', async () => {
  const result = await loadPost({
    title: 'Original', dateLabel: 'Original date',
    translations: { en: { title: 'English title', dateLabel: 'English date' } }
  }, '&lang=en#old-heading');
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.en.md']);
  assert.equal(result.document.documentElement.lang, 'en');
  assert.equal(result.elements['post-title'].textContent, 'English title');
  assert.equal(result.elements['post-meta'].children[0].textContent, 'Author · English date');
  assert.equal(result.elements['post-back'].textContent, '← home · Blog');
  assert.equal(result.elements['post-languages'], undefined);
  const html = fs.readFileSync(path.join(__dirname, '../post.html'), 'utf8');
  assert.doesNotMatch(html, /post-languages/);
});

test('bilingual posts default to Vietnamese and inherit untranslated metadata', async () => {
  const result = await loadPost({ title: 'Original', translations: { en: {} } });
  assert.equal(result.requests[1], './posts/story.md');
  const english = await loadPost({ title: 'Original', translations: { en: {} } }, '&lang=en');
  assert.equal(english.elements['post-title'].textContent, 'Original');
});

test('invalid languages fall back without constructing arbitrary file paths', async () => {
  const result = await loadPost({ title: 'Original', translations: { en: {} } }, '&lang=../../other');
  assert.equal(result.requests[1], './posts/story.md');
  assert.equal(result.document.documentElement.lang, 'vi');
});

test('English-original posts support a Vietnamese translation', async () => {
  const meta = { title: 'English', language: 'en', translations: { vi: { title: 'Vietnamese' } } };
  const original = await loadPost(meta);
  assert.equal(original.requests[1], './posts/story.md');
  assert.equal(original.document.documentElement.lang, 'en');
  const translated = await loadPost(meta, '&lang=vi');
  assert.equal(translated.requests[1], './posts/story.vi.md');
  assert.equal(translated.elements['post-title'].textContent, 'Vietnamese');
});

test('missing configured translations show an error rather than mislabeled original content', async () => {
  const result = await loadPost({ title: 'Original', translations: { en: {} } }, '&lang=en', true);
  assert.match(result.elements['post-content'].innerHTML, /This story is not available yet/);
  assert.equal(result.elements['post-header'].hidden, true);
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.en.md']);
});

test('inline English URL scrolls to the existing section without language controls', async () => {
  const result = await loadPost({ title: 'Original', translations: { en: { anchor: 'english' } } }, '#english');
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.md']);
  assert.equal(result.elements['post-languages'], undefined);
  assert.equal(result.elements.english.scrolled, true);
});

test('bucket view buttons switch between the photo grid and the list', async () => {
  function button(view) {
    const attributes = { 'data-bucket-view': view };
    return {
      getAttribute(name) { return attributes[name]; },
      setAttribute(name, value) { attributes[name] = value; },
      addEventListener(name, listener) { this.click = listener; },
      attributes
    };
  }
  const buttons = [button('images'), button('list')];
  const bucket = {
    attributes: { 'data-view': 'images' },
    setAttribute(name, value) { this.attributes[name] = value; },
    querySelectorAll() { return buttons; }
  };
  await loadPost({ title: 'Bucket' }, '', false, [bucket]);
  buttons[1].click();
  assert.equal(bucket.attributes['data-view'], 'list');
  assert.equal(buttons[0].attributes['aria-pressed'], 'false');
  assert.equal(buttons[1].attributes['aria-pressed'], 'true');
  buttons[0].click();
  assert.equal(bucket.attributes['data-view'], 'images');
});

test('bucket items render from their JSON data file', async () => {
  const bucket = {
    attributes: { 'data-src': './story/bo_bucket.json' },
    innerHTML: '',
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const data = {
    folder: './story/',
    items: [
      { n: 1, done: true, text: 'Walk <in> the rain', date: '5/2024', photos: [{ src: '01.jpg', w: 3, h: 4, crop: '20% 50%' }] },
      { n: 2, done: false, text: 'Win', photos: [] }
    ]
  };
  await loadPost({ title: 'Bucket' }, '', false, [], [bucket], { './story/bo_bucket.json': data });
  await new Promise(resolve => setImmediate(resolve));
  const html = bucket.innerHTML;
  assert.match(html, /<img src="\.\/story\/01\.jpg" width="3" height="4" alt="Walk &lt;in&gt; the rain" style="object-position:20% 50%"/);
  assert.match(html, /<span class="polaroid-note">5\/2024<\/span>/);
  assert.match(html, /<div class="bucket-card is-todo"><div class="bucket-photo">/);
  assert.match(html, /<li value="1"><s>Walk &lt;in&gt; the rain<\/s><\/li><li value="2">Win<\/li>/);
  assert.equal(bucket.attributes['data-view'], 'images');
});

test('html-format posts load their .html body directly', async () => {
  const result = await loadPost({ title: 'Story', format: 'html' });
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.html']);
  assert.equal(result.elements['post-content'].innerHTML, 'Loaded ./posts/story.html');
});
