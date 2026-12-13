'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/post.js'), 'utf8');

async function loadPost(meta, query = '', missingFile = false, buckets = [], dataBuckets = [], files = {}, siteLanguage, calendars = [], enableCalendarMap = false) {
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
      querySelectorAll(selector) { return selector === '.bucket' ? buckets : selector === '.bucket[data-src]' ? dataBuckets : selector === '.life-calendar[data-src]' ? calendars : []; }
    };
  }
  const document = {
    head: { appendChild(node) { node.onload(); } },
    documentElement: { dataset: siteLanguage ? { lang: siteLanguage } : {} },
    getElementById(id) { return elements[id] || (elements[id] = element()); },
    addEventListener(name, listener) { events[name] = listener; },
    createElement: element,
    createTextNode(text) { return { textContent: text }; },
    querySelectorAll() { return []; }
  };
  const requests = [];
  const url = new URL('https://example.test/post.html?post=story' + query);
  const location = {
    href: url.href, search: url.search, hash: url.hash,
    reload() { this.reloaded = true; },
    replace(href) { this.replaced = href; }
  };
  const events = {};
  vm.runInNewContext(script, {
    document,
    location,
    URL, URLSearchParams,
    window: {
      addEventListener(name, listener) { events[name] = listener; },
      renderLifeCalendar(host, data, language) { host.rendered = { data, language }; },
      setupLifeCalendarMap: enableCalendarMap ? function (host, photos, language, leaflet, boundaries, confirmedLocations, cityNames) {
        host.mapData = { photos, language, boundaries, confirmedLocations, cityNames };
      } : undefined
    },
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
  assert.equal(result.elements['post-subtitle'].hidden, true);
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

test('clearing Vietnamese item notes does not restore the English notes on reload', async () => {
  const bucket = {
    attributes: { 'data-src': './story/bo_bucket.json' },
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const data = { items: [{
    n: 1, done: true, text: 'English description', textVi: 'Nội dung',
    note: 'English note', noteVi: '', scribble: 'English scribble', scribbleVi: '', photos: []
  }] };
  await loadPost({ title: 'Bucket', layout: 'board' }, '', false, [], [bucket], { './story/bo_bucket.json': data }, 'vi');
  assert.match(bucket.innerHTML, /Nội dung/);
  assert.doesNotMatch(bucket.innerHTML, /English note|English scribble|class="bucket-scribble"|class="bucket-note"/);
});

test('html-format posts load their .html body directly', async () => {
  const result = await loadPost({ title: 'Story', format: 'html' });
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.html']);
  assert.equal(result.elements['post-content'].innerHTML, 'Loaded ./posts/story.html');
});

test('post headers use available title translations even when the body has no separate translation', async () => {
  const result = await loadPost({
    language: 'en', title: 'English title', titleVi: 'Tiêu đề tiếng Việt'
  }, '', false, [], [], {}, 'vi');
  assert.equal(result.elements['post-title'].textContent, 'Tiêu đề tiếng Việt');
  assert.match(result.document.title, /^Tiêu đề tiếng Việt ·/);
  assert.equal(result.requests[1], './posts/story.md');
  assert.equal(result.document.documentElement.lang, 'en');
});

test('photo calendar loads its shared data with the selected language', async () => {
  for (const language of ['vi', 'en']) {
    const host = { getAttribute() { return './life-of-bo/calendar.json'; } };
    const data = { start: '2021-06-05', end: '2026-05-24', photos: [] };
    const result = await loadPost({
      title: 'Cuộc sống của Bơ', titleEn: 'Life of Bơ', layout: 'calendar'
    }, '', false, [], [], { './life-of-bo/calendar.json': data }, language, [host]);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(result.elements['post-title'].textContent, language === 'en' ? 'Life of Bơ' : 'Cuộc sống của Bơ');
    assert.equal(host.rendered.language, language);
    assert.equal(result.document.documentElement.lang, language);
    assert.deepEqual(host.rendered.data, data);
    assert.equal(result.requests[1], './posts/story.md');
  }
});

test('calendar map uses the daily photos GPS rather than the old footprints subset', async () => {
  const host = { getAttribute() { return './life-of-bo/calendar.json'; } };
  const photos = [{ date: '2023-02-01', location: { lat: 43.07, lng: -89.38 } }];
  const boundaries = { type: 'FeatureCollection', features: [] };
  const confirmedLocations = { '2021-07': { lat: 20.99, lng: 105.94 } };
  const cityNames = { '43.07,-89.38': 'Madison' };
  const result = await loadPost({ title: 'Calendar', layout: 'calendar' }, '', false, [], [], {
    './life-of-bo/calendar.json': { start: '2023-02-01', end: '2023-02-28', photos, confirmedLocations, cityNames },
    './life-of-bo/boundaries.json': boundaries
  }, 'en', [host], true);
  assert.deepEqual(host.mapData, { photos, language: 'en', boundaries, confirmedLocations, cityNames });
  assert.ok(!result.requests.includes('./dau-chan-cua-bo/footprints.json'));
});

test('daily calendar replaces its date tagline with a localized linked AI credit', async () => {
  const posts = JSON.parse(fs.readFileSync(path.join(__dirname, '../posts.json'), 'utf8'));
  const { slug, ...meta } = posts.posts.find(post => post.slug === 'life-of-bo');
  for (const language of ['en', 'vi']) {
    const result = await loadPost(meta, '', false, [], [], {}, language);
    assert.equal(result.elements['post-title'].textContent, language === 'en'
      ? '1815 days of Bơ' : '1815 ngày của Bơ');
    assert.equal(result.elements['post-subtitle'].textContent, language === 'en'
      ? 'through my eyes' : 'trong mắt chị Thảo');
    assert.equal(result.elements['post-subtitle'].hidden, false);
    const children = result.elements['post-meta'].children;
    assert.equal(children[0].textContent, 'Author');
    const credit = children.find(child => child.className === 'post-credit');
    assert.equal(credit.children[0].textContent, language === 'en'
      ? '· Post written with help of ' : '· Bài viết được hoàn thành với sự hỗ trợ của ');
    assert.equal(credit.children[1].href, 'https://thaoshibe.github.io/multimodal-personal-agent/');
    assert.equal(credit.children[1].textContent, language === 'en'
      ? 'Multimodal Personal AI agent' : 'Multimodal Personal AI Agent');
  }
});

test('missing calendar data displays a localized error instead of an empty page', async () => {
  const host = { getAttribute() { return './missing-calendar.json'; } };
  await loadPost({ title: 'Calendar', layout: 'calendar' }, '', false, [], [], {}, 'vi', [host]);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(host.textContent, /Không tải được lịch ảnh của Bơ/);
});

test('switching languages reloads a selected calendar month instead of navigating to the same hash', async () => {
  const result = await loadPost({ title: 'Calendar', layout: 'calendar' }, '#month-2024-02');
  result.events.sitelanguagechange();
  assert.equal(result.location.reloaded, true);
  assert.equal(result.location.replaced, undefined);
  assert.equal(result.location.hash, '#month-2024-02');
  const explicit = await loadPost({ title: 'Calendar', layout: 'calendar' }, '&lang=en#month-2024-02');
  explicit.events.sitelanguagechange();
  assert.equal(explicit.location.replaced, 'https://example.test/post.html?post=story#month-2024-02');
});

for (const language of ['vi', 'en']) {
  test(`bucket post localizes its header, all 42 items, and side notes in ${language}`, async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../posts.json'), 'utf8'));
    const meta = manifest.posts.find(post => post.slug === '39-42-dieu-hai-chi-em-cung-lam');
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../39-42-dieu-hai-chi-em-cung-lam/bo_bucket.json'), 'utf8'));
    const bucket = {
      attributes: { 'data-src': './story/bo_bucket.json' },
      getAttribute(name) { return this.attributes[name]; },
      setAttribute(name, value) { this.attributes[name] = value; }
    };
    const result = await loadPost({ ...meta, slug: 'story' }, '', false, [], [bucket], {
      './story/bo_bucket.json': data
    }, language);
    await new Promise(resolve => setImmediate(resolve));
    const vietnamese = language === 'vi';
    const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    assert.equal(result.elements['post-header'].hidden, false);
    assert.equal(result.elements['post-title'].textContent, vietnamese ? meta.titleVi : meta.title);
    assert.equal(result.document.documentElement.lang, language);
    assert.equal(result.requests[1], vietnamese ? './posts/story.vi.md' : './posts/story.md');
    assert.ok(fs.existsSync(path.join(__dirname, '../posts/', meta.slug + (vietnamese ? '.vi' : '') + '.md')));
    assert.match(result.elements['post-meta'].children[0].textContent, vietnamese ? /Tháng 12, 2026/ : /Dec 2026/);
    const credit = result.elements['post-meta'].children[1];
    assert.equal(credit.children[0].textContent, '· ' + (vietnamese ? meta.credit.textVi : meta.credit.text) + ' ');
    assert.equal(data.items.length, 42);
    for (const item of data.items) {
      if (vietnamese) assert.ok(item.textVi, `Missing Vietnamese title for item ${item.n}`);
      const text = escape(vietnamese ? item.textVi : item.text);
      assert.ok(bucket.innerHTML.includes('<span class="bucket-text">' + text + '</span>'));
      assert.ok(bucket.innerHTML.includes('<li value="' + item.n + '">' + (item.done ? '<s>' + text + '</s>' : text) + '</li>'));
      if (item.scribble) {
        if (vietnamese) assert.ok(item.scribbleVi, `Missing Vietnamese side note for item ${item.n}`);
        const note = vietnamese ? item.scribbleVi : item.scribble;
        if (!note.includes('https://')) assert.ok(bucket.innerHTML.includes(escape(note)));
      }
    }
  });
}
