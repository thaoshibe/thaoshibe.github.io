'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/theme.js'), 'utf8');

function loadControls(language) {
  function element() {
    return {
      children: [], dataset: {}, attributes: {}, listeners: {},
      appendChild(child) { this.children.push(child); },
      setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      replaceWith(group) { this.replacement = group; }
    };
  }
  const toggle = element();
  const root = element();
  const ready = [];
  vm.runInNewContext(script, {
    document: {
      documentElement: root,
      addEventListener(name, callback) { ready.push(callback); },
      querySelectorAll() { return []; },
      getElementById() { return toggle; },
      createElement: element,
      createTextNode(text) { return { textContent: text }; },
      dispatchEvent() {}
    },
    window: {},
    localStorage: {
      getItem(key) { return key === 'four-little-paws-language' ? language : null; },
      setItem() {}
    },
    CustomEvent: function () {}
  });
  ready.forEach(callback => callback());
  const controls = toggle.replacement;
  const group = controls.children.find(child => child.className === 'theme-switch');
  const languages = controls.children.find(child => child.className === 'language-switch');
  return {
    group, languages,
    themeLabel: group.children[0],
    languageLabel: languages.children.find(child => child.className === 'theme-switch-label'),
    day: group.children.find(child => child.dataset && child.dataset.themeValue === 'midday'),
    night: group.children.find(child => child.dataset && child.dataset.themeValue === 'night'),
    select(value) {
      languages.children.find(child => child.dataset && child.dataset.languageValue === value).listeners.click();
    }
  };
}

test('default Vietnamese localizes all shared control labels', () => {
  const controls = loadControls();
  assert.equal(controls.themeLabel.textContent, 'Giao diện:');
  assert.equal(controls.languageLabel.textContent, '🌐 Ngôn ngữ:');
  assert.equal(controls.day.textContent, '☀ Ngày');
  assert.equal(controls.night.textContent, '☾ Đêm');
  assert.equal(controls.group.attributes['aria-label'], 'Giao diện');
});

test('saved English and language changes keep visible and accessible labels in sync', () => {
  const controls = loadControls('en');
  for (const language of ['en', 'vi', 'en']) {
    controls.select(language);
    const english = language === 'en';
    assert.equal(controls.themeLabel.textContent, english ? 'Theme:' : 'Giao diện:');
    assert.equal(controls.languageLabel.textContent, english ? '🌐 Language:' : '🌐 Ngôn ngữ:');
    assert.equal(controls.day.textContent, english ? '☀ Day' : '☀ Ngày');
    assert.equal(controls.night.textContent, english ? '☾ Night' : '☾ Đêm');
    assert.equal(controls.languages.attributes['aria-label'], english ? '🌐 Language' : '🌐 Ngôn ngữ');
    controls.night.listeners.click();
    assert.equal(controls.night.textContent, english ? '☾ Night' : '☾ Đêm');
  }
});
