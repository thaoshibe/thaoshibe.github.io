'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/landing.js'), 'utf8');

async function loadLanding(posts, site = {}) {
  const elements = {};
  vm.runInNewContext(script, {
    document: {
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

test('homepage displays Vietnamese and English branding together', async () => {
  const result = await loadLanding([], {
    brand: 'Tên', brandEn: 'Name', tagline: 'Chuyện', taglineEn: 'Stories'
  });
  assert.match(result.brand.innerHTML, /Tên.*lang="en">Name/);
  assert.match(result.tagline.innerHTML, /Chuyện.*lang="en">Stories/);
});

test('the two title lines link directly to Vietnamese and inline English versions', async () => {
  const result = await loadLanding([{
    slug: 'story', status: 'live', title: 'Vietnamese title',
    translations: { en: { anchor: 'english', title: 'English title' } }
  }]);
  const html = result['post-list'].innerHTML;
  assert.match(html, /href="\.\/post\.html\?post=story">Vietnamese title/);
  assert.match(html, /href="http:\/\/127\.0\.0\.1:8000\/post\.html\?post=story#english">English title/);
  assert.match(html, /class="row-title row-title-en" lang="en"><span class="row-language-label" aria-hidden="true">↳ EN · <\/span>/);
  assert.equal((html.match(/<a /g) || []).length, 2);
  assert.doesNotMatch(html, /<nav |row-languages/);
  assert.ok(html.indexOf('Vietnamese title') < html.indexOf('English title'));
  assert.match(html, /^<div class="post-row">/);
});

test('homepage-only translated titles do not imply an English reading version', async () => {
  const result = await loadLanding([{
    slug: 'story', status: 'live', title: 'Vietnamese', titleEn: 'English title'
  }]);
  const html = result['post-list'].innerHTML;
  assert.match(html, /lang="en"><span[^>]*>↳ EN · <\/span>English title<\/div>/);
  assert.equal((html.match(/<a /g) || []).length, 1);
  assert.match(html, /href="\.\/post\.html\?post=story">Vietnamese/);
});

test('unpublished bilingual stories stay non-clickable', async () => {
  const result = await loadLanding([{
    slug: 'story', status: 'soon', title: 'Vietnamese',
    translations: { en: { title: 'English' } }
  }]);
  const html = result['post-list'].innerHTML;
  assert.match(html, /post-row soon/);
  assert.match(html, /Vietnamese/);
  assert.match(html, /English/);
  assert.doesNotMatch(html, /<a |<nav /);
});

test('separate translations use language URLs and escape bilingual text', async () => {
  const result = await loadLanding([{
    slug: 'story', status: 'live', title: '<Vietnamese>',
    translations: { en: { title: '<English>' } }
  }]);
  const html = result['post-list'].innerHTML;
  assert.match(html, /post=story&amp;lang=en/);
  assert.match(html, /&lt;Vietnamese&gt;/);
  assert.match(html, /&lt;English&gt;/);
  assert.doesNotMatch(html, /<English>|<Vietnamese>/);
});

test('English-original posts link each title to its corresponding language', async () => {
  const result = await loadLanding([{
    slug: 'story', status: 'live', language: 'en', title: 'English',
    translations: { vi: { title: 'Vietnamese' } }
  }]);
  const html = result['post-list'].innerHTML;
  assert.match(html, /post=story&amp;lang=vi">Vietnamese/);
  assert.match(html, /href="\.\/post\.html\?post=story">English/);
});
