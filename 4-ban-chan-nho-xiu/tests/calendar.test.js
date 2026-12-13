'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../assets/js/calendar.js'), 'utf8');

function render(data, language = 'en') {
  const context = { window: {} };
  const host = { innerHTML: '', insertAdjacentHTML(position, html) { this.innerHTML = html + this.innerHTML; } };
  vm.runInNewContext(script, context);
  context.window.renderLifeCalendar(host, data, language);
  return host.innerHTML;
}

test('calendar aligns leap-day dates to the correct weekday without timezone shifts', () => {
  const html = render({ start: '2024-02-01', end: '2024-02-29', photos: [] });
  assert.match(html, /id="month-2024-02">02\/2024/);
  assert.equal((html.match(/class="calendar-padding"/g) || []).length, 6);
  assert.match(html, /(?:<div class="calendar-padding" aria-hidden="true"><\/div>){4}<div class="calendar-day is-empty" role="listitem" id="day-2024-02-01" data-date="2024-02-01"/);
  assert.match(html, /datetime="2024-02-29"/);
  assert.doesNotMatch(html, /2024-02-30/);
});

test('partial months preserve empty days but do not suggest photos before or after the date range', () => {
  const html = render({
    start: '2021-06-05', end: '2021-06-07',
    photos: [{ date: '2021-06-05', src: './photo.webp', w: 720, h: 480 }]
  });
  assert.equal((html.match(/class="calendar-day has-photo"/g) || []).length, 1);
  assert.equal((html.match(/class="calendar-day is-empty"/g) || []).length, 2);
  assert.equal((html.match(/class="calendar-day is-outside"/g) || []).length, 9);
  assert.match(html, /No photo of Bơ found for this day yet/);
  assert.match(html, /width="720" height="480" alt="Bơ — June 5, 2021" loading="lazy"/);
});

test('May 2026 ends with the week of May 24 and omits the final row containing May 31', () => {
  const html = render({ start: '2026-05-01', end: '2026-05-24', photos: [] });
  assert.match(html, /data-date="2026-05-24"/);
  assert.doesNotMatch(html, /2026-05-31/);
  assert.equal((html.match(/class="calendar-day (?:has-photo|is-empty)"/g) || []).length, 24);
  assert.match(html, /viewBox="0 0 700 500"/);
  assert.equal((html.match(/class="calendar-day|class="calendar-padding"/g) || []).length, 35);
});

test('month outlines omit out-of-month boxes while preserving weekday positions and photo-free dates', () => {
  const html = render({ start: '2021-07-01', end: '2021-07-31', photos: [] });
  assert.match(html, /(?:<div class="calendar-padding" aria-hidden="true"><\/div>){4}<div class="calendar-day is-empty" role="listitem" id="day-2021-07-01"/);
  assert.equal((html.match(/class="calendar-day is-empty"/g) || []).length, 31);
  assert.match(html, /<path d="M400 1 Q/);
  assert.match(html, /<path d="M1 100 Q/);
  assert.doesNotMatch(html, /<path d="M1 1 Q/);
  const august = render({ start: '2021-08-01', end: '2021-08-31', photos: [] });
  assert.match(august, /<path d="M1 499 Q[^"]+ T300 499"/);
  assert.match(august, /<path d="M400 1 Q[^"]+ T400 400"/);
  assert.match(august, /<path d="M300 1 Q[^"]+ T300 499"/);
  assert.equal((august.match(/class="calendar-day is-empty"/g) || []).length, 31);
});

test('calendar includes months across year boundaries and localizes all visible UI', () => {
  const html = render({ start: '2023-12-31', end: '2024-01-01', photos: [] }, 'vi');
  assert.match(html, /<h2 class="calendar-year" id="year-2023">2023<\/h2>/);
  assert.match(html, /<h2 class="calendar-year" id="year-2024">2024<\/h2>/);
  assert.match(html, /id="month-2023-12">12\/2023/);
  assert.match(html, /id="month-2024-01">01\/2024/);
  assert.match(html, /<span>CN<\/span><span>T2<\/span>/);
  assert.match(html, /Chưa có ảnh của Bơ cho ngày này/);
  assert.doesNotMatch(html, /No photo|Choose a year|days together|january|december/);
});

test('calendar keeps the date range without introductory text, counts, or usage hints', () => {
  for (const language of ['en', 'vi']) {
    const html = render({ start: '2024-01-01', end: '2024-01-02', photos: [] }, language);
    assert.match(html, /class="calendar-range"/);
    assert.doesNotMatch(html, /calendar-map-title|calendar-stats|calendar-hint|One little photo|Mỗi ngày bên Bơ|days together|ngày bên nhau|A little paw|Những ô có dấu chân/);
  }
});

test('all months have unique linkable headings and leap days without month-switch controls', () => {
  const html = render({ start: '2021-06-05', end: '2026-05-24', photos: [] });
  assert.equal((html.match(/class="calendar-month"/g) || []).length, 60);
  assert.equal((html.match(/class="calendar-year"/g) || []).length, 6);
  const months = [...html.matchAll(/<h3 class="calendar-current-month" id="month-([^"]+)">([^<]+)<\/h3>/g)];
  assert.equal(months[0][2], '06/2021');
  assert.equal(months.at(-1)[2], '05/2026');
  assert.deepEqual(months.map(match => match[1]), months.map(match => match[1]).sort());
  const years = [...html.matchAll(/<h2 class="calendar-year" id="year-(\d+)">/g)].map(match => match[1]);
  assert.deepEqual(years, ['2021', '2022', '2023', '2024', '2025', '2026']);
  assert.ok(html.indexOf('id="year-2025"') < html.indexOf('id="month-2025-01"'));
  assert.ok(html.indexOf('id="month-2024-12"') < html.indexOf('id="year-2025"'));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('month-2024-02'));
  assert.ok(ids.includes('day-2024-02-29'));
  assert.ok(!ids.includes('day-2026-02-29'));
  assert.doesNotMatch(html, /data-calendar-next|data-calendar-previous|<button/);
});

test('dated notes appear beside their month, link to their day, localize, and escape text', () => {
  const data = {
    start: '2023-12-01', end: '2024-01-31', photos: [],
    notes: [
      { date: '2024-01-02', text: 'Fallback note' },
      { date: '2023-12-25', textEn: 'First car trip! <3', textVi: 'Chuyến đi đầu tiên!' },
      { date: '2024-02-01', text: 'Outside' }
    ]
  };
  const html = render(data);
  assert.match(html, /aria-label="Notes — 12\/2023"><p class="calendar-note"><a href="#day-2023-12-25"/);
  assert.match(html, /First car trip! &lt;3/);
  assert.match(html, /aria-label="Notes — 01\/2024"><p class="calendar-note"><a href="#day-2024-01-02"/);
  assert.doesNotMatch(html, /Outside/);
  const vi = render(data, 'vi');
  assert.match(vi, /Ghi chú — 12\/2023/);
  assert.match(vi, /Chuyến đi đầu tiên!/);
  assert.doesNotMatch(vi, /First car trip/);
});

test('the welcome note belongs to June 2021, without milestones or duplicated fixed-sidebar notes', () => {
  const data = {
    start: '2021-06-05', end: '2021-06-30', photos: [],
    notes: [
      { date: '2021-06-05', textVi: 'chào Bơ!' },
      { date: '2021-06-23', textVi: 'ảnh đầu tiên' }
    ]
  };
  for (const language of ['vi', 'en']) {
    const html = render(data, language);
    assert.match(html, /class="calendar-notes" aria-label="[^"]+ — 06\/2021"><p class="calendar-note"><a href="#day-2021-06-05"/);
    assert.equal((html.match(/chào Bơ!/g) || []).length, 1);
    assert.equal((html.match(/class="calendar-note-arrow"/g) || []).length, data.notes.length);
    assert.match(html, /class="calendar-note-arrow" viewBox="0 0 60 42" aria-hidden="true"><path/);
    assert.match(html, /<time datetime="2021-06-05" hidden><\/time><span>chào Bơ!<\/span><\/a>/);
    assert.doesNotMatch(html, /calendar-milestones|calendar-active-notes/);
  }
});

test('handwritten notes choose clear positions instead of always using the right margin', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const bounds = rect(400, 300, 590, 420);
  const days = {
    '2021-06-05': rect(904, 330, 84, 84),
    '2021-06-23': rect(650, 582, 84, 84)
  };
  const notes = Object.keys(days).map((date, index) => {
    const path = { setAttribute(name, value) { this[name] = value; } };
    const arrow = { style: {}, setAttribute() {}, querySelector() { return path; } };
    return {
      style: {}, attributes: {}, arrow,
      setAttribute(name, value) { this.attributes[name] = value; },
      querySelector(selector) {
        if (selector === 'time') return { getAttribute() { return date; } };
        if (selector === 'span') return { note: this };
        return arrow;
      },
      getBoundingClientRect() { return rect(bounds.left + (parseFloat(this.style.left) || 0), bounds.top + (parseFloat(this.style.top) || 0), 170, index ? 44 : 28); }
    };
  });
  const side = {
    children: notes,
    querySelectorAll() { return notes; },
    querySelector() { return null; }
  };
  const layout = { style: {}, getBoundingClientRect() { return bounds; } };
  const photos = [rect(650, 480, 84, 84), rect(566, 582, 84, 84)].map(value => ({
    classList: { contains() { return true; } },
    getBoundingClientRect() { return value; }
  }));
  const month = {
    querySelector(selector) {
      if (selector === '.calendar-month-layout') return layout;
      if (selector === '.calendar-notes') return side;
      if (selector === '.calendar-current-month') return {};
      return { getBoundingClientRect() { return days[selector.match(/"([^"]+)"/)[1]]; }, querySelector() { return null; } };
    },
    querySelectorAll(selector) {
      if (selector.startsWith('.calendar-day.is-empty')) return [];
      return selector === '.calendar-photo' ? photos : photos.concat({
        classList: { contains() { return false; } },
        getBoundingClientRect() { return rect(850, 275, 150, 40); }
      });
    }
  };
  const host = {
    querySelectorAll(selector) { return selector === '.calendar-month' ? [month] : []; },
    querySelector() { return { getBoundingClientRect() { return rect(1230, 96, 170, 180); } }; }
  };
  const context = {
    window: { innerWidth: 1440 },
    document: {
      querySelector() { return { getBoundingClientRect() { return rect(30, 96, 170, 600); } }; },
      createRange() {
        let selected;
        return {
          selectNodeContents(node) { selected = node; },
          getBoundingClientRect() {
            if (!selected.note) return rect(400, 250, 70, 30);
            const bounds = selected.note.getBoundingClientRect();
            const x = selected.note.style.textAlign === 'right' ? bounds.right - 60 : bounds.left;
            return rect(x, bounds.top, 60, 24);
          }
        };
      }
    }
  };
  vm.runInNewContext(script, context);
  context.window.positionLifeCalendarNotes(host);
  assert.equal(notes[0].attributes['data-position'], 'top');
  assert.equal(notes[1].attributes['data-position'], 'bottom-near');
  assert.ok(parseFloat(notes[1].style.top) < bounds.height + 20);
  assert.ok(parseFloat(layout.style.minHeight) > bounds.height);
  for (const note of notes) {
    const position = note.getBoundingClientRect();
    assert.ok(position.left >= 212 && position.right <= 1218);
    assert.match(note.arrow.querySelector().d, /^M[\s\S]+Q[\s\S]+L/);
    const start = note.arrow.querySelector().d.match(/^M([\d.-]+) ([\d.-]+)Q/).slice(1).map(Number);
    const startX = position.left + parseFloat(note.arrow.style.left) + start[0];
    const startY = position.top + parseFloat(note.arrow.style.top) + start[1];
    const textX = note.style.textAlign === 'right' ? position.right - 60 : position.left;
    assert.ok(startX >= textX - 4.01 && startX <= textX + 64.01);
    assert.ok(startY >= position.top - 4.01 && startY <= position.top + 28.01);
    const end = note.arrow.querySelector().d.match(/Q([^M]+)/)[1].trim().split(/[ ,]+/).map(Number);
    const target = { x: position.left + parseFloat(note.arrow.style.left) + end[2], y: position.top + parseFloat(note.arrow.style.top) + end[3] };
    const day = days[Object.keys(days)[notes.indexOf(note)]];
    assert.ok(Math.min(Math.abs(target.x - day.left), Math.abs(target.x - day.right), Math.abs(target.y - day.top), Math.abs(target.y - day.bottom)) < 0.01);
    for (const photo of photos) {
      const image = photo.getBoundingClientRect();
      assert.ok(position.right <= image.left || position.left >= image.right || position.bottom <= image.top || position.top >= image.bottom);
    }
  }
  notes[0].calendarPlacement.left = -275;
  context.window.innerWidth = 1280;
  context.window.positionLifeCalendarNotes(host);
  assert.equal(notes[0].style.left, '-275px');
  assert.ok(notes[0].getBoundingClientRect().left < 200);
  assert.equal(notes[0].style.textAlign, 'right');
  const retained = notes.map(note => ({ ...note.style }));
  context.window.innerWidth = 1161;
  context.window.positionLifeCalendarNotes(host);
  assert.deepEqual(notes.map(note => ({ ...note.style })), retained);
  context.window.innerWidth = 390;
  context.window.positionLifeCalendarNotes(host);
  assert.ok(notes.every(note => note.attributes['data-position'] === 'below' && note.style.left === '' && note.style.top === ''));
});

test('one photo per day is rendered, out-of-range photos are ignored, and image labels are escaped', () => {
  const html = render({
    start: '2024-01-01', end: '2024-01-01',
    photos: [
      { date: '2024-01-01', src: './photo" onerror="bad.webp', w: 720, h: 480 },
      { date: '2024-01-01', src: './duplicate.webp', w: 720, h: 480 },
      { date: '2024-01-02', src: './outside.webp', w: 720, h: 480 }
    ]
  });

  assert.equal((html.match(/class="calendar-photo"/g) || []).length, 1);
  assert.match(html, /src="\.\/photo&quot; onerror=&quot;bad.webp"/);
  assert.doesNotMatch(html, /duplicate\.webp|outside\.webp|src="[^"]*" onerror="/);
});

test('invalid or reversed calendar dates fail instead of silently shifting the calendar', () => {
  for (const data of [
    { start: '2023-02-29', end: '2023-03-01' },
    { start: '2024-01-02', end: '2024-01-01' },
    { start: 'invalid', end: '2024-01-01' }
  ]) assert.throws(() => render(data), /Invalid calendar/);
});

test('calendar uses small previews while preserving the original photo link and dimensions for zooming', () => {
  const html = render({
    start: '2024-01-01', end: '2024-01-01',
    photos: [{ date: '2024-01-01', src: './full.webp', thumb: './small.webp', w: 720, h: 480 }]
  });
  assert.match(html, /class="calendar-photo" href="\.\/full.webp"/);
  assert.match(html, /<img src="\.\/small.webp" width="720" height="480"/);
});

test('published daily photos have unique dates, valid image paths, and no private database metadata', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../life-of-bo/calendar.json'), 'utf8'));
  const dates = new Set();
  for (const photo of data.photos) {
    assert.ok(photo.date >= data.start && photo.date <= data.end);
    assert.ok(!dates.has(photo.date), `Duplicate day ${photo.date}`);
    dates.add(photo.date);
    assert.deepEqual(Object.keys(photo).sort(), photo.location
      ? ['date', 'h', 'location', 'src', 'thumb', 'w'] : ['date', 'h', 'src', 'thumb', 'w']);
    if (photo.location) {
      assert.deepEqual(Object.keys(photo.location).sort(), ['lat', 'lng']);
      assert.ok(Number.isFinite(photo.location.lat) && Math.abs(photo.location.lat) <= 90);
      assert.ok(Number.isFinite(photo.location.lng) && Math.abs(photo.location.lng) <= 180);
      assert.equal(photo.location.lat, Number(photo.location.lat.toFixed(2)));
      assert.equal(photo.location.lng, Number(photo.location.lng.toFixed(2)));
    }
    assert.ok(photo.w > 0 && photo.h > 0 && Math.max(photo.w, photo.h) <= 720);
    assert.equal(photo.src, './life-of-bo/photos/' + photo.date + '.webp');
    assert.ok(fs.existsSync(path.join(__dirname, '..', photo.src)));
    assert.equal(photo.thumb, './life-of-bo/thumbs/' + photo.date + '.webp');
    assert.ok(fs.existsSync(path.join(__dirname, '..', photo.thumb)));
  }
  const html = render(data);
  assert.equal((html.match(/class="calendar-month"/g) || []).length, 60);
  assert.equal((html.match(/class="calendar-photo"/g) || []).length, data.photos.length);
  assert.equal((html.match(/class="calendar-day (?:has-photo|is-empty)"/g) || []).length,
    (Date.parse(data.end) - Date.parse(data.start)) / 86400000 + 1);
});

test('calendar image directories contain only published photos and thumbnails', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../life-of-bo/calendar.json'), 'utf8'));
  const expected = data.photos.map(photo => photo.date + '.webp').sort();
  for (const kind of ['photos', 'thumbs']) {
    const files = fs.readdirSync(path.join(__dirname, '../life-of-bo', kind))
      .filter(file => /\.(?:webp|jpe?g|png|gif|avif)$/i.test(file)).sort();
    assert.deepEqual(files, expected, `Unused or missing calendar ${kind}`);
  }
});

test('confirmed monthly locations fill GPS gaps without replacing photo GPS or unrelated months', () => {
  for (const language of ['en', 'vi']) {
    const listeners = {};
    const status = {};
    const months = ['2021-06', '2021-07', '2021-08', '2021-09', '2021-10'].map((key, index) => ({
      top: index * 1000,
      getBoundingClientRect() { return { top: this.top }; },
      getAttribute() { return 'month-' + key; },
      querySelector() { return { innerHTML: '' }; }
    }));
    const map = {
      setView(point, zoom) { this.view = { point, zoom }; },
      invalidateSize() {}
    };
    const markers = { points: [], addTo() { return this; }, clearLayers() { this.points = []; } };
    const L = {
      map() { return map; },
      geoJSON() { return { addTo() {} }; },
      layerGroup() { return markers; },
      circleMarker(point) { return { addTo(group) { group.points.push(point); } }; }
    };
    const host = {
      querySelector(selector) { return selector === '.calendar-map-status' ? status : {}; },
      querySelectorAll() { return months; }
    };
    const context = { window: {
      innerHeight: 1000,
      addEventListener(name, callback) { listeners[name] = callback; },
      requestAnimationFrame(callback) { callback(); }
    } };
    vm.runInNewContext(script, context);
    const confirmed = JSON.parse(fs.readFileSync(path.join(__dirname, '../life-of-bo/calendar.json'), 'utf8')).confirmedLocations;
    context.window.setupLifeCalendarMap(host, [
      { date: '2021-06-05', location: { lat: 20.99, lng: 105.94 } },
      { date: '2021-07-01' },
      { date: '2021-08-01', location: { lat: 100, lng: 1 } },
      { date: '2021-10-01' }
    ], language, L, {}, { ...confirmed, '2021-06': { lat: 40, lng: -90 }, '2021-10': { lat: 100, lng: 1 } },
    { '20.99,105.94': 'Hà Nội' });
    assert.deepEqual(JSON.parse(JSON.stringify(markers.points)), [[20.99, 105.94]]);
    assert.equal(status.textContent, '06/2021: Hà Nội');
    for (const month of ['07', '08']) {
      months.forEach(item => { item.top -= 1000; });
      listeners.scroll();
      assert.deepEqual(JSON.parse(JSON.stringify(markers.points)), [[20.99, 105.94]]);
      assert.equal(status.textContent, month + '/2021: Hà Nội');
      assert.equal(status.title, language === 'en'
        ? 'Location confirmed by me (not photo GPS)'
        : 'Địa điểm do tôi xác nhận (không phải GPS ảnh)');
    }
    for (const month of ['09', '10']) {
      months.forEach(item => { item.top -= 1000; });
      listeners.scroll();
      assert.deepEqual(markers.points, []);
      assert.equal(status.textContent, language === 'en'
        ? month + '/2021: Location unavailable' : month + '/2021: Chưa có thông tin địa điểm');
    }
  }
});

test('location map follows the visible month and clears stale locations across gaps', () => {
  for (const language of ['en', 'vi']) {
    const listeners = {};
    const status = {};
    const months = ['2022-08', '2022-09', '2022-10'].map((key, index) => ({
      top: index * 1000,
      getBoundingClientRect() { return { top: this.top }; },
      getAttribute() { return 'month-' + key; },
      querySelector() { return { innerHTML: 'Notes for ' + key }; }
    }));
    const map = {
      setView(point, zoom) { this.view = { point, zoom }; },
      fitBounds(points) { this.bounds = points; },
      invalidateSize() {}
    };
    const markers = { points: [], addTo() { return this; }, clearLayers() { this.points = []; } };
    const L = {
      map() { return map; },
      geoJSON() { return { addTo() {} }; },
      layerGroup() { return markers; },
      circleMarker(point) { return { addTo(group) { group.points.push(point); } }; }
    };
    const host = {
      querySelector(selector) { return selector === '.calendar-map-status' ? status : {}; },
      querySelectorAll() { return months; }
    };
    const context = { window: {
      innerHeight: 1000,
      addEventListener(name, callback) { listeners[name] = callback; },
      requestAnimationFrame(callback) { callback(); }
    } };
    vm.runInNewContext(script, context);
    context.window.setupLifeCalendarMap(host, [
      { date: '2022-08-01', location: { lat: 35, lng: 140 } },
      { date: '2022-08-02', location: { lat: 42, lng: -88 } },
      { date: '2022-08-03', location: { lat: 100, lng: 1 } },
      { date: '2022-08-04', location: { lat: 35, lng: 140 } },
      { date: '2022-08-06', location: { lat: 42.01, lng: -88.01 } },
      { date: '2022-08-05' },
      { date: '2022-09-01' },
      { date: '2022-10-01', location: { lat: 43, lng: -89 } }
    ], language, L, {}, {}, { '35.00,140.00': 'Narita', '42.00,-88.00': 'Chicago', '42.01,-88.01': 'Chicago' });
    assert.equal(status.textContent, '08/2022: Narita, Chicago');
    assert.equal(markers.points.length, 3);
    assert.equal(markers.points[1][1], 272);
    months.forEach(month => { month.top -= 1000; });
    listeners.scroll();
    assert.equal(markers.points.length, 0);
    assert.equal(map.view.zoom, 0);
    assert.equal(status.textContent, language === 'en'
      ? '09/2022: Location unavailable' : '09/2022: Chưa có thông tin địa điểm');
    months.forEach(month => { month.top -= 1000; });
    listeners.scroll();
    assert.equal(markers.points.length, 1);
    assert.equal(map.view.zoom, 4);
    assert.equal(status.textContent, language === 'en' ? '10/2022: City unavailable' : '10/2022: Chưa xác định thành phố');
  }
});
