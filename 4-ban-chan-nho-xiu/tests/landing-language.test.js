'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/landing.js'), 'utf8');

async function loadLanding(posts, site = {}, lang) {
  const elements = {};
  vm.runInNewContext(script, {
    document: {
      documentElement: { dataset: lang ? { lang } : {} },
      getElementById(id) {
        return elements[id] || (elements[id] = { innerHTML: '', textContent: '', hidden: false });
      }
    },
    location: { href: 'http://127.0.0.1:8000/' },
    URL,
    console,
    fetch: async () => ({ ok: true, json: async () => ({ site, posts }) })
  });
  await new Promise(resolve => setImmediate(resolve));
  return elements;
}

const site = { brand: 'Tên', brandEn: 'Name', tagline: 'Chuyện', taglineEn: 'Stories' };

test('homepage shows only the chosen language, Vietnamese by default', async () => {
  const vi = await loadLanding([], site);
  assert.equal(vi.brand.textContent, 'Tên');
  assert.equal(vi.tagline.innerHTML, 'Chuyện');
  const en = await loadLanding([], site, 'en');
  assert.equal(en.brand.textContent, 'Name');
  assert.equal(en.tagline.innerHTML, 'Stories');
});

test('each card shows one title linking to the chosen language version', async () => {
  const post = {
    slug: 'story', status: 'live', title: 'Vietnamese title',
    translations: { en: { anchor: 'english', title: 'English title' } }
  };
  const vi = (await loadLanding([post])) ['post-list'].innerHTML;
  assert.match(vi, /class="card-link" href="\.\/post\.html\?post=story">Vietnamese title/);
  assert.doesNotMatch(vi, /English title/);
  assert.equal((vi.match(/<a /g) || []).length, 1);
  assert.match(vi, /^<div class="post-row">/);
  const en = (await loadLanding([post], {}, 'en'))['post-list'].innerHTML;
  assert.match(en, /href="http:\/\/127\.0\.0\.1:8000\/post\.html\?post=story#english">English title/);
  assert.doesNotMatch(en, /Vietnamese title/);
});

test('homepage-only English titles still open the original post', async () => {
  const html = (await loadLanding([{
    slug: 'story', status: 'live', title: 'Vietnamese', titleEn: 'English title'
  }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /lang="en"><a class="card-link" href="\.\/post\.html\?post=story">English title/);
  assert.doesNotMatch(html, /Vietnamese|lang=en/);
});

test('missing titles fall back to the other language', async () => {
  const html = (await loadLanding([{ slug: 'story', status: 'live', title: 'Vietnamese' }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /lang="vi"><a class="card-link" href="\.\/post\.html\?post=story">Vietnamese/);
});

test('unpublished stories stay non-clickable', async () => {
  const html = (await loadLanding([{
    slug: 'story', status: 'soon', title: 'Vietnamese',
    translations: { en: { title: 'English' } }
  }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /post-row soon/);
  assert.match(html, /coming soon/);
  assert.match(html, /English/);
  assert.doesNotMatch(html, /<a |Vietnamese|sắp viết/);
});

test('separate translations use language URLs and escape text', async () => {
  const html = (await loadLanding([{
    slug: 'story', status: 'live', title: '<Vietnamese>',
    translations: { en: { title: '<English>' } }
  }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /post=story&amp;lang=en/);
  assert.match(html, /&lt;English&gt;/);
  assert.doesNotMatch(html, /<English>/);
});

test('English-original posts link to their Vietnamese translation in Vietnamese', async () => {
  const post = {
    slug: 'story', status: 'live', language: 'en', title: 'English',
    translations: { vi: { title: 'Vietnamese' } }
  };
  assert.match((await loadLanding([post]))['post-list'].innerHTML, /post=story&amp;lang=vi">Vietnamese/);
  assert.match((await loadLanding([post], {}, 'en'))['post-list'].innerHTML, /href="\.\/post\.html\?post=story">English/);
});

test('top-row stories are ordered by date, oldest first, pinned drafts included', async () => {
  const result = await loadLanding([
    { slug: 'new', status: 'live', title: 'Newer story', date: '2026-05-24' },
    { slug: 'draft', status: 'soon', pinned: true, title: 'Pinned draft', date: '2024-01-01' },
    { slug: 'old', status: 'live', title: 'Older story', date: '2022-08-28' },
    { slug: 'later', status: 'soon', title: 'Later story' }
  ]);
  const html = result['post-list'].innerHTML;
  const deck = html.indexOf('soon-deck');
  assert.ok(html.indexOf('Older story') < html.indexOf('Pinned draft'));
  assert.ok(html.indexOf('Pinned draft') < html.indexOf('Newer story'));
  assert.ok(html.indexOf('Newer story') < deck);
  assert.ok(deck < html.indexOf('Later story'));
});

test('life-of-bo appears alongside the map as a localized special-page link', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../posts.json'), 'utf8'));
  for (const language of ['vi', 'en']) {
    const result = await loadLanding(manifest.posts, manifest.site, language);
    const html = result['post-list'].innerHTML;
    assert.match(html, /href="\.\/post\.html\?post=life-of-bo"/);
    assert.match(html, language === 'en' ? /1815 days of Bơ/ : /1815 ngày của Bơ/);
    assert.match(html, /href="\.\/post\.html\?post=dau-chan-cua-bo"/);
    const special = html.match(/<div class="special-line">([\s\S]*?)<\/div>/)[1];
    assert.match(special, language === 'vi' ? /^<p>Số đặc biệt:<\/p><ul>/ : /^<p>Special:<\/p><ul>/);
    assert.equal((special.match(/<li>/g) || []).length, 2);
  }
});
