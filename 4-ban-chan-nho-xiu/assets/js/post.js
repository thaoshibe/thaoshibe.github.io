(function () {
  'use strict';

  var content = document.getElementById('post-content');
  var slug = new URLSearchParams(location.search).get('post');
  // The language picked in the Theme/Language switch (theme.js): it sets the
  // page's own text and which translation to open. `language` is the story's.
  var root = document.documentElement || {};
  var siteLanguage = root.dataset && (root.dataset.lang === 'en' || root.dataset.lang === 'vi') ? root.dataset.lang : '';
  var language = siteLanguage || 'vi';
  var labels = {
    vi: {
      loading: 'đang tải…',
      back: '← về trang chính',
      allPosts: '← tất cả bài viết',
      toc: 'mục lục',
      timeline: 'Dòng thời gian',
      notFound: 'Không tìm thấy bài viết.',
      unavailable: 'Bài viết này chưa có nội dung.',
      views: 'Chế độ xem',
      photos: 'Ảnh',
      list: 'Danh sách',
      notYet: 'chưa kịp…',
      mapError: 'Không tải được bản đồ.',
      calendarError: 'Không tải được lịch ảnh của Bơ. Vui lòng tải lại trang.',
      beenHere: 'Bơ đã đến đây ♡'
    },
    en: {
      loading: 'loading…',
      back: '← home',
      allPosts: '← all stories',
      toc: 'contents',
      timeline: 'Timeline',
      notFound: 'Story not found.',
      unavailable: 'This story is not available yet.',
      views: 'Views',
      photos: 'Images',
      list: 'List',
      notYet: 'not yet…',
      mapError: 'Could not load the map.',
      calendarError: 'Could not load Bơ’s photo calendar. Please reload the page.',
      beenHere: 'Bơ was here ♡'
    }
  };

  var inlineAnchor = '';
  function uiLanguage() { return siteLanguage || language; }
  function localizedField(object, key) {
    return object[key + (uiLanguage() === 'vi' ? 'Vi' : 'En')] || object[key] || '';
  }

  function showError(message) {
    content.innerHTML = '<div class="post-status">' + message + ' <a href="./index.html">' + labels[uiLanguage()].back + '</a></div>';
    document.getElementById('post-header').hidden = true;
  }

  function selectLanguage(meta, site) {
    var defaultLanguage = meta.language === 'en' ? 'en' : 'vi';
    var translations = meta.translations || {};
    var available = ['vi', 'en'].filter(function (value) {
      return value === defaultLanguage || !!translations[value];
    });
    var inlineVersions = available.some(function (value) {
      return !!(translations[value] && translations[value].anchor);
    });
    var requested = new URLSearchParams(location.search).get('lang') || siteLanguage;
    language = !inlineVersions && available.indexOf(requested) > -1 ? requested : defaultLanguage;
    // Stories with the other language inline (e.g. an "english" section) open there.
    var inline = siteLanguage && siteLanguage !== defaultLanguage && translations[siteLanguage];
    inlineAnchor = inline && inline.anchor || '';
    document.documentElement.lang = meta.layout === 'calendar' ? uiLanguage() : language;
    var ui = uiLanguage();
    var back = document.getElementById('post-back');
    back.textContent = labels[ui].back + ' · ' + ((ui === 'en' && site.brandEn) || site.brand || '4 bàn chân nhỏ xíu');

    var selectedMeta = Object.assign({}, meta, translations[language] || {});
    selectedMeta.title = localizedField(selectedMeta, 'title');
    selectedMeta.dateLabel = localizedField(selectedMeta, 'dateLabel');
    return {
      meta: selectedMeta,
      // Posts written as plain HTML (format: "html") skip the markdown step.
      html: meta.format === 'html',
      path: './posts/' + slug + (language === defaultLanguage ? '' : '.' + language) +
        (meta.format === 'html' ? '.html' : '.md')
    };
  }

  // "layout": "board" posts (the 39/42 bucket list) drop the paper sheet and the
  // contents sidebar and pin polaroids straight onto the sky, like the landing page.
  var isBoard = false;

  function renderHeader(meta, site) {
    // "layout": "map" (Bơ's footprints) is a board whose map fills the whole screen
    isBoard = meta.layout === 'board' || meta.layout === 'map' || meta.layout === 'calendar';
    if (isBoard && document.body) document.body.classList.add('board-page');
    if (slug === 'bo-di-my' && document.body) document.body.classList.add('travel-page');
    if (slug === 'review-lon-xon-ve-viec-nuoi-cho-meo' && document.body) document.body.classList.add('review-page');
    if (meta.layout === 'map' && document.body) document.body.classList.add('map-page');
    if (meta.layout === 'calendar' && document.body) document.body.classList.add('calendar-page');
    if (window.showPetIntros) window.showPetIntros(meta.pets);
    if (!meta.title) return;
    document.getElementById('post-emoji').textContent = meta.emoji || '';
    document.getElementById('post-title').textContent = meta.title;
    var subtitle = document.getElementById('post-subtitle');
    subtitle.textContent = localizedField(meta, 'subtitle') || '';
    subtitle.hidden = !subtitle.textContent;
    document.title = meta.title + ' · ' + localizedField(site, 'brand');

    var metaElement = document.getElementById('post-meta');
    if (site.avatar) {
      var avatar = document.createElement('img');
      avatar.src = site.avatar;
      avatar.alt = '';
      metaElement.appendChild(avatar);
    }
    var label = document.createElement('span');
    label.textContent = (site.author || '') + (meta.dateLabel ? ' · ' + meta.dateLabel : '');
    metaElement.appendChild(label);
    // "credit": { text, link, url } adds e.g. "· Post written with help of <a>…</a>"
    if (meta.credit && meta.credit.url) {
      var credit = document.createElement('span');
      credit.className = 'post-credit';
      var creditText = localizedField(meta.credit, 'text');
      credit.appendChild(document.createTextNode('· ' + (creditText ? creditText + ' ' : '')));
      var creditLink = document.createElement('a');
      creditLink.href = meta.credit.url;
      creditLink.target = '_blank';
      creditLink.rel = 'noopener';
      creditLink.textContent = localizedField(meta.credit, 'link') || meta.credit.url;
      credit.appendChild(creditLink);
      metaElement.appendChild(credit);
    }
    document.getElementById('post-header').hidden = false;
  }

  function createFigures() {
    content.querySelectorAll('img').forEach(function (image) {
      var paragraph = image.closest('p');
      if (!paragraph || paragraph.textContent.trim() !== '') return;

      var figure = document.createElement('figure');
      var linkedImage = image.parentElement && image.parentElement.tagName === 'A' ? image.parentElement : image;
      figure.appendChild(linkedImage.cloneNode(true));
      if (image.alt && image.alt.trim()) {
        var caption = document.createElement('figcaption');
        caption.textContent = image.alt.trim();
        figure.appendChild(caption);
      }
      paragraph.replaceWith(figure);
    });

    content.querySelectorAll('figure').forEach(function (figure) {
      var next = figure.nextElementSibling;
      if (!next || next.tagName !== 'P') return;
      var text = next.textContent.trim();
      var nextIsFigure = next.nextElementSibling && next.nextElementSibling.tagName === 'FIGURE';
      var shortCaption = text.length <= 220 && !next.querySelector('strong, code');
      if (!text || !(text.charAt(0) === '[' || nextIsFigure || shortCaption)) return;

      var caption = figure.querySelector('figcaption') || document.createElement('figcaption');
      caption.textContent = text;
      if (!caption.parentElement) figure.appendChild(caption);
      next.remove();
    });
  }

  function groupSections() {
    var sections = [];
    var current;
    Array.from(content.childNodes).forEach(function (node) {
      if (!current || (node.nodeType === 1 && node.tagName === 'H2')) {
        current = document.createElement('section');
        current.className = 'post-section';
        sections.push(current);
      }
      current.appendChild(node);
    });
    sections.forEach(function (section) { content.appendChild(section); });
  }

  function arrangeImages() {
    content.querySelectorAll('figure').forEach(function (figure, index) {
      figure.classList.add('story-image', index % 2 ? 'story-image-right' : 'story-image-left');
      figure.classList.add('story-image-' + ((index % 4) + 1));
    });

    content.querySelectorAll('.post-section').forEach(function (section) {
      var node = section.firstElementChild;
      while (node) {
        if (!node.matches('figure.story-image')) {
          node = node.nextElementSibling;
          continue;
        }
        var run = [];
        var cursor = node;
        while (cursor && cursor.matches('figure.story-image')) {
          run.push(cursor);
          cursor = cursor.nextElementSibling;
        }
        if (run.length > 1) {
          var gallery = document.createElement('div');
          gallery.className = 'story-gallery';
          run[0].before(gallery);
          run.forEach(function (figure) {
            figure.classList.remove('story-image-left', 'story-image-right');
            gallery.appendChild(figure);
          });
        }
        node = cursor;
      }
    });
  }

  function slugify(text, used) {
    var value = text.toLowerCase().trim()
      .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'muc';
    used[value] = (used[value] || 0) + 1;
    return used[value] > 1 ? value + '-' + used[value] : value;
  }

  function bucketItemLabel(card) {
    var caption = card.querySelector('.bucket-caption');
    if (!caption) return card.textContent.trim();
    var copy = caption.cloneNode(true);
    var date = copy.querySelector('.bucket-date');
    if (date) date.remove();
    if (card.closest('.review-bucket')) {
      var number = copy.querySelector('.bucket-num');
      if (number) number.remove();
    }
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  function showBucketCard(target) {
    if (!target.classList.contains('bucket-card')) return;
    var bucket = target.closest('.bucket');
    if (!bucket || bucket.getAttribute('data-view') === 'images') return;
    var button = bucket.querySelector('[data-bucket-view="images"]');
    if (button) button.click();
  }

  function keepLinkVisible(container, link) {
    var box = container.getBoundingClientRect();
    var rect = link.getBoundingClientRect();
    var top = rect.top - box.top + container.scrollTop;
    var bottom = top + rect.height;
    if (top < container.scrollTop + 40) container.scrollTop = Math.max(0, top - 40);
    else if (bottom > container.scrollTop + container.clientHeight - 40) {
      container.scrollTop = bottom - container.clientHeight + 40;
    }
  }

  function buildToc() {
    var toc = document.getElementById('toc');
    var headings = Array.from(content.querySelectorAll('h2, h3, .bucket-card'));
    if (!headings.length) return;

    var used = {};
    var itemCount = 0;
    var list = document.createElement('ol');
    list.className = 'toc-list';
    headings.forEach(function (heading) {
      var isItem = heading.classList.contains('bucket-card');
      var text = isItem ? bucketItemLabel(heading) : heading.textContent;
      heading.id = heading.id || (isItem ? 'item-' + (++itemCount) : slugify(text, used));
      var item = document.createElement('li');
      item.className = isItem ? 'lvl-item' : heading.tagName === 'H3' ? 'lvl-3' : 'lvl-2';
      if (isItem && !heading.closest('.review-bucket') && !heading.classList.contains('is-todo')) item.classList.add('is-done');
      var link = document.createElement('a');
      link.href = '#' + heading.id;
      link.textContent = text;
      item.appendChild(link);
      list.appendChild(item);
    });

    toc.innerHTML = '<div class="toc-head"><span class="toc-title"></span><span class="toc-meta"></span></div>';
    toc.querySelector('.toc-title').textContent = document.body && document.body.classList.contains('calendar-page')
      ? labels[uiLanguage()].timeline : labels[uiLanguage()].toc;
    var meta = toc.querySelector('.toc-meta');
    var scroller = document.createElement('div');
    scroller.className = 'toc-scroll';
    var rail = document.createElement('div');
    rail.className = 'toc-rail';
    rail.innerHTML = '<span class="toc-track"></span><span class="toc-fill"></span><span class="toc-indicator"></span>';
    rail.appendChild(list);
    scroller.appendChild(rail);
    toc.appendChild(scroller);
    var back = document.createElement('a');
    back.className = 'toc-back';
    back.href = './index.html';
    back.textContent = labels[uiLanguage()].allPosts;
    toc.appendChild(back);
    toc.hidden = false;

    var links = Array.from(list.querySelectorAll('a'));
    document.querySelectorAll('.post-content a[href^="#"], .toc-list a[href^="#"]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        var target = document.getElementById(link.hash.slice(1));
        if (!target) return;
        event.preventDefault();
        showBucketCard(target);
        target.scrollIntoView({ behavior: 'smooth' });
        history.replaceState(null, '', link.hash);
      });
    });

    var fill = rail.querySelector('.toc-fill');
    var indicator = rail.querySelector('.toc-indicator');
    var current = -1;
    var ticking = false;

    function update() {
      ticking = false;
      var line = window.innerHeight * 0.3;
      var index = 0;
      headings.forEach(function (heading, i) {
        if (heading.offsetParent !== null && heading.getBoundingClientRect().top <= line) index = i;
      });
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var progress = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 1;
      meta.textContent = Math.round(progress * 100) + '%';
      if (index === current) return;
      current = index;
      links.forEach(function (link, i) {
        link.classList.toggle('active', i === index);
        link.classList.toggle('is-read', i < index);
        if (i === index) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
      var active = links[index];
      var railTop = rail.getBoundingClientRect().top;
      var box = active.getBoundingClientRect();
      var top = box.top - railTop;
      indicator.style.transform = 'translateY(' + top + 'px)';
      indicator.style.height = box.height + 'px';
      fill.style.height = (top + box.height) + 'px';
      keepLinkVisible(scroller, active);
    }

    function schedule() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', function () { current = -1; schedule(); });
    document.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('[data-bucket-view]')) { current = -1; schedule(); }
    });
    update();
    requestAnimationFrame(function () { toc.classList.add('is-ready'); });
  }

  // note text with web addresses turned into links (shown without https:// and the trailing slash)
  function noteHtml(value) {
    return escapeHtml(value).replace(/https?:\/\/[^\s<]+[^\s<.,!?)]/g, function (url) {
      return '<a href="' + url + '" target="_blank" rel="noopener">' + url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') + '</a>';
    });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function bucketCardHtml(item, folder, review) {
    var boardPhotos = isBoard || review;
    var text = escapeHtml(review ? item.textVi : localizedField(item, 'text'));
    var note = (review || uiLanguage() === 'vi') && Object.prototype.hasOwnProperty.call(item, 'noteVi') ? item.noteVi : localizedField(item, 'note');
    var scribble = (review || uiLanguage() === 'vi') && Object.prototype.hasOwnProperty.call(item, 'scribbleVi') ? item.scribbleVi : localizedField(item, 'scribble');
    var photos = item.photos || [];
    var pile = !review && boardPhotos && photos.length > 1;
    // In a pile, a photo marked "top": true lies on top (else the widest one); the rest follow in list order.
    var top = 0;
    photos.forEach(function (photo, i) {
      if (photo.w / photo.h > photos[top].w / photos[top].h) top = i;
    });
    photos.forEach(function (photo, i) { if (photo.top) top = i; });
    var media = photos.length
      ? '<div class="bucket-photos' + (pile ? ' is-pile" data-count="+' + (photos.length - 1) : '') + '">' + photos.map(function (photo, i) {
          var src = escapeHtml(folder + photo.src);
          // "zoom" enlarges the photo inside its square, centered on "crop".
          var styles = [];
          if (review && item.section === 'toys') styles.push('aspect-ratio:auto ' + Number(photo.w) + '/' + Number(photo.h));
          if (photo.crop) styles.push('object-position:' + escapeHtml(photo.crop));
          if (photo.zoom) styles.push('transform:scale(' + Number(photo.zoom) + ');transform-origin:' + escapeHtml(photo.crop || 'center'));
          var crop = styles.length ? ' style="' + styles.join(';') + '"' : '';
          var layer = i === top ? 0 : i < top ? i + 1 : i;
          return '<div class="polaroid' + (pile ? ' pile-' + Math.min(layer, 3) : '') + '"><a href="' + src + '" target="_blank" rel="noopener">' +
            '<img src="' + src + '" width="' + photo.w + '" height="' + photo.h + '" alt="' + text + '"' + crop + ' loading="lazy" /></a>' +
            '<span class="polaroid-note">' + escapeHtml(photo.note || item.date) + '</span></div>';
        }).join('') + '</div>'
      : '<div class="bucket-photo"><span class="bucket-empty">' + labels[uiLanguage()].notYet + '</span></div>';
    if (review) {
      var noteText = String(note || '');
      var sentences = /\n[ \t]*\n/.test(noteText)
        ? noteText.split(/\n[ \t]*\n+/).filter(Boolean)
        : noteText.replace(/([.!?])[ \t]+(?=\S)/g, '$1\n').split(/\n+/).filter(Boolean);
      var split = sentences.length;
      var totalLength = sentences.join('').length;
      var leftLength = 0;
      var bestBalance = Infinity;
      sentences.slice(0, -1).forEach(function (sentence, index) {
        leftLength += sentence.length;
        var balance = Math.abs(totalLength - 2 * leftLength);
        if (balance < bestBalance) {
          bestBalance = balance;
          split = index + 1;
        }
      });
      var notes = [sentences.slice(0, split), sentences.slice(split)].map(function (lines, index) {
        if (!lines.length) return '';
        return '<div class="review-side-note review-note-' + (index ? 'right' : 'left') + '">' +
          lines.map(function (line) { return '<p>' + noteHtml(line).replace(/\n/g, '<br>') + '</p>'; }).join('') +
          '<svg viewBox="0 0 60 42" aria-hidden="true"><path d="M46 4C44 22 30 32 10 36M10 36l8-7M10 36l10 2"/></svg></div>';
      }).join('');
      return '<div class="review-entry"><div class="bucket-card">' + media +
        '<div class="bucket-caption"><span class="bucket-text">' + text + '</span>' +
        (scribble ? ': <mark class="review-rating">' + noteHtml(scribble) + '</mark>' : '') + '</div>' +
        (item.date ? '<span class="review-date">' + escapeHtml(item.date) + '</span>' : '') +
        '</div>' + notes + '</div>';
    }
    return '<div class="bucket-card' + (item.done ? '' : ' is-todo') + '">' + media +
      '<div class="bucket-caption"><span class="bucket-num">' + item.n + '.</span> <span class="bucket-text">' + text + '</span></div>' +
      (review && item.date ? '<span class="review-date">' + escapeHtml(item.date) + '</span>' : '') +
      (note ? '<p class="bucket-note">' + noteHtml(note) + '</p>' : '') +
      // a handwritten aside outside the card with an arrow onto it (landing-page style); a plain note elsewhere
      (scribble ? (boardPhotos
        ? '<span class="bucket-scribble">' + noteHtml(scribble) +
          '<svg viewBox="0 0 60 42" aria-hidden="true"><path d="M46 4C44 22 30 32 10 36M10 36l8-7M10 36l10 2"/></svg></span>'
        : '<p class="bucket-note">' + noteHtml(scribble) + '</p>') : '') + '</div>';
  }

  function renderBuckets() {
    var buckets = Array.prototype.slice.call(content.querySelectorAll('.bucket[data-src]'));
    return Promise.all(buckets.map(function (bucket) {
      var src = bucket.getAttribute('data-src');
      var review = src === './review-lon-xon-ve-viec-nuoi-cho-meo/products.json';
      return fetch(src + cacheBust).then(function (response) {
        if (!response.ok) throw new Error('bucket not found');
        return response.json();
      }).then(function (data) {
        var folder = data.folder || '';
        if (review) data.items = (data.items || []).filter(function (item) {
          return item.section === bucket.getAttribute('data-section');
        });
        var items = data.items || [];
        bucket.setAttribute('data-view', bucket.getAttribute('data-view') || 'images');
        bucket.innerHTML =
          '<div class="bucket-switch" role="group" aria-label="' + labels[uiLanguage()].views + '">' +
          '<button type="button" data-bucket-view="images" aria-pressed="true">' + labels[uiLanguage()].photos + '</button>' +
          (review ? '' : '<button type="button" data-bucket-view="list" aria-pressed="false">' + labels[uiLanguage()].list + '</button>') + '</div>' +
          '<div class="bucket-grid">' + items.map(function (item) { return bucketCardHtml(item, folder, review); }).join('') + '</div>' +
          '<ol class="bucket-list">' + items.map(function (item) {
            var text = escapeHtml(review ? item.textVi : localizedField(item, 'text'));
            return '<li value="' + item.n + '">' + (item.done && !review ? '<s>' + text + '</s>' : text) + '</li>';
          }).join('') + '</ol>';
        var updateItem = function (item) {
            var index = data.items.findIndex(function (entry) { return entry.n === item.n; });
            if (index < 0) return;
            data.items[index] = item;
            var card = bucket.querySelectorAll('.bucket-card')[index];
            if (review) {
              var button = card.querySelector('.bucket-edit-item');
              var wrapper = document.createElement('div');
              wrapper.innerHTML = bucketCardHtml(item, folder, true);
              var replacement = wrapper.querySelector('.bucket-card');
              card.parentElement.querySelectorAll('.review-side-note').forEach(function (note) { note.remove(); });
              wrapper.querySelectorAll('.review-side-note').forEach(function (note) { card.parentElement.appendChild(note); });
              if (card.id) {
                var tocLink = document.querySelector('.toc-list a[href="#' + card.id + '"]');
                if (tocLink) tocLink.textContent = item.textVi;
              }
              if (button) replacement.appendChild(button);
              card.replaceChildren.apply(card, Array.from(replacement.childNodes));
              var reviewListItem = bucket.querySelector('.bucket-list').children[index];
              var reviewListButton = reviewListItem.querySelector('.bucket-edit-item');
              reviewListItem.textContent = item.textVi;
              if (reviewListButton) reviewListItem.appendChild(reviewListButton);
              return;
            }
            card.querySelector('.bucket-text').textContent = item.textVi;
            card.querySelectorAll('img').forEach(function (image) { image.alt = item.textVi; });
            var note = card.querySelector('.bucket-note');
            var noteText = Object.prototype.hasOwnProperty.call(item, 'noteVi') ? item.noteVi : item.note;
            var scribbleText = Object.prototype.hasOwnProperty.call(item, 'scribbleVi') ? item.scribbleVi : item.scribble;
            if (!note && noteText) {
              note = document.createElement('p');
              note.className = 'bucket-note';
              card.appendChild(note);
            }
            if (note) {
              if (noteText) note.innerHTML = noteHtml(noteText);
              else note.remove();
            }
            var scribble = card.querySelector('.bucket-scribble');
            if (!scribble && scribbleText) {
              scribble = document.createElement('span');
              scribble.className = 'bucket-scribble';
              card.appendChild(scribble);
            }
            if (scribble) {
              if (scribbleText) scribble.innerHTML = noteHtml(scribbleText) +
                '<svg viewBox="0 0 60 42" aria-hidden="true"><path d="M46 4C44 22 30 32 10 36M10 36l8-7M10 36l10 2"/></svg>';
              else scribble.remove();
            }
            var listItem = bucket.querySelector('.bucket-list').children[index];
            var editButton = listItem.querySelector('.bucket-edit-item');
            listItem.innerHTML = item.done ? '<s>' + escapeHtml(item.textVi) + '</s>' : escapeHtml(item.textVi);
            if (editButton) listItem.appendChild(editButton);
          };
        if (review) {
          if (window.setupReviewCardEditor) window.setupReviewCardEditor(bucket, data, updateItem);
        } else if (window.setupBucketEditor) {
          window.setupBucketEditor(bucket, data, uiLanguage(), updateItem);
        }
      });
    }));
  }

  // "Bơ's footprints": one map of every place he visited. The JSON lists its own
  // "places" and "route", and can point at a bucket file whose photos get pinned too.
  function renderFootprints() {
    var hosts = Array.prototype.slice.call(content.querySelectorAll('.footprints[data-src]'));
    return Promise.all(hosts.map(function (host) {
      var getJson = function (src) {
        return fetch(src + cacheBust).then(function (response) {
          if (!response.ok) throw new Error('map data not found');
          return response.json();
        });
      };
      return getJson(host.getAttribute('data-src')).then(function (data) {
        return (data.bucket ? getJson(data.bucket) : Promise.resolve({})).then(function (bucket) {
          host.innerHTML = '<div class="footprints-map"></div>';
          showMap(host, {
            folder: data.folder || '',
            places: data.places || [],
            route: data.route || [],
            bucketFolder: bucket.folder || '',
            items: bucket.items || []
          });
        });
      });
    }));
  }

  function renderCalendars() {
    var hosts = Array.prototype.slice.call(content.querySelectorAll('.life-calendar[data-src]'));
    return Promise.all(hosts.map(function (host) {
      return fetch(host.getAttribute('data-src') + cacheBust).then(function (response) {
        if (!response.ok) throw new Error('calendar not found');
        return response.json();
      }).then(function (data) {
        window.renderLifeCalendar(host, data, uiLanguage());
        if (window.setupLifeCalendarNotes) window.setupLifeCalendarNotes(host, data, uiLanguage());
        if (window.setupLifeCalendarMap) {
          Promise.all([
            loadLeaflet(),
            fetch('./life-of-bo/boundaries.json' + cacheBust).then(function (response) {
              if (!response.ok) throw new Error('map outlines not found');
              return response.json();
            })
          ]).then(function (results) {
            window.setupLifeCalendarMap(host, data.photos || [], uiLanguage(), window.L, results[1], data.confirmedLocations, data.cityNames);
          }).catch(function () {
            var status = host.querySelector('.calendar-map-status');
            if (status) status.textContent = uiLanguage() === 'en'
              ? 'Could not load the map. Please reload the page.' : 'Không tải được bản đồ. Vui lòng tải lại trang.';
          });
        }
      }).catch(function () {
        host.textContent = labels[uiLanguage()].calendarError;
      });
    }));
  }

  var leafletReady;
  function loadLeaflet() {
    if (leafletReady) return leafletReady;
    function add(tag, attrs) {
      return new Promise(function (resolve, reject) {
        var node = document.createElement(tag);
        Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
        node.onload = resolve;
        node.onerror = reject;
        document.head.appendChild(node);
      });
    }
    var base = 'https://unpkg.com/';
    leafletReady = Promise.all([
      add('link', { rel: 'stylesheet', href: base + 'leaflet@1.9.4/dist/leaflet.css' }),
      add('link', { rel: 'stylesheet', href: base + 'leaflet.markercluster@1.5.3/dist/MarkerCluster.css' }),
      add('script', { src: base + 'leaflet@1.9.4/dist/leaflet.js' })
    ]).then(function () {
      return add('script', { src: base + 'leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js' });
    });
    return leafletReady;
  }

  function mapPinHtml(src, count) {
    return '<div class="map-pin"><img src="' + src + '" alt="" />' +
      (count ? '<span class="map-pin-count">' + count + '</span>' : '') + '</div>';
  }

  // "route": Bơ's stops in time order, [lat, lng] or [lat, lng, "flight"] when the
  // leg into that stop was flown; flights get a ✈️ halfway along.
  // Pacific-centred map: the Americas sit east of Asia, so the Hanoi → Narita → Chicago flights read left to right
  function pacificLng(lng) { return lng < -30 ? lng + 360 : lng; }

  // Flights follow the great circle (the way planes fly, e.g. NH12 Narita → Chicago arcs over Alaska)
  function greatCircle(a, b) {
    var rad = Math.PI / 180;
    var toVec = function (p) {
      return [Math.cos(p[0] * rad) * Math.cos(p[1] * rad), Math.cos(p[0] * rad) * Math.sin(p[1] * rad), Math.sin(p[0] * rad)];
    };
    var u = toVec(a), v = toVec(b);
    var angle = Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
    if (!angle) return [[a[0], a[1]], [b[0], b[1]]];
    var points = [];
    for (var i = 0; i <= 64; i++) {
      var t = i / 64, k1 = Math.sin((1 - t) * angle) / Math.sin(angle), k2 = Math.sin(t * angle) / Math.sin(angle);
      var x = k1 * u[0] + k2 * v[0], y = k1 * u[1] + k2 * v[1], z = k1 * u[2] + k2 * v[2];
      points.push([Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, Math.atan2(y, x) / rad]);
    }
    return points;
  }

  function drawRoute(L, map, route) {
    var ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#333';
    for (var i = 1; i < route.length; i++) {
      var a = route[i - 1], b = route[i];
      var style = { color: ink, weight: 2, opacity: 0.55, interactive: false };
      var line = (b[2] === 'flight' ? greatCircle(a, b) : [[a[0], a[1]], [b[0], b[1]]]).map(function (point) {
        return [point[0], pacificLng(point[1])];
      });
      L.polyline(line, style).addTo(map);
      if (b[2] === 'flight') {
        L.marker(line[Math.floor(line.length / 2)], {
          icon: L.divIcon({ className: 'map-flight', html: '✈️', iconSize: [24, 24], iconAnchor: [12, 12] }),
          interactive: false,
          keyboard: false
        }).addTo(map);
      }
    }
  }

  function showMap(host, data) {
    var container = host.querySelector('.footprints-map');
    loadLeaflet().then(function () {
      var L = window.L;
      var map = L.map(container, { scrollWheelZoom: true, wheelPxPerZoomLevel: 120 });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      var pinIcon = function (src, count) {
        return L.divIcon({ className: 'map-pin-wrap', html: mapPinHtml(src, count), iconSize: [52, 60], iconAnchor: [26, 60], popupAnchor: [0, -56] });
      };
      var group = L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 50,
        iconCreateFunction: function (cluster) {
          return pinIcon(cluster.getAllChildMarkers()[0].options.thumb, cluster.getChildCount());
        }
      });
      var bounds = [];
      data.items.forEach(function (item) {
        (item.photos || []).forEach(function (photo) {
          if (typeof photo.lat !== 'number' || typeof photo.lng !== 'number') return;
          var src = escapeHtml(data.bucketFolder + photo.src);
          var crop = photo.crop ? ' style="object-position:' + escapeHtml(photo.crop) + '"' : '';
          var marker = L.marker([photo.lat, pacificLng(photo.lng)], { thumb: src, icon: pinIcon(src) });
          marker.bindPopup(
            '<div class="map-popup"><div class="polaroid"><img src="' + src + '" alt="' + escapeHtml(localizedField(item, 'text')) + '"' + crop + ' />' +
            '<span class="polaroid-note">' + escapeHtml(photo.note || item.date) + '</span></div>' +
            '<div class="map-popup-text"><span class="bucket-num">' + item.n + '.</span> ' + escapeHtml(localizedField(item, 'text')) + '</div></div>',
            { maxWidth: 240, minWidth: 200 }
          );
          group.addLayer(marker);
          bounds.push([photo.lat, pacificLng(photo.lng)]);
        });
      });
      // "places": one photo per spot Bơ visited, pinned without a bucket item
      data.places.forEach(function (photo) {
        if (typeof photo.lat !== 'number' || typeof photo.lng !== 'number') return;
        var src = escapeHtml(data.folder + photo.src);
        var marker = L.marker([photo.lat, pacificLng(photo.lng)], { thumb: src, icon: pinIcon(src) });
        marker.bindPopup(
          '<div class="map-popup"><div class="polaroid"><img src="' + src + '" alt="" />' +
          '<span class="polaroid-note">' + escapeHtml(photo.note || '') + '</span></div>' +
          '<div class="map-popup-text">' + noteHtml(photo.text || labels[uiLanguage()].beenHere) + '</div></div>',
          { maxWidth: 240, minWidth: 200 }
        );
        group.addLayer(marker);
        bounds.push([photo.lat, pacificLng(photo.lng)]);
      });
      drawRoute(L, map, data.route);
      map.addLayer(group);
      if (bounds.length) map.fitBounds(bounds, { padding: [40, 40] });
      else map.setView([39, -98], 3);
    }).catch(function () {
      container.textContent = labels[uiLanguage()].mapError;
    });
  }

  function setupBucketViews() {
    content.querySelectorAll('.bucket').forEach(function (bucket) {
      var buttons = bucket.querySelectorAll('[data-bucket-view]');
      buttons.forEach(function (button) {
        button.addEventListener('click', function () {
          var view = button.getAttribute('data-bucket-view');
          bucket.setAttribute('data-view', view);
          buttons.forEach(function (other) {
            other.setAttribute('aria-pressed', String(other === button));
          });
        });
      });
    });
  }

  // Full-screen photo viewer (PhotoSwipe), loaded only on the first click.
  var PHOTOSWIPE = 'https://unpkg.com/photoswipe@5.4.4/dist/';
  var LIGHTBOX_IMAGES = 'figure.story-image img, .bucket-grid .polaroid img, .calendar-photo img';
  var photoSwipe;

  function loadPhotoSwipe() {
    if (!photoSwipe) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = PHOTOSWIPE + 'photoswipe.css';
      document.head.appendChild(css);
      photoSwipe = import(PHOTOSWIPE + 'photoswipe.esm.min.js').then(function (module) { return module.default; });
    }
    return photoSwipe;
  }

  function setupLightbox() {
    content.addEventListener('click', function (event) {
      // Board stacks: a click anywhere on the pile opens just that deck, starting at the top photo.
      var pile = event.target.closest('.bucket-photos.is-pile');
      var image = pile ? pile.querySelector('.pile-0 img') : event.target.closest(LIGHTBOX_IMAGES);
      if (!image) return;
      event.preventDefault();
      var group = pile || image.closest('.review-entry .bucket-photos');
      var images = Array.from((group || content).querySelectorAll(group ? 'img' : LIGHTBOX_IMAGES));
      var items = images.map(function (img) {
        var calendarPhoto = img.closest('.calendar-photo');
        return {
          src: calendarPhoto ? calendarPhoto.href : img.currentSrc || img.src,
          width: (calendarPhoto ? Number(img.getAttribute('width')) : img.naturalWidth) || Number(img.getAttribute('width')) || 1200,
          height: (calendarPhoto ? Number(img.getAttribute('height')) : img.naturalHeight) || Number(img.getAttribute('height')) || 1200,
          alt: img.alt
        };
      });
      loadPhotoSwipe().then(function (PhotoSwipe) {
        new PhotoSwipe({ dataSource: items, index: images.indexOf(image), bgOpacity: 0.92 }).init();
      }).catch(function () {
        var link = image.closest('.calendar-photo');
        window.open(link ? link.href : image.src, '_blank', 'noopener');
      });
    });
  }

  function scrollToHash() {
    var id = inlineAnchor;
    if (location.hash) {
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (error) { return; }
    }
    if (!id) return;
    var target = document.getElementById(id);
    if (target) target.scrollIntoView({ block: 'start' });
  }

  // Switching language reopens the story in that language (dropping any ?lang=).
  if (document.addEventListener) {
    document.addEventListener('sitelanguagechange', function () {
      var url = new URL(location.href);
      url.searchParams.delete('lang');
      if (url.href === location.href) location.reload();
      else location.replace(url.href);
    });
  }
  if (siteLanguage) content.innerHTML = '<div class="post-status">' + labels[siteLanguage].loading + '</div>';

  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    showError(labels[uiLanguage()].notFound);
    return;
  }

  var cacheBust = '?_=' + Date.now();
  fetch('./posts.json' + cacheBust)
    .then(function (response) {
      if (!response.ok) throw new Error('manifest not found');
      return response.json();
    })
    .then(function (manifest) {
      var meta = (manifest.posts || []).find(function (post) { return post.slug === slug; }) || {};
      var site = manifest.site || {};
      var selected = selectLanguage(meta, site);
      return fetch(selected.path + cacheBust).then(function (response) {
        if (!response.ok) throw new Error('not found');
        return response.text();
      }).then(function (body) {
        renderHeader(selected.meta, site);
        if (selected.html) return body;
        marked.setOptions({ gfm: true, breaks: false });
        return marked.parse(body);
      });
    }).then(function (html) {
      content.innerHTML = html;
      createFigures();
      groupSections();
      arrangeImages();
      return Promise.all([renderBuckets(), renderFootprints(), renderCalendars()]);
    }).then(function () {
      setupBucketViews();
      setupLightbox();
      if (slug === 'review-lon-xon-ve-viec-nuoi-cho-meo' && window.setupReviewArticleEditor) window.setupReviewArticleEditor(content);
      if (!isBoard || slug === 'review-lon-xon-ve-viec-nuoi-cho-meo' || (document.body && document.body.classList.contains('calendar-page'))) buildToc();
      if (document.body && document.body.classList.contains('calendar-page') && document.fonts) {
        return document.fonts.ready.then(scrollToHash);
      }
      scrollToHash();
    }).catch(function () {
      showError(labels[uiLanguage()].unavailable);
    });
})();
