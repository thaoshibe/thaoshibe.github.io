(function () {
  'use strict';

  var copy = {
    vi: {
      empty: 'Chưa có ảnh của Bơ cho ngày này',
      photo: 'Bơ',
      weekdays: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
      notes: 'Ghi chú',
      whereabouts: 'Bơ ở đâu?',
      unavailable: 'Chưa có thông tin địa điểm',
      recorded: 'Các địa điểm đã ghi lại',
      confirmed: 'Địa điểm do tôi xác nhận (không phải GPS ảnh)',
      unknownCity: 'Chưa xác định thành phố',
      months: ['tháng một', 'tháng hai', 'tháng ba', 'tháng tư', 'tháng năm', 'tháng sáu',
        'tháng bảy', 'tháng tám', 'tháng chín', 'tháng mười', 'tháng mười một', 'tháng mười hai']
    },
    en: {
      empty: 'No photo of Bơ found for this day yet',
      photo: 'Bơ',
      weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      notes: 'Notes',
      whereabouts: 'Bơ’s whereabouts',
      unavailable: 'Location unavailable',
      recorded: 'Recorded locations',
      confirmed: 'Location confirmed by me (not photo GPS)',
      unknownCity: 'City unavailable',
      months: ['january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december']
    }
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function dateKey(year, month, day) {
    return year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  }

  function parseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid calendar date');
    var parts = value.split('-').map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (date.toISOString().slice(0, 10) !== value) throw new Error('Invalid calendar date');
    return date;
  }

  window.renderLifeCalendar = function (host, data, language) {
    language = language === 'en' ? 'en' : 'vi';
    var text = copy[language];
    var locale = language === 'vi' ? 'vi-VN' : 'en-US';
    var start = parseDate(data.start);
    var end = parseDate(data.end);
    if (end < start) throw new Error('Invalid calendar range');
    var format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    var photos = {};
    (data.photos || []).forEach(function (photo) {
      if (photo.date >= data.start && photo.date <= data.end && !photos[photo.date]) photos[photo.date] = photo;
    });
    var notes = (data.notes || []).filter(function (note) {
      parseDate(note.date);
      return note.date >= data.start && note.date <= data.end;
    }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    host.innerHTML = '<div class="calendar-intro"><p class="calendar-range">' +
      escapeHtml(format.format(start)) + ' — ' + escapeHtml(format.format(end)) + '</p></div>';
    var html = '';
    var first = start.getUTCFullYear() * 12 + start.getUTCMonth();
    var last = end.getUTCFullYear() * 12 + end.getUTCMonth();
    for (var current = first; current <= last; current++) {
      var year = Math.floor(current / 12);
      var month = current % 12;
      var heading = String(month + 1).padStart(2, '0') + '/' + year;
      var monthId = 'month-' + dateKey(year, month, 1).slice(0, 7);
      if (current === first || month === 0) html += '<h2 class="calendar-year" id="year-' + year + '">' + year + '</h2>';
      html += '<article class="calendar-month" aria-labelledby="' + monthId + '">' +
        '<h3 class="calendar-current-month" id="' + monthId + '">' + heading + '</h3>' +
        '<div class="calendar-month-layout"><div class="calendar-month-photos">' +
        '<div class="calendar-weekdays" aria-hidden="true">' +
        text.weekdays.map(function (day) { return '<span>' + day + '</span>'; }).join('') +
        '</div><div class="calendar-grid" role="list" aria-label="' + heading + '">';
      var offset = new Date(Date.UTC(year, month, 1)).getUTCDay();
      var length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      var lastDay = current === last ? end.getUTCDate() : length;
      var rows = Math.ceil((offset + lastDay) / 7);
      for (var slot = 0; slot < rows * 7; slot++) {
        var day = slot - offset + 1;
        if (day < 1 || day > length) {
          html += '<div class="calendar-padding" aria-hidden="true"></div>';
          continue;
        }
        var key = dateKey(year, month, day);
        var date = new Date(Date.UTC(year, month, day));
        var label = format.format(date);
        var outside = key < data.start || key > data.end;
        var photo = photos[key];
        html += '<div class="calendar-day' + (outside ? ' is-outside' : photo ? ' has-photo' : ' is-empty') +
          '" role="listitem" id="day-' + key + '" data-date="' + key + '">';
        if (!outside && photo) {
          var alt = text.photo + ' — ' + label;
          html += '<a class="calendar-photo" href="' + escapeHtml(photo.src) + '" aria-label="' + escapeHtml(alt) + '">' +
            '<img src="' + escapeHtml(photo.thumb || photo.src) + '" width="' + Number(photo.w) + '" height="' + Number(photo.h) +
            '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async" /></a>';
        } else if (!outside) {
          html += '<span class="calendar-paw" aria-hidden="true">🐾</span>' +
            '<span class="calendar-sr-only">' + escapeHtml(label + ': ' + text.empty) + '</span>';
        }
        html += '<time datetime="' + key + '" aria-label="' + escapeHtml(label) + '">' + day + '</time></div>';
      }
      var height = rows * 100;
      var finalColumns = (offset + lastDay) % 7 || 7;
      html += '<svg class="calendar-lines" viewBox="0 0 700 ' + height + '" preserveAspectRatio="none" aria-hidden="true" focusable="false">';
      for (var column = 0; column <= 7; column++) {
        var x = column === 0 ? 1 : column === 7 ? 699 : column * 100;
        var bend = column === 0 || column === 7 ? 0.3 : column % 2 ? 5.5 : -4.8;
        var top = column < offset ? 100 : 1;
        var bottom = column > finalColumns ? height - 100 : height - 1;
        var span = bottom - top;
        html += '<path d="M' + x + ' ' + top + ' Q' + (x + bend) + ' ' + (top + span / 4) +
          ' ' + x + ' ' + (top + span / 2) + ' T' + x + ' ' + bottom + '"/>';
      }
      for (var row = 0; row <= rows; row++) {
        var y = row === 0 ? 1 : row === rows ? height - 1 : row * 100;
        var curve = row === 0 || row === rows ? 0.3 : row % 2 ? 4.7 : -5.2;
        var left = row === 0 && offset ? offset * 100 : 1;
        var right = row === rows && finalColumns < 7 ? finalColumns * 100 : 699;
        var width = right - left;
        html += '<path d="M' + left + ' ' + y + ' Q' + (left + width / 4) + ' ' + (y + curve) +
          ' ' + (left + width / 2) + ' ' + y + ' T' + right + ' ' + y + '"/>';
      }
      html += '</svg></div></div><aside class="calendar-notes" aria-label="' + text.notes + ' — ' + heading + '">';
      notes.filter(function (note) { return note.date.slice(0, 7) === monthId.slice(6); }).forEach(function (note) {
        var value = note[language === 'vi' ? 'textVi' : 'textEn'] || note.text || note.textVi || note.textEn || '';
        html += '<p class="calendar-note"><a href="#day-' + note.date + '"><time datetime="' + note.date + '" hidden></time>' +
          '<span>' + escapeHtml(value) + '</span></a>' +
          '<svg class="calendar-note-arrow" viewBox="0 0 60 42" aria-hidden="true"><path d="M46 38C44 20 30 10 10 4M10 4l8 7M10 4l10-2"/></svg></p>';
      });
      html += '</aside></div></article>';
    }
    host.innerHTML += html;
    host.insertAdjacentHTML('afterbegin',
      '<aside class="calendar-side" aria-label="' + text.whereabouts + '">' +
      '<div class="calendar-mini-map" role="region" aria-label="' + text.whereabouts + '"></div>' +
      '<p class="calendar-map-status" role="status">' + text.unavailable + '</p></aside>');
    if (host.querySelectorAll) {
      var positionNotes = function () {
        if (host.isConnected) window.positionLifeCalendarNotes(host);
      };
      positionNotes();
      window.addEventListener('resize', positionNotes);
      if (document.fonts) document.fonts.ready.then(positionNotes);
    }
  };

  window.positionLifeCalendarNotes = function (host) {
    var wide = window.innerWidth >= 1161;
    var months = Array.prototype.slice.call(host.querySelectorAll('.calendar-month'));
    var occupied = [];
    months.forEach(function (month) {
      month.querySelector('.calendar-month-layout').style.minHeight = '';
    });
    var leftLimit = 12;
    var rightLimit = window.innerWidth - 12;

    function overlap(a, b) {
      return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    }
    function box(left, top, width, height) {
      return { left: left, top: top, right: left + width, bottom: top + height };
    }
    function nearestBorder(points, x, y) {
      var closest, distance = Infinity;
      points.forEach(function (point, index) {
        var next = points[(index + 1) % points.length];
        var dx = next.x - point.x, dy = next.y - point.y;
        var length = dx * dx + dy * dy;
        var t = length ? Math.max(0, Math.min(1, ((x - point.x) * dx + (y - point.y) * dy) / length)) : 0;
        var candidate = { x: point.x + t * dx, y: point.y + t * dy };
        var squared = Math.pow(candidate.x - x, 2) + Math.pow(candidate.y - y, 2);
        if (squared < distance) { closest = candidate; distance = squared; }
      });
      return closest;
    }
    months.forEach(function (month, index) {
      var layout = month.querySelector('.calendar-month-layout');
      var side = month.querySelector('.calendar-notes');
      var bounds = layout.getBoundingClientRect();
      var obstacles = [];
      if (wide && side.children.length) {
        months.slice(Math.max(0, index - 1), index + 2).forEach(function (nearby) {
          nearby.querySelectorAll('.calendar-photo').forEach(function (element) {
            var rect = element.getBoundingClientRect();
            obstacles.push({ rect: box(rect.left - 4, rect.top - 4, rect.width + 8, rect.height + 8), weight: 1000 });
          });
          var range = document.createRange();
          range.selectNodeContents(nearby.querySelector('.calendar-current-month'));
          var heading = range.getBoundingClientRect();
          obstacles.push({ rect: box(heading.left - 8, heading.top - 8, heading.width + 16, heading.height + 16), weight: 1000 });
        });
      }
      var bottom = 0;
      side.querySelectorAll('.calendar-note').forEach(function (note) {
        var arrow = note.querySelector('.calendar-note-arrow');
        note.style.top = note.style.left = '';
        note.style.textAlign = '';
        arrow.style.width = arrow.style.height = arrow.style.left = arrow.style.top = '';
        arrow.setAttribute('viewBox', '0 0 60 42');
        arrow.querySelector('path').setAttribute('d', 'M46 38C44 20 30 10 10 4M10 4l8 7M10 4l10-2');
        note.setAttribute('data-position', 'below');
        if (!wide) return;
        var date = note.querySelector('time').getAttribute('datetime');
        var dayElement = month.querySelector('[data-date="' + date + '"]');
        var day = dayElement.getBoundingClientRect();
        var size = note.getBoundingClientRect();
        var centerX = (day.left + day.right) / 2;
        var centerY = (day.top + day.bottom) / 2;
        var choices = [0, -24, 24, -48, 48].map(function (offset) {
          return { position: 'top', x: centerX - size.width / 2 + offset, y: day.top - size.height - 20 };
        }).concat([0, -24, 24, -48, 48].map(function (offset) {
          return { position: 'bottom-near', x: centerX - size.width / 2 + offset, y: day.bottom + 20 };
        })).concat([
          { position: 'left', x: day.left - size.width - 20, y: centerY - size.height / 2 },
          { position: 'right', x: day.right + 20, y: centerY - size.height / 2 },
          { position: 'bottom-right', x: day.right + 16, y: day.bottom + 16 },
          { position: 'bottom-left', x: day.left - size.width - 16, y: day.bottom + 16 },
          { position: 'left', x: bounds.left - size.width - 16, y: day.top + 12 },
          { position: 'right', x: bounds.right + 16, y: day.top + 12 },
          { position: 'left', x: leftLimit, y: centerY - size.height / 2 },
          { position: 'right', x: rightLimit - size.width, y: centerY - size.height / 2 },
          { position: 'bottom', x: Math.max(leftLimit, Math.min(rightLimit - size.width, centerX - size.width / 2)), y: Math.max(bounds.bottom + 20, bounds.top + bottom + 16) }
        ]);
        month.querySelectorAll('.calendar-day.is-empty, .calendar-day.is-outside, .calendar-padding').forEach(function (cell) {
          var empty = cell.getBoundingClientRect();
          choices.push({
            position: 'empty-cell',
            x: (empty.left + empty.right - size.width) / 2,
            y: (empty.top + empty.bottom - size.height) / 2
          });
        });
        choices.forEach(function (choice) {
          choice.rect = box(choice.x, choice.y, size.width, size.height);
          var spill = Math.max(0, leftLimit - choice.x) + Math.max(0, choice.rect.right - rightLimit);
          choice.score = spill * size.height * 10000;
          obstacles.forEach(function (obstacle) {
            if (choice.position === 'bottom' && obstacle.rect.top >= bounds.bottom) return;
            choice.score += overlap(choice.rect, obstacle.rect) * obstacle.weight;
          });
          occupied.forEach(function (rect) { choice.score += overlap(choice.rect, rect) * 2000; });
          choice.score += Math.hypot(choice.x + size.width / 2 - centerX, choice.y + size.height / 2 - centerY);
        });
        choices.sort(function (a, b) { return a.score - b.score; });
        var chosen = choices[0];
        var previous = note.calendarPlacement;
        var photoCount = month.querySelectorAll('.calendar-photo').length;
        if (previous && previous.gridWidth === bounds.width &&
            previous.width === size.width && previous.height === size.height &&
            previous.photoCount === photoCount) {
          var previousRect = box(bounds.left + previous.left, bounds.top + previous.top, size.width, size.height);
          if (previousRect.left >= leftLimit && previousRect.right <= rightLimit &&
              !occupied.some(function (rect) { return overlap(previousRect, rect) > 0; })) {
            chosen = { x: previousRect.left, y: previousRect.top, rect: previousRect, position: previous.position };
          }
        }
        note.calendarPlacement = {
          left: chosen.x - bounds.left, top: chosen.y - bounds.top,
          width: size.width, height: size.height, gridWidth: bounds.width,
          photoCount: photoCount, position: chosen.position
        };
        note.style.left = (chosen.x - bounds.left) + 'px';
        note.style.top = (chosen.y - bounds.top) + 'px';
        note.style.textAlign = centerX > chosen.rect.right ? 'right' : centerX < chosen.x ? 'left' : 'center';
        note.setAttribute('data-position', chosen.position);
        occupied.push(box(chosen.x - 8, chosen.y - 8, size.width + 16, size.height + 16));
        bottom = Math.max(bottom, chosen.rect.bottom - bounds.top + 16);

        var photo = dayElement.querySelector('.calendar-photo');
        var points = [
          { x: day.left, y: day.top }, { x: day.right, y: day.top },
          { x: day.right, y: day.bottom }, { x: day.left, y: day.bottom }
        ];
        if (photo) {
          var frame = photo.getBoundingClientRect();
          var transform = window.getComputedStyle(photo).transform;
          var matrix = transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform);
          var halfWidth = photo.offsetWidth / 2, halfHeight = photo.offsetHeight / 2;
          points = [[-halfWidth, -halfHeight], [halfWidth, -halfHeight], [halfWidth, halfHeight], [-halfWidth, halfHeight]].map(function (corner) {
            return {
              x: (frame.left + frame.right) / 2 + matrix.a * corner[0] + matrix.c * corner[1],
              y: (frame.top + frame.bottom) / 2 + matrix.b * corner[0] + matrix.d * corner[1]
            };
          });
        }
        var textRange = document.createRange();
        textRange.selectNodeContents(note.querySelector('span'));
        var textBounds = textRange.getBoundingClientRect();
        if (!textBounds.width || !textBounds.height) textBounds = note.getBoundingClientRect();
        var target = nearestBorder(points, (textBounds.left + textBounds.right) / 2, (textBounds.top + textBounds.bottom) / 2);
        var endX = target.x, endY = target.y;
        var startX = Math.max(textBounds.left + 4, Math.min(textBounds.right - 4, endX));
        var startY = Math.max(textBounds.top + 4, Math.min(textBounds.bottom - 4, endY));
        if (endX < textBounds.left) startX = textBounds.left - 4;
        else if (endX > textBounds.right) startX = textBounds.right + 4;
        else startY = endY < textBounds.top ? textBounds.top - 4 : textBounds.bottom + 4;
        var svgX = Math.min(startX, endX) - 16, svgY = Math.min(startY, endY) - 16;
        var width = Math.abs(endX - startX) + 32, height = Math.abs(endY - startY) + 32;
        startX -= svgX; startY -= svgY; endX -= svgX; endY -= svgY;
        var bendX = (startX + endX) / 2 + 10, bendY = (startY + endY) / 2 - 12;
        var angle = Math.atan2(endY - bendY, endX - bendX);
        arrow.style.width = width + 'px';
        arrow.style.height = height + 'px';
        arrow.style.left = (svgX - chosen.x) + 'px';
        arrow.style.top = (svgY - chosen.y) + 'px';
        arrow.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
        arrow.querySelector('path').setAttribute('d',
          'M' + startX + ' ' + startY + 'Q' + bendX + ' ' + bendY + ' ' + endX + ' ' + endY +
          'M' + endX + ' ' + endY + 'L' + (endX - 9 * Math.cos(angle - 0.5)) + ' ' + (endY - 9 * Math.sin(angle - 0.5)) +
          'M' + endX + ' ' + endY + 'L' + (endX - 9 * Math.cos(angle + 0.5)) + ' ' + (endY - 9 * Math.sin(angle + 0.5)));
      });
      var editor = side.querySelector('.calendar-note-editor');
      if (editor) {
        var editorTop = Math.max(bottom, bounds.height) + 16;
        editor.style.top = wide ? editorTop + 'px' : '';
        if (wide) bottom = editorTop + editor.getBoundingClientRect().height;
      }
      if (wide && bottom > bounds.height) layout.style.minHeight = bottom + 'px';
    });
  };

  window.setupLifeCalendarMap = function (host, photos, language, L, boundaries, confirmedLocations, cityNames) {
    var text = copy[language === 'en' ? 'en' : 'vi'];
    var container = host.querySelector('.calendar-mini-map');
    var status = host.querySelector('.calendar-map-status');
    var months = Array.prototype.slice.call(host.querySelectorAll('.calendar-month'));
    var map = L.map(container, { scrollWheelZoom: false, dragging: false, zoomControl: false, doubleClickZoom: false, zoomSnap: 0.1 });
    [0, 360].forEach(function (shift) {
      L.geoJSON(boundaries, {
        interactive: false,
        attribution: '<a href="https://www.naturalearthdata.com/">Natural Earth</a>' +
          (cityNames ? ' · <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)' : ''),
        coordsToLatLng: function (coordinates) { return L.latLng(coordinates[1], coordinates[0] + shift); },
        style: function (feature) {
          return { className: 'calendar-map-boundary', color: 'currentColor', weight: feature.properties.kind === 'states' ? 0.6 : 1, fill: false };
        }
      }).addTo(map);
    });
    var markers = L.layerGroup().addTo(map);
    var current = '';
    var ticking = false;

    function update() {
      ticking = false;
      var active = months[0];
      months.forEach(function (month) {
        if (month.getBoundingClientRect().top <= window.innerHeight * 0.3) active = month;
      });
      if (!active) return;
      var id = active.getAttribute('aria-labelledby');
      if (id === current) return;
      current = id;
      var parts = id.slice(6).split('-');
      var label = parts[1] + '/' + parts[0];
      var seen = {};
      var matches = photos.filter(function (photo) {
        return photo.date.slice(0, 7) === id.slice(6) && photo.location;
      }).map(function (photo) { return photo.location; }).filter(function (place) {
        if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng) ||
            Math.abs(place.lat) > 90 || Math.abs(place.lng) > 180) return false;
        var key = place.lat + ',' + place.lng;
        if (seen[key]) return false;
        seen[key] = true;
        return true;
      });
      markers.clearLayers();
      var confirmed = !matches.length && confirmedLocations && confirmedLocations[id.slice(6)];
      if (confirmed && Number.isFinite(confirmed.lat) && Number.isFinite(confirmed.lng) &&
          Math.abs(confirmed.lat) <= 90 && Math.abs(confirmed.lng) <= 180) {
        matches.push(confirmed);
      } else confirmed = null;
      var cities = [];
      matches.forEach(function (place) {
        var key = place.lat.toFixed(2) + ',' + place.lng.toFixed(2);
        var city = cityNames && cityNames[key];
        if (city && cities.indexOf(city) === -1) cities.push(city);
      });
      status.textContent = label + ': ' + (cities.length ? cities.join(', ') : matches.length ? text.unknownCity : text.unavailable);
      status.title = confirmed ? text.confirmed : '';
      if (!matches.length) {
        map.setView([20, 0], 0, { animate: false });
        return;
      }
      var longitudes = matches.map(function (place) { return place.lng; });
      var crossesPacific = Math.max.apply(null, longitudes) - Math.min.apply(null, longitudes) > 180;
      var points = matches.map(function (place) {
        var point = [place.lat, crossesPacific && place.lng < 0 ? place.lng + 360 : place.lng];
        L.circleMarker(point, { className: 'calendar-map-location', radius: 4, color: 'currentColor', fillOpacity: 0.85, weight: 1.5 }).addTo(markers);
        return point;
      });
      if (points.length === 1) map.setView(points[0], 4, { animate: false });
      else map.fitBounds(points, { padding: [20, 20], maxZoom: 4, animate: false });
    }

    function schedule() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', function () { map.invalidateSize(); current = ''; schedule(); });
    update();
  };
}());
