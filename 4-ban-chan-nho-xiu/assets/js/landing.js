(function () {
  'use strict';

  var list = document.getElementById('post-list');
  // The postcard layout for pinned stories is switched off for now; pinned
  // stories still lead the top row, but as ordinary stamps. Set to true to restore.
  var SHOW_POSTCARD = false;
  var text = {
    vi: {
      loading: 'đang tải…',
      today: 'hiện tại',
      empty: 'album vẫn đang chờ câu chuyện đầu tiên.',
      drafts: 'Bản thảo:',
      special: 'Phụ san:',
      failed: 'Không mở được album — hãy thử lại một chút nha.'
    },
    en: {
      loading: 'loading…',
      today: 'today',
      empty: 'The album is waiting for its first story.',
      drafts: 'Drafts:',
      special: 'Supplement:',
      failed: 'The album could not load — please try again.'
    }
  };

  // The language picked in the Theme/Language switch (theme.js); Vietnamese by default.
  function currentLanguage() {
    var root = document.documentElement;
    return root && root.dataset && root.dataset.lang === 'en' ? 'en' : 'vi';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function renderTimeline(timeline) {
    var track = document.getElementById('life-line-track');
    var section = document.getElementById('life-line');
    if (!track || !section) return;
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
      if (y === nowYear && !m) title = y + ' · ' + text[currentLanguage()].today;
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
    var english = currentLanguage() === 'en';
    var brand = (english && site.brandEn) || site.brand;
    if (brand) {
      document.title = brand;
      document.getElementById('brand').textContent = brand;
    }
    var tagline = escapeHtml((english && site.taglineEn) || site.tagline || '');
    var link = site.taglineLink;
    var linkText = link && ((english && link.textEn) || link.text);
    if (linkText && link.url) {
      tagline = tagline.replace(escapeHtml(linkText),
        '<a href="' + escapeHtml(link.url) + '">' + escapeHtml(linkText) + '</a>');
    }
    document.getElementById('tagline').innerHTML = tagline;

    var footer = site.footer || {};
    // Background photo credits (day and night); a single photoCredit still works.
    var credits = footer.photoCredits || (footer.photoCredit ? [footer.photoCredit] : []);
    document.getElementById('footer').innerHTML = escapeHtml(footer.text || '') +
      (footer.url ? ' <a href="' + escapeHtml(footer.url) + '">' + escapeHtml(footer.label || '') + '</a>' : '') +
      credits.filter(function (credit) { return credit && credit.url; }).map(function (credit) {
        return ' · ' + escapeHtml((!english && credit.textVi) || credit.text || '') +
          ' <a href="' + escapeHtml(credit.url) + '">' + escapeHtml(credit.label || '') + '</a>';
      }).join('');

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
    var language = currentLanguage();
    // Special posts are listed together below the stamps.
    var specials = posts.filter(function (post) { return post.special && post.status === 'live'; }).map(function (post) {
      var note = language === 'vi' ? post.special.noteVi : post.special.noteEn;
      return '<li><a href="./post.html?post=' +
        encodeURIComponent(post.slug) + '">' + escapeHtml(post.special[language] || post.special.en) +
        (note ? '<br>' + escapeHtml(note) : '') + '</a></li>';
    }).join('');
    if (specials) specials = '<div class="special-line"><p><strong>' + text[language].special + '</strong></p><ul>' + specials + '</ul></div>';
    posts = posts.filter(function (post) { return !post.special || post.status !== 'live'; });
    var other = language === 'en' ? 'vi' : 'en';
    if (!posts.length) {
      list.innerHTML = '<p class="post-status">' + text[language].empty + '</p>';
      return;
    }

    var rows = posts.map(function (post) {
      var soon = post.status !== 'live';
      var original = post.language === 'en' ? 'en' : 'vi';
      var translations = post.translations || {};
      var englishTitle = original === 'en' ? post.title :
        (translations.en && translations.en.title) || post.titleEn;
      var vietnameseTitle = original === 'vi' ? post.title :
        (translations.vi && translations.vi.title) || post.titleVi;
      var status = soon && post.status ? '<span class="row-status">[' + escapeHtml(post.status) + ']</span> ' : '';
      // Show the title in the chosen language, falling back to the other one.
      var titleIn = { vi: vietnameseTitle, en: englishTitle };
      var titleLanguage = titleIn[language] ? language : other;
      // Open the chosen language's version when it exists, else the original.
      var readLanguage = language === original || translations[language] ? language : original;
      var titleHtml = escapeHtml(titleIn[titleLanguage] || '');
      if (soon && !post.pinned) {
        var draftLabel = post.special && (post.special[language] || post.special.en);
        if (draftLabel) {
          titleHtml = escapeHtml(draftLabel);
          titleLanguage = post.special[language] ? language : 'en';
        }
        if (post.draftLink && titleHtml) {
          titleHtml = '<a href="' + escapeHtml(postUrl(post, readLanguage)) + '">' + titleHtml + '</a>';
        }
        return '<li lang="' + titleLanguage + '">' + titleHtml + '</li>';
      }
      if (!soon && titleHtml) {
        titleHtml = '<a class="card-link" href="' + escapeHtml(postUrl(post, readLanguage)) + '">' + titleHtml + '</a>';
      }
      // published stamps show their date (e.g. "Aug 2022") under the title; the postcard has its own
      var dateHtml = !soon && post.dateLabel && !(SHOW_POSTCARD && post.pinned) ?
        '<span class="row-date">' + escapeHtml(post.dateLabel) + '</span>' : '';
      var titles = titleHtml ? '<div class="row-title" lang="' + titleLanguage + '">' + status + titleHtml + dateHtml + '</div>' : '';
      var memory = memories.find(function (item) { return item.post === post.slug; });
      // Every story is a polaroid on the wall: its own cover photo (from inside
      // the post), else a landing photo, else a blank polaroid with its emoji.
      // Coming-soon stories always stay blank with the same 🐾.
      var cover = soon ? '' : post.cover || (memory && memory.src);
      var picture = '<div class="card-photo' + (cover ? '' : ' is-blank') + '" aria-hidden="true">' +
        (cover ? '<img src="' + escapeHtml(cover) + '" alt="" loading="lazy"' +
          (post.coverCrop ? ' style="object-position:' + escapeHtml(post.coverCrop) + '"' : '') + ' />' :
          '<span>' + escapeHtml(soon ? '🐾' : post.emoji || '🐾') + '</span>') +
        '</div>';

      var englishExcerpt = original === 'en' ? post.excerpt :
        (translations.en && translations.en.excerpt) || post.excerptEn;
      var vietnameseExcerpt = original === 'vi' ? post.excerpt :
        (translations.vi && translations.vi.excerpt) || post.excerptVi;
      var excerptIn = { vi: vietnameseExcerpt, en: englishExcerpt };
      var excerptLanguage = excerptIn[language] ? language : other;
      var summaries = excerptIn[excerptLanguage] ?
        '<div class="row-summary" lang="' + excerptLanguage + '">' + escapeHtml(excerptIn[excerptLanguage]) + '</div>' : '';
      var asPostcard = SHOW_POSTCARD && post.pinned;
      // a hand-drawn arrow: down-left onto a stamp, or rightwards onto the postcard's stamp
      var arrow = asPostcard ? 'M4 8C18 28 38 32 54 20M54 20l-9-1M54 20l-3 8' : 'M46 4C44 22 30 32 10 36M10 36l8-7M10 36l10 2';
      var scribble = post.scribble ? '<span class="scribble" aria-hidden="true">' + escapeHtml(post.scribble) +
        '<svg viewBox="0 0 60 42"><path d="' + arrow + '"/></svg></span>' : '';

      // The pinned story is a postcard with its cover as an overlapping stamp;
      // every other story is a perforated stamp in the collection.
      if (asPostcard) {
        return '<div class="post-row postcard-row' + (soon ? ' soon' : '') + '">' +
          '<div class="postcard">' +
            '<div class="pc-kicker" aria-hidden="true">postcard</div>' +
            '<div class="pc-left">' + titles + summaries +
              (post.dateLabel ? '<div class="pc-from">' + escapeHtml(post.dateLabel) + '</div>' : '') + '</div>' +
            '<div class="pc-right">' +
              '<span class="pc-postmark" aria-hidden="true">' + escapeHtml(post.emoji || '🐾') + '</span>' +
              (post.postcardNote ? '<p class="pc-note">' + escapeHtml(post.postcardNote) + '</p>' : '') +
            '</div>' +
          '</div>' +
          '<div class="stamp pc-stamp">' + picture + '</div>' + scribble +
        '</div>';
      }
      return '<div class="post-row' + (soon ? ' soon' : '') + '">' +
        '<div class="stamp">' + titles + summaries + picture + '</div>' + scribble + '</div>';
    });
    // The top row holds published (and pinned) stories, oldest first by date;
    // undated ones keep their posts.json order after the dated ones.
    var isSoon = function (post) { return post.status !== 'live' && !post.pinned; };
    var byDate = function (a, b) {
      var dateA = posts[a].date || '9999';
      var dateB = posts[b].date || '9999';
      return dateA < dateB ? -1 : dateA > dateB ? 1 : a - b;
    };
    var published = posts.map(function (post, index) { return index; })
      .filter(function (index) { return !isSoon(posts[index]); })
      .sort(byDate)
      .map(function (index) { return rows[index]; });
    var upcoming = rows.filter(function (row, index) { return isSoon(posts[index]); });
    var drafts = upcoming.length ?
      '<div class="soon-deck"><p><strong>' + text[language].drafts + '</strong></p><ul>' +
      upcoming.join('') + '</ul></div>' : '';
    list.innerHTML = published.join('') + (specials || drafts ?
      '<div class="post-extras">' + specials + drafts + '</div>' : '');
  }

  var loaded;
  function render() {
    if (!loaded) return;
    renderSite(loaded.site || {});
    renderPosts(loaded.posts || [], (loaded.site && loaded.site.landingImages) || []);
  }

  if (document.addEventListener) document.addEventListener('sitelanguagechange', render);
  list.innerHTML = '<p class="post-status">' + text[currentLanguage()].loading + '</p>';

  fetch('./posts.json?_=' + Date.now())
    .then(function (response) {
      if (!response.ok) throw new Error('Không tải được danh sách bài viết');
      return response.json();
    })
    .then(function (data) {
      loaded = data;
      render();
    })
    .catch(function (error) {
      list.innerHTML = '<p class="post-status">' + text[currentLanguage()].failed + '</p>';
      console.error(error);
    });
})();
