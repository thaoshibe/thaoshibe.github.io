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

test('unpublished stories form a localized, non-clickable draft list', async () => {
  const html = (await loadLanding([{
    slug: 'story', status: 'soon', title: 'Vietnamese',
    translations: { en: { title: 'English' } }
  }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /<strong>Drafts:<\/strong>/);
  assert.match(html, /<ul><li lang="en">English<\/li><\/ul>/);
  assert.doesNotMatch(html, /<a |class="stamp"|Vietnamese|sắp viết/);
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

test('the map and farewell are supplements while the photo calendar is a clickable draft', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../posts.json'), 'utf8'));
  for (const language of ['vi', 'en']) {
    const result = await loadLanding(manifest.posts, manifest.site, language);
    const html = result['post-list'].innerHTML;
    assert.match(html, /href="\.\/post\.html\?post=life-of-bo"/);
    assert.match(html, language === 'en' ? /1815 days of Bơ 📸/ : /1815 ngày của Bơ 📸/);
    assert.match(html, language === 'en' ? /Bơ&#39;s footprints map 🌍/ : /Bản đồ dấu chân của Bơ 🌍/);
    assert.doesNotMatch(html, /chị Thảo sẽ hoàn thành/);
    assert.match(html, /href="\.\/post\.html\?post=dau-chan-cua-bo"/);
    const special = html.match(/<div class="special-line">([\s\S]*?)<\/div>/)[1];
    assert.match(special, language === 'vi' ? /^<p><strong>Phụ san:<\/strong><\/p><ul>/ : /^<p><strong>Supplement:<\/strong><\/p><ul>/);
    assert.equal((special.match(/<li>/g) || []).length, 2);
    assert.match(special, language === 'en'
      ? /href="\.\/post\.html\?post=tam-biet-bo">Goodbye, Bơ 🧡<\/a>/
      : /href="\.\/post\.html\?post=tam-biet-bo">Tạm biệt Bơ \(Viết lại nỗi đau chia xa\) 🧡<\/a>/);
    assert.doesNotMatch(special, /1815/);
    const drafts = html.match(/<div class="soon-deck">([\s\S]*?)<\/div>/)[1];
    assert.match(drafts, language === 'en' ? /1815 days of Bơ 📸/ : /1815 ngày của Bơ 📸/);
    assert.match(drafts, /<a href="\.\/post\.html\?post=life-of-bo">/);
    assert.doesNotMatch(drafts, /tam-biet-bo/);
    assert.doesNotMatch(html, /cho-den-khi-minh-gap-lai|Cho đến khi mình gặp lại|Until we meet again/);
  }
});

test('clickable drafts escape titles and use the selected translation URL', async () => {
  const html = (await loadLanding([{
    slug: 'draft', status: 'soon', draftLink: true, title: '<Bản nháp>',
    translations: { en: { title: '<Draft>' } }
  }], {}, 'en'))['post-list'].innerHTML;
  assert.match(html, /<li lang="en"><a href="http:\/\/127\.0\.0\.1:8000\/post\.html\?post=draft&amp;lang=en">&lt;Draft&gt;<\/a><\/li>/);
  assert.doesNotMatch(html, /class="stamp"|<Draft>|Bản nháp/);
});

test('Bơ’s lessons no longer appear as an upcoming post card', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../posts.json'), 'utf8'));
  for (const language of ['vi', 'en']) {
    const result = await loadLanding(manifest.posts, manifest.site, language);
    assert.doesNotMatch(result['post-list'].innerHTML, /Bơ dạy chị Thảo|What my dog taught me|bo-day-chi-thao/);
    assert.match(result['post-list'].innerHTML, /class="soon-deck"/);
  }
});

test('draft lists follow the special links with matching heading markup', async () => {
  const html = (await loadLanding([
    { slug: 'map', status: 'live', special: { vi: 'Bản đồ', en: 'Map' } },
    { slug: 'draft', status: 'soon', title: '<Bản nháp>' }
  ]))['post-list'].innerHTML;
  assert.match(html, /<strong>Phụ san:<\/strong>/);
  assert.match(html, /<\/ul><\/div><div class="soon-deck"><p><strong>Bản thảo:<\/strong><\/p><ul>/);
  assert.match(html, /<li lang="vi">&lt;Bản nháp&gt;<\/li>/);
  assert.doesNotMatch(html, /<img |class="stamp"|post=draft/);
});
