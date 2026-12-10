(function () {
  'use strict';

  var list = document.getElementById('post-list');

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function renderTimeline(timeline) {
    var track = document.getElementById('life-line-track');
    var section = document.getElementById('life-line');
    if (!timeline || !timeline.start || !timeline.end) {
      section.hidden = true;
      return;
    }

    // One cube per year, birth → 2100, like a year-in-pixels grid.
    // The "together" years (met → parted) are filled warm; years still to come
    // are faint ghost cubes; the current year gets a solid marker.
    var yr = function (d) { return Number(d.slice(0, 4)); };
    var startYear = yr(timeline.start.date);
    var endYear = yr(timeline.end.date);
    var metYear = yr(timeline.met.date);
    var partedYear = yr(timeline.parted.date);
    var nowYear = new Date().getFullYear();

    var milestones = {};
    milestones[startYear] = timeline.start;
    milestones[metYear] = timeline.met;
    milestones[partedYear] = timeline.parted;
    milestones[endYear] = timeline.end;

    var cubes = '';
    for (var y = startYear; y <= endYear; y++) {
      var cls = 'year-cube';
      if (y >= metYear && y <= partedYear) cls += ' is-together';
      if (y > nowYear) cls += ' is-future';
      if (y === nowYear) cls += ' is-now';
      var m = milestones[y];
      var title = m ? y + ' · ' + m.symbol : String(y);
      if (y === nowYear && !m) title = y + ' · hiện tại / today';
      cubes += '<span class="' + cls + (m ? ' is-milestone' : '') +
        '" title="' + escapeHtml(title) + '"' +
        (m ? ' data-emoji="' + escapeHtml(m.symbol) + '"' : '') + '></span>';
    }

    var legend = [timeline.start, timeline.met, timeline.parted, timeline.end]
      .map(function (m) {
        return '<span class="life-key">' +
          '<span class="life-emoji" aria-hidden="true">' + escapeHtml(m.symbol) + '</span>' +
          '<time datetime="' + escapeHtml(m.date) + '">' + escapeHtml(m.label) + '</time>' +
        '</span>';
      }).join('');

    track.innerHTML = '<div class="year-grid">' + cubes + '</div>' +
      '<div class="life-legend">' + legend + '</div>';
  }

  function renderSite(site) {
    if (site.brand) {
      document.title = site.brand;
      document.getElementById('brand').innerHTML = escapeHtml(site.brand) +
        (site.brandEn ? '<span class="brand-translation" lang="en">' + escapeHtml(site.brandEn) + '</span>' : '');
    }
    var tagline = escapeHtml(site.tagline || '');
    var link = site.taglineLink;
    if (link && link.text && link.url) {
      tagline = tagline.replace(escapeHtml(link.text),
        '<a href="' + escapeHtml(link.url) + '">' + escapeHtml(link.text) + '</a>');
    }
    document.getElementById('tagline').innerHTML = tagline +
      (site.taglineEn ? '<span class="tagline-translation" lang="en">' + escapeHtml(site.taglineEn) + '</span>' : '');

    var footer = site.footer || {};
    document.getElementById('footer').innerHTML = escapeHtml(footer.text || '') +
      (footer.url ? ' <a href="' + escapeHtml(footer.url) + '">' + escapeHtml(footer.label || '') + '</a>' : '');

    renderTimeline(site.timeline);
  }

  function postUrl(post, language) {
    var href = post.url || ('./post.html?post=' + encodeURIComponent(post.slug));
    var original = post.language === 'en' ? 'en' : 'vi';
    if (language === original) return href;
    var translation = (post.translations || {})[language] || {};
    var url = new URL(href, location.href);
    if (translation.anchor) {
      url.hash = encodeURIComponent(translation.anchor);
    } else {
      url.searchParams.set('lang', language);
    }
    return url.href;
  }

  function renderPosts(posts, memories) {
    if (!posts.length) {
      list.innerHTML = '<p class="post-status">album vẫn đang chờ câu chuyện đầu tiên.<br><span lang="en">The album is waiting for its first story.</span></p>';
      return;
    }

    var rows = posts.map(function (post, index) {
      var soon = post.status !== 'live';
      var original = post.language === 'en' ? 'en' : 'vi';
      var translations = post.translations || {};
      var englishTitle = original === 'en' ? post.title :
        (translations.en && translations.en.title) || post.titleEn;
      var vietnameseTitle = original === 'vi' ? post.title :
        (translations.vi && translations.vi.title) || post.titleVi;
      var status = soon && post.status ? '<span class="row-status">[' + escapeHtml(post.status) + ']</span> ' : '';
      var titles = ['vi', 'en'].map(function (language) {
        var title = language === 'vi' ? vietnameseTitle : englishTitle;
        if (!title) return '';
        var available = language === original || !!translations[language];
        var text = escapeHtml(title);
        if (!soon && available) {
          text = '<a href="' + escapeHtml(postUrl(post, language)) + '">' + text + '</a>';
        }
        return '<div class="row-title' + (language === 'en' ? ' row-title-en' : '') +
          '" lang="' + language + '">' + (language === original ? status : '') +
          (language === 'en' ? '<span class="row-language-label" aria-hidden="true">↳ EN · </span>' : '') +
          text + '</div>';
      }).join('');
      var memory = memories.find(function (item) { return item.post === post.slug; });
      var picture = memory ?
        '<figure class="side-memory memory-' + (memory.side || (index % 2 ? 'right' : 'left')) + ' memory-' + (memory.variation || ((index % 4) + 1)) + '" aria-hidden="true">' +
          '<img src="' + escapeHtml(memory.src) + '" alt="" loading="lazy" />' +
          (memory.caption ? '<figcaption>' + escapeHtml(memory.caption) + '</figcaption>' : '') +
        '</figure>' : '';

      var englishExcerpt = original === 'en' ? post.excerpt :
        (translations.en && translations.en.excerpt) || post.excerptEn;
      var vietnameseExcerpt = original === 'vi' ? post.excerpt :
        (translations.vi && translations.vi.excerpt) || post.excerptVi;
      return '<div class="post-row' + (soon ? ' soon' : '') + '">' +
        titles +
        (vietnameseExcerpt ? '<div class="row-summary" lang="vi">' + escapeHtml(vietnameseExcerpt) + '</div>' : '') +
        (englishExcerpt ? '<div class="row-summary" lang="en">' + escapeHtml(englishExcerpt) + '</div>' : '') +
        picture + '</div>';
    });
    var isSoon = function (post) { return post.status !== 'live'; };
    var published = rows.filter(function (row, index) { return !isSoon(posts[index]); });
    var upcoming = rows.filter(function (row, index) { return isSoon(posts[index]); });
    list.innerHTML = published.join('') + (upcoming.length ?
      '<div class="soon-deck"><div class="soon-deck-label">sắp viết · <span lang="en">coming soon</span></div>' +
      upcoming.join('') + '</div>' : '');
  }

  fetch('./posts.json?_=' + Date.now())
    .then(function (response) {
      if (!response.ok) throw new Error('Không tải được danh sách bài viết');
      return response.json();
    })
    .then(function (data) {
      renderSite(data.site || {});
      renderPosts(data.posts || [], (data.site && data.site.landingImages) || []);
    })
    .catch(function (error) {
      list.innerHTML = '<p class="post-status">Không mở được album — hãy thử lại một chút nha.<br><span lang="en">The album could not load — please try again.</span></p>';
      console.error(error);
    });
})();
