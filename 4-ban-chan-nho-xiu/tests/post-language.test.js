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
    requestAnimationFrame(callback) { callback(); },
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

test('mixed review displays all product photos together with highlighted inline ratings', async () => {
  const bucket = {
    attributes: { 'data-src': './review-lon-xon-ve-viec-nuoi-cho-meo/products.json', 'data-section': 'beds' },
    isConnected: false,
    addEventListener() {},
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const data = { folder: './review-lon-xon-ve-viec-nuoi-cho-meo/', items: [
    { n: 1, section: 'beds', done: true, textVi: 'Đệm của Bơ', date: 'Ngày ảnh', scribbleVi: '5/10', noteVi: 'Êm và ấm',
      photos: [{ src: 'one.webp', w: 100, h: 200, crop: '50% 50%' }, { src: 'two.webp', w: 200, h: 100 }] },
    { n: 2, section: 'toys', done: true, textVi: 'Không thuộc mục này', photos: [] }
  ] };
  await loadPost({ title: 'Review' }, '', false, [], [bucket], { './review-lon-xon-ve-viec-nuoi-cho-meo/products.json': data }, 'en');
  assert.match(bucket.innerHTML, /Đệm của Bơ/);
  assert.match(bucket.innerHTML, /class="review-entry"><div class="bucket-card"/);
  assert.doesNotMatch(bucket.innerHTML, /review-frame/);
  assert.doesNotMatch(bucket.innerHTML, /is-pile|pile-0/);
  assert.match(bucket.innerHTML, /one.webp/);
  assert.match(bucket.innerHTML, /two.webp/);
  assert.match(bucket.innerHTML, /object-position:50% 50%/);
  assert.match(bucket.innerHTML, /class="bucket-text">Đệm của Bơ<\/span>: <mark class="review-rating">5\/10<\/mark><\/div>/);
  assert.match(bucket.innerHTML, /<\/div><div class="review-side-note review-note-left"><p>Êm và ấm<\/p>/);
  assert.match(bucket.innerHTML, /class="review-date">Ngày ảnh/);
  assert.doesNotMatch(bucket.innerHTML, /data-bucket-view="list"/);
  assert.doesNotMatch(bucket.innerHTML, /Không thuộc mục này|<s>/);
});

test('review notes split across both sides at sentence boundaries without changing wording', async () => {
  const bucket = {
    attributes: { 'data-src': './review-lon-xon-ve-viec-nuoi-cho-meo/products.json', 'data-section': 'beds' },
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const photo = { src: 'bed.webp', w: 200, h: 200 };
  const note = 'Êm và ấm. Dễ giặt! Trừ 0.5 điểm.\nhttps://example.test/a';
  const data = { items: [
    { n: 1, section: 'beds', textVi: 'Compact', photos: [photo], noteVi: 'Short note' },
    { n: 2, section: 'beds', textVi: 'Many photos', photos: [photo, photo, photo] },
    { n: 3, section: 'beds', textVi: 'Long review', photos: [photo], noteVi: note }
  ] };
  await loadPost({ title: 'Review' }, '', false, [], [bucket], { './review-lon-xon-ve-viec-nuoi-cho-meo/products.json': data });
  assert.doesNotMatch(bucket.innerHTML, /review-wide|class="review-rating"/);
  assert.equal((bucket.innerHTML.match(/class="bucket-card"/g) || []).length, 3);
  assert.doesNotMatch(bucket.innerHTML, /is-pile/);
  assert.equal((bucket.innerHTML.match(/<img /g) || []).length, 5);
  assert.match(bucket.innerHTML, /class="review-side-note review-note-left"><p>Êm và ấm\.<\/p><p>Dễ giặt!<\/p><p>Trừ 0\.5 điểm\.<\/p>/);
  assert.match(bucket.innerHTML, /class="review-side-note review-note-right"><p><a href="https:\/\/example.test\/a"/);
  assert.match(bucket.innerHTML, /href="https:\/\/example.test\/a"/);
  assert.equal(data.items[2].noteVi, note);
});

test('review notes keep intentional line breaks together on the same side', async () => {
  const src = './review-lon-xon-ve-viec-nuoi-cho-meo/products.json';
  const bucket = {
    attributes: { 'data-src': src, 'data-section': 'beds' },
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const note = 'Ấm áp\ncó vành đệm\n\n10/10\nnhưng trừ 0.5 điểm vì khó giặt.\ndùng lâu bông không còn phồng như trước.';
  await loadPost({ title: 'Review' }, '', false, [], [bucket], {
    [src]: { items: [{ n: 1, section: 'beds', textVi: 'Đệm', noteVi: note, photos: [] }] }
  });
  assert.match(bucket.innerHTML, /review-note-left"><p>Ấm áp<br>có vành đệm<\/p>/);
  assert.match(bucket.innerHTML, /review-note-right"><p>10\/10<br>nhưng trừ 0\.5 điểm vì khó giặt\.<br>dùng lâu bông không còn phồng như trước\.<\/p>/);
});

test('only review toy photos reserve their full original proportions', async () => {
  const src = './review-lon-xon-ve-viec-nuoi-cho-meo/products.json';
  for (const section of ['beds', 'toys']) {
    const bucket = {
      attributes: { 'data-src': src, 'data-section': section },
      getAttribute(name) { return this.attributes[name]; },
      setAttribute(name, value) { this.attributes[name] = value; }
    };
    await loadPost({ title: 'Review' }, '', false, [], [bucket], {
      [src]: { items: [{ n: 1, section, textVi: section, photos: [{ src: 'photo.webp', w: 1200, h: 675 }] }] }
    });
    assert.match(bucket.innerHTML, /<img /);
    if (section === 'toys') assert.match(bucket.innerHTML, /aspect-ratio:auto 1200\/675/);
    else assert.doesNotMatch(bucket.innerHTML, /aspect-ratio:/);
  }
});

test('html-format posts load their .html body directly', async () => {
  const result = await loadPost({ title: 'Story', format: 'html' });
  assert.deepEqual(result.requests, ['./posts.json', './posts/story.html']);
  assert.equal(result.elements['post-content'].innerHTML, 'Loaded ./posts/story.html');
});

test('published farewell keeps the dated notes and their photos, not the medical record', () => {
  const body = fs.readFileSync(path.join(__dirname, '../posts/tam-biet-bo.html'), 'utf8');
  const [earlier, july] = body.split('<h2>Thứ Bảy, ngày 25 tháng 7 năm 2026</h2>');
  const [beforeJuly, afterSunday] = earlier.split('<h2>Thứ Hai, ngày 13 tháng 7 năm 2026</h2>');
  const [beforeJune24, june24] = beforeJuly.split('<h2>Thứ Tư, ngày 24 tháng 6 năm 2026</h2>');
  const [sunday, june6] = beforeJune24.split('<h2>Thứ Bảy, ngày 6 tháng 6 năm 2026</h2>');
  const [july13, july21] = afterSunday.split('<h2>Thứ Ba, ngày 21 tháng 7 năm 2026</h2>');
  assert.match(body, /^<h2>Chủ Nhật, ngày 24 tháng 5 năm 2026<\/h2>/);
  assert.equal((body.match(/<h2>/g) || []).length, 6);
  assert.equal((sunday.match(/<img /g) || []).length, 9);
  assert.match(sunday, /Ôm em bé Bơ!<\/p>/);
  const left = sunday.match(/class="story-sided-photos story-sided-left">([\s\S]*?)<\/div>/)[1];
  const right = sunday.match(/class="story-sided-photos story-sided-right">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual(Array.from(left.matchAll(/<img src="[^"]*image%20(\d+)\.png"/g), match => Number(match[1])), [2, 3, 4, 5, 6]);
  assert.deepEqual(Array.from(right.matchAll(/<img src="[^"]*image%20(\d+)\.png"/g), match => Number(match[1])), [7, 8, 9, 10]);
  assert.match(left, /<figcaption>5:35 sáng lúc chị ngủ dậy\.<\/figcaption>/);
  assert.match(right, /<figcaption>Bơ à, em đi khoảng lúc 9:45 nhé!<\/figcaption>/);
  assert.match(june24, /Một tháng sau khi Bơ ngừng lại ở thế giới này/);
  assert.match(june24, /href="https:\/\/www\.rosstaylor\.com\/thehardestday"/);
  assert.match(june6, /Today, in the middle of the conference, a big wave of grief hit chị Thảo 🥺/);
  assert.match(june6, /I will pick his ashes up\.\.\./);
  assert.match(june6, /Chị Thảo got this! We got this ✨"/);
  assert.match(june6, /<figure class="story-image-centered">[\s\S]*src="\.\/tam-biet-bo\/sunset-rainbow\.jpg"[\s\S]*<figcaption>06\/06\/2026 - sunset rainbow<\/figcaption>[\s\S]*<\/figure>/);
  assert.doesNotMatch(june24, /sunset-rainbow/);
  assert.ok(fs.existsSync(path.join(__dirname, '../tam-biet-bo/sunset-rainbow.jpg')));
  assert.doesNotMatch(july13, /Một tháng sau|rosstaylor/);
  assert.match(july13, /Gần hai tháng kể từ ngày cậu Bơ rời xa chị Thảo/);
  assert.match(july13, /giống như mất một đứa con\.<\/p>\s*$/);
  assert.match(july21, /Love and Time \/ The Island of Feelings/);
  assert.match(july21, /href="https:\/\/philipchircop\.wordpress\.com\/2022\/08\/24\/time-and-love\/"/);
  assert.match(july21, /<blockquote lang="vi">[\s\S]*Ngày xửa ngày xưa[\s\S]*Tình yêu quý giá như thế nào[\s\S]*href="https:\/\/ngoisao\.vnexpress\.net\/mot-phut-doc-chi-co-thoi-gian-moi-hieu-duoc-tinh-yeu-3905903\.html"[\s\S]*<\/blockquote>/);
  assert.doesNotMatch(july21, /Advertisement/);
  assert.match(july21, /Disenfranchised grief/);
  assert.match(july21, /Hnay, ngày 21 tháng 7<br>/);
  assert.match(july21, /Breathing, yet not living\./);
  assert.match(july21, /I love you 💛<\/p>\s*$/);
  assert.match(july, /12h trưa, trong cái nắng dịu/);
  assert.match(july, /<p>San Jose, 25 tháng 7 năm 2026<\/p>/);
  assert.match(july, /You taught me to live, Bơ\.<br>\nYou gave me the purpose\./);
  assert.match(july, /I love you\.<\/p>/);
  assert.equal((july.match(/<img /g) || []).length, 1);
  assert.match(july, /src="\.\/tam-biet-bo\/san-jose-2026-07-25\.png"/);
  assert.match(july, /<figure class="story-image-centered">/);
  assert.match(july, /<figcaption lang="en">I will defenelty try to work hard, live well, Bo\.<br>\nSo I can tell you more adventures I have made, more achievement I have conquer, when we finally meet again\.<\/figcaption>/);
  assert.ok(fs.existsSync(path.join(__dirname, '../tam-biet-bo/san-jose-2026-07-25.png')));
  assert.doesNotMatch(body, /class="record"|MedVet|ambrahealth|Giấy ra viện/);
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
