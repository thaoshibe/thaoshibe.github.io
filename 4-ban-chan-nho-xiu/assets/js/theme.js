(function () {
  'use strict';

  var modes = ['midday', 'night'];
  var config = {
    midday: { theme: 'light', sky: 'day', label: '☀ Day' },
    night: { theme: 'dark', sky: 'night', label: '☾ Night' }
  };
  var storageKey = 'four-little-paws-theme';
  var languages = [{ value: 'en', label: 'English' }, { value: 'vi', label: 'Tiếng Việt' }];
  var languageKey = 'four-little-paws-language';
  var controlLabels = {
    en: { theme: 'Theme', midday: '☀ Day', night: '☾ Night', language: '🌐 Language' },
    vi: { theme: 'Giao diện', midday: '☀ Ngày', night: '☾ Đêm', language: '🌐 Ngôn ngữ' }
  };

  function applyMode(mode) {
    var setting = config[mode] || config.midday;
    document.documentElement.dataset.theme = setting.theme;
    document.documentElement.dataset.sky = setting.sky;
    document.documentElement.dataset.mode = mode;
  }

  var savedMode;
  try { savedMode = localStorage.getItem(storageKey); } catch (error) { savedMode = null; }
  var preferredMode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'midday';
  applyMode(modes.indexOf(savedMode) > -1 ? savedMode : preferredMode);

  // The site shows one language at a time (Vietnamese by default); pages read
  // html[data-lang] and listen for "sitelanguagechange" to re-render their text.
  var savedLanguage;
  try { savedLanguage = localStorage.getItem(languageKey); } catch (error) { savedLanguage = null; }
  document.documentElement.dataset.lang = savedLanguage === 'en' ? 'en' : 'vi';
  document.documentElement.lang = document.documentElement.dataset.lang;

  // Mắm (left) and Bơ (right): background-removed cutouts on the hills at the page edges.
  // Shared by the landing page (all pets) and posts that list "pets" in posts.json.
  var pets = {
    mam: {
      side: 'left',
      name: 'Mắm',
      lifeVi: '2021 - nay',
      lifeEn: '2021 - present',
      label: 'sinh 16/04/21, về nhà ở Việt Nam 20/07/21',
      dates: ['🐈🎂 16/04/21', '🏠🇻🇳 20/07/21'],
      arrow: 'M10 4C14 20 26 30 44 36M44 36l-9 2M44 36l-4-8',
      img: './assets/img/mam-cutout.webp', w: 402, h: 600, alt: 'Mắm, bé mèo / Mắm the cat'
    },
    bo: {
      side: 'right',
      name: 'Bơ',
      lifeVi: '2021–2026',
      lifeEn: '2021–2026',
      label: 'không rõ ngày sinh, về nhà ở Việt Nam 05/06/21, lên cầu vồng 24/05/26',
      dates: ['🐕🎂 ?', '🏡🇻🇳 05/06/21', '🌈 24/05/26'],
      arrow: 'M50 4C46 20 34 30 16 36M16 36l9 2M16 36l4-8',
      img: './assets/img/bo-cutout.webp', w: 436, h: 600, alt: 'Bơ, chú Shiba / Bơ the Shiba'
    }
  };

  function fillPetIntros(aside, keys) {
    aside.innerHTML = keys.filter(function (key) { return pets[key]; }).map(function (key) {
      var pet = pets[key];
      return '<figure class="pet-intro pet-' + pet.side + ' pet-' + key + '">' +
        '<figcaption class="pet-note"><span class="pet-name">' + pet.name + '</span>' +
        '<span class="pet-dates"><span class="pet-lang" lang="vi">' + pet.lifeVi + '</span>' +
        '<span class="pet-lang" lang="en">' + pet.lifeEn + '</span></span>' +
        '<span class="pet-dates" aria-label="' + pet.label + '">' +
        pet.dates.map(function (date) { return '<span>' + date + '</span>'; }).join('') + '</span>' +
        '<svg viewBox="0 0 60 42" aria-hidden="true"><path d="' + pet.arrow + '"/></svg></figcaption>' +
        '<img src="' + pet.img + '" alt="' + pet.alt + '" width="' + pet.w + '" height="' + pet.h + '" /></figure>';
    }).join('');
  }

  // Adds the cutouts for the given pets (e.g. ['mam', 'bo']) to the page.
  window.showPetIntros = function (keys) {
    if (!keys || !keys.length || document.querySelector('.pet-intros')) return;
    var aside = document.createElement('aside');
    aside.className = 'pet-intros';
    aside.setAttribute('aria-label', 'Bơ và Mắm / Meet Bơ and Mắm');
    fillPetIntros(aside, keys);
    // first in <body> so, at the same z-index, the page content paints over the cutouts
    document.body.insertBefore(aside, document.body.firstChild);
  };

  document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.pet-intros[data-pets]'), function (aside) {
      fillPetIntros(aside, aside.getAttribute('data-pets').split(/\s+/));
    });
  });

  document.addEventListener('DOMContentLoaded', function () {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle) return;

    var controls = document.createElement('div');
    controls.className = 'site-controls';
    var group = document.createElement('div');
    group.className = 'theme-switch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Theme');

    var label = document.createElement('span');
    label.className = 'theme-switch-label';
    label.textContent = 'Theme:';
    group.appendChild(label);

    var buttons = modes.map(function (mode, index) {
      if (index) group.appendChild(document.createTextNode(', '));
      var button = document.createElement('button');
      button.type = 'button';
      button.dataset.themeValue = mode;
      button.textContent = config[mode].label;
      button.addEventListener('click', function () {
        applyMode(mode);
        try { localStorage.setItem(storageKey, mode); } catch (error) { /* Theme still works. */ }
        update();
      });
      group.appendChild(button);
      return button;
    });

    var languageGroup = document.createElement('span');
    languageGroup.className = 'language-switch';
    languageGroup.setAttribute('role', 'group');
    languageGroup.setAttribute('aria-label', 'Language');
    var languageLabel = document.createElement('span');
    languageLabel.className = 'theme-switch-label';
    languageLabel.textContent = '🌐 Language:';
    languageGroup.appendChild(languageLabel);

    var languageButtons = languages.map(function (language, index) {
      if (index) languageGroup.appendChild(document.createTextNode(', '));
      var button = document.createElement('button');
      button.type = 'button';
      button.dataset.languageValue = language.value;
      button.textContent = language.label;
      button.addEventListener('click', function () {
        if (document.documentElement.dataset.lang === language.value) return;
        document.documentElement.dataset.lang = language.value;
        document.documentElement.lang = language.value;
        try { localStorage.setItem(languageKey, language.value); } catch (error) { /* Language still works. */ }
        update();
        document.dispatchEvent(new CustomEvent('sitelanguagechange', { detail: language.value }));
      });
      languageGroup.appendChild(button);
      return button;
    });
    controls.appendChild(group);
    controls.appendChild(languageGroup);

    function update() {
      var current = document.documentElement.dataset.mode;
      var currentLanguage = document.documentElement.dataset.lang;
      var copy = controlLabels[currentLanguage] || controlLabels.vi;
      label.textContent = copy.theme + ':';
      group.setAttribute('aria-label', copy.theme);
      languageLabel.textContent = copy.language + ':';
      languageGroup.setAttribute('aria-label', copy.language);
      buttons.forEach(function (button) {
        button.textContent = copy[button.dataset.themeValue];
        button.setAttribute('aria-pressed', button.dataset.themeValue === current ? 'true' : 'false');
      });
      languageButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', button.dataset.languageValue === currentLanguage ? 'true' : 'false');
      });
    }

    toggle.replaceWith(controls);
    update();
  });
}());
