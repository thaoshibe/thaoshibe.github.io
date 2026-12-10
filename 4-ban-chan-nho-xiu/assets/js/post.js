(function () {
  'use strict';

  var content = document.getElementById('post-content');
  var slug = new URLSearchParams(location.search).get('post');
  var language = 'vi';
  var labels = {
    vi: {
      back: '← về trang chính',
      allPosts: '← tất cả bài viết',
      toc: 'mục lục',
      notFound: 'Không tìm thấy bài viết.',
      unavailable: 'Bài viết này chưa có nội dung.',
      views: 'Chế độ xem',
      photos: 'Ảnh',
      list: 'Danh sách',
      map: 'Bản đồ',
      notYet: 'chưa kịp…',
      mapError: 'Không tải được bản đồ.'
    },
    en: {
      back: '← home',
      allPosts: '← all stories',
      toc: 'contents',
      notFound: 'Story not found.',
      unavailable: 'This story is not available yet.',
      views: 'Views',
      photos: 'Photos',
      list: 'List',
      map: 'Map',
      notYet: 'not yet…',
      mapError: 'Could not load the map.'
    }
  };

  function showError(message) {
    content.innerHTML = '<div class="post-status">' + message + ' <a href="./index.html">' + labels[language].back + '</a></div>';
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
    var requested = new URLSearchParams(location.search).get('lang');
    language = !inlineVersions && available.indexOf(requested) > -1 ? requested : defaultLanguage;
    document.documentElement.lang = language;
    var back = document.getElementById('post-back');
    back.textContent = labels[language].back + ' · ' + (site.brand || '4 bàn chân nhỏ xíu');

    return {
      meta: Object.assign({}, meta, translations[language] || {}),
      path: './posts/' + slug + (language === defaultLanguage ? '' : '.' + language) + '.md'
    };
  }

  function renderHeader(meta, site) {
    if (!meta.title) return;
    document.getElementById('post-emoji').textContent = meta.emoji || '';
    document.getElementById('post-title').textContent = meta.title;
    document.title = meta.title + ' · ' + (site.brand || '4 bàn chân nhỏ xíu');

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
      if (isItem && !heading.classList.contains('is-todo')) item.classList.add('is-done');
      var link = document.createElement('a');
      link.href = '#' + heading.id;
      link.textContent = text;
      item.appendChild(link);
      list.appendChild(item);
    });

    toc.innerHTML = '<div class="toc-head"><span class="toc-title"></span><span class="toc-meta"></span></div>';
    toc.querySelector('.toc-title').textContent = labels[language].toc;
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
    back.textContent = labels[language].allPosts;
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
      meta.textContent = Math.round(max > 0 ? Math.min(1, window.scrollY / max) * 100 : 100) + '%';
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

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function bucketCardHtml(item, folder) {
    var text = escapeHtml(item.text);
    var photos = item.photos || [];
    var media = photos.length
      ? '<div class="bucket-photos">' + photos.map(function (photo) {
          var src = escapeHtml(folder + photo.src);
          var crop = photo.crop ? ' style="object-position:' + escapeHtml(photo.crop) + '"' : '';
          return '<div class="polaroid"><a href="' + src + '" target="_blank" rel="noopener">' +
            '<img src="' + src + '" width="' + photo.w + '" height="' + photo.h + '" alt="' + text + '"' + crop + ' loading="lazy" /></a>' +
            '<span class="polaroid-note">' + escapeHtml(photo.note || item.date) + '</span></div>';
        }).join('') + '</div>'
      : '<div class="bucket-photo"><span class="bucket-empty">' + labels[language].notYet + '</span></div>';
    return '<div class="bucket-card' + (item.done ? '' : ' is-todo') + '">' + media +
      '<div class="bucket-caption"><span class="bucket-num">' + item.n + '.</span> <span class="bucket-text">' + text + '</span></div>' +
      (item.note ? '<p class="bucket-note">' + escapeHtml(item.note) + '</p>' : '') + '</div>';
  }

  function renderBuckets() {
    var buckets = Array.prototype.slice.call(content.querySelectorAll('.bucket[data-src]'));
    return Promise.all(buckets.map(function (bucket) {
      var src = bucket.getAttribute('data-src');
      return fetch(src + cacheBust).then(function (response) {
        if (!response.ok) throw new Error('bucket not found');
        return response.json();
      }).then(function (data) {
        var folder = data.folder || '';
        var items = data.items || [];
        bucket.setAttribute('data-view', bucket.getAttribute('data-view') || 'images');
        bucket.innerHTML =
          '<div class="bucket-switch" role="group" aria-label="' + labels[language].views + '">' +
          '<button type="button" data-bucket-view="images" aria-pressed="true">' + labels[language].photos + '</button>' +
          '<button type="button" data-bucket-view="list" aria-pressed="false">' + labels[language].list + '</button>' +
          '<button type="button" data-bucket-view="map" aria-pressed="false">' + labels[language].map + '</button></div>' +
          '<div class="bucket-grid">' + items.map(function (item) { return bucketCardHtml(item, folder); }).join('') + '</div>' +
          '<ol class="bucket-list">' + items.map(function (item) {
            var text = escapeHtml(item.text);
            return '<li value="' + item.n + '">' + (item.done ? '<s>' + text + '</s>' : text) + '</li>';
          }).join('') + '</ol>' +
          '<div class="bucket-map"></div>';
        bucket.bucketData = { folder: folder, items: items };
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

  function showBucketMap(bucket) {
    var data = bucket.bucketData;
    var container = bucket.querySelector('.bucket-map');
    if (!data || !container) return;
    if (bucket.bucketMap) { bucket.bucketMap.invalidateSize(); return; }
    loadLeaflet().then(function () {
      var L = window.L;
      var map = L.map(container, { scrollWheelZoom: false });
      bucket.bucketMap = map;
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
          var src = escapeHtml(data.folder + photo.src);
          var crop = photo.crop ? ' style="object-position:' + escapeHtml(photo.crop) + '"' : '';
          var marker = L.marker([photo.lat, photo.lng], { thumb: src, icon: pinIcon(src) });
          marker.bindPopup(
            '<div class="map-popup"><div class="polaroid"><img src="' + src + '" alt="' + escapeHtml(item.text) + '"' + crop + ' />' +
            '<span class="polaroid-note">' + escapeHtml(photo.note || item.date) + '</span></div>' +
            '<div class="map-popup-text"><span class="bucket-num">' + item.n + '.</span> ' + escapeHtml(item.text) + '</div></div>',
            { maxWidth: 240, minWidth: 200 }
          );
          group.addLayer(marker);
          bounds.push([photo.lat, photo.lng]);
        });
      });
      map.addLayer(group);
      if (bounds.length) map.fitBounds(bounds, { padding: [40, 40] });
      else map.setView([39, -98], 3);
    }).catch(function () {
      container.textContent = labels[language].mapError;
    });
  }

  function setupBucketViews() {
    content.querySelectorAll('.bucket').forEach(function (bucket) {
      var buttons = bucket.querySelectorAll('[data-bucket-view]');
      buttons.forEach(function (button) {
        button.addEventListener('click', function () {
          var view = button.getAttribute('data-bucket-view');
          bucket.setAttribute('data-view', view);
          if (view === 'map') showBucketMap(bucket);
          buttons.forEach(function (other) {
            other.setAttribute('aria-pressed', String(other === button));
          });
        });
      });
    });
  }

  function scrollToHash() {
    if (!location.hash) return;
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (error) { return; }
    var target = document.getElementById(id);
    if (target) target.scrollIntoView({ block: 'start' });
  }

  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    showError(labels[language].notFound);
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
      }).then(function (markdown) {
        renderHeader(selected.meta, site);
        return markdown;
      });
    }).then(function (markdown) {
      marked.setOptions({ gfm: true, breaks: false });
      content.innerHTML = marked.parse(markdown);
      createFigures();
      groupSections();
      arrangeImages();
      return renderBuckets();
    }).then(function () {
      setupBucketViews();
      buildToc();
      scrollToHash();
    }).catch(function () {
      showError(labels[language].unavailable);
    });
})();
