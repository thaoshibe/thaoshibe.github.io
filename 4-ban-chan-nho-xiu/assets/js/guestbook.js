(function () {
  'use strict';

  var form = document.getElementById('guestbook-form');
  var input = document.getElementById('guestbook-message');
  var wall = document.getElementById('guestbook-notes');
  if (!form || !input || !wall) return;
  var attachButton = document.getElementById('guestbook-attach');
  var fileInput = document.getElementById('guestbook-files');
  var preview = document.getElementById('guestbook-attachments');
  var status = document.getElementById('guestbook-status');
  var endpoint = form.dataset && form.dataset.scriptUrl;
  var uploadReady = false;
  var attachments = [];
  var busy = false;
  var pendingId = null;
  var statusKey = '';
  var photoQueue = Promise.resolve();
  var notes = [];
  var copy = {
    vi: { placeholder: 'Bạn đang nghĩ gì?', attachHint: 'Tối đa 3 ảnh', empty: 'Bạn viết một lời nhắn trước nhé.', notes: 'Những lời nhắn đã được chọn đăng', invitation: 'Lời nhắn của bạn có thể ở đây 💌' },
    en: { placeholder: 'What’s on your mind?', attachHint: 'Up to 3 photos', empty: 'Please write a message first.', notes: 'Selected notes from visitors', invitation: 'Your note could be here 💌' }
  };
  var uploadCopy = {
    vi: {
      preparing: 'Đang chuẩn bị ảnh…', sending: 'Đang gửi lời nhắn và ảnh…',
      sent: 'Đã gửi! Cảm ơn bạn nhé 🐾',
      unconfirmed: 'Chưa xác nhận được lời nhắn đã tới. Bản nháp vẫn còn đây; bạn có thể gửi lại mà không bị trùng nhé.',
      failed: 'Chưa lưu được lời nhắn và ảnh. Bản nháp vẫn còn đây, bạn thử gửi lại nhé.',
      limit: 'Mỗi lời nhắn tối đa 3 ảnh nhé.',
      image: 'Bạn chọn ảnh JPG, PNG hoặc WebP đọc được, tối đa 10 MB mỗi ảnh nhé.',
      remove: 'Xóa ảnh: ', daily: 'Hộp thư đã đạt giới hạn hôm nay. Bạn giữ bản nháp và thử lại ngày mai nhé.'
    },
    en: {
      preparing: 'Preparing photos…', sending: 'Sending your message and photos…',
      sent: 'Sent! Thank you 🐾',
      unconfirmed: 'Delivery could not be confirmed. Your draft is still here; retrying will not create a duplicate.',
      failed: 'Your message and photos could not be saved. Your draft is still here; please try again.',
      limit: 'Up to 3 photos per message.',
      image: 'Please choose a readable JPG, PNG, or WebP photo, up to 10 MB each.',
      remove: 'Remove photo: ', daily: 'The inbox has reached today’s limit. Please keep your draft and try again tomorrow.'
    }
  };

  function language() {
    return document.documentElement.dataset.lang === 'en' ? 'en' : 'vi';
  }

  function resizeInput() {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }

  function render() {
    var lang = language();
    input.placeholder = copy[lang].placeholder;
    if (attachButton) attachButton.title = copy[lang].attachHint;
    input.setCustomValidity('');
    resizeInput();
    wall.setAttribute('aria-label', copy[lang].notes);
    wall.replaceChildren();
    var textColumn = document.createElement('li');
    textColumn.className = 'guestbook-text-column';
    var textNotes = document.createElement('ul');
    textNotes.className = 'guestbook-text-notes';
    textColumn.appendChild(textNotes);
    notes.forEach(function (note) {
      var card = document.createElement('li');
      card.className = 'guestbook-note stamp';
      var message = document.createElement('p');
      message.textContent = note.text;
      card.appendChild(message);
      var hasImage = typeof note.image === 'string' && /^\.\/guestbook\/[a-z0-9][a-z0-9_-]*\.(?:jpe?g|png|webp)$/i.test(note.image);
      if (hasImage) {
        var image = document.createElement('img');
        image.src = note.image;
        image.alt = typeof note.imageAlt === 'string' ? note.imageAlt : '';
        image.loading = 'lazy';
        image.decoding = 'async';
        card.appendChild(image);
      }
      if (typeof note.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(note.date)) {
        var date = new Date(note.date + 'T12:00:00');
        if (!isNaN(date.getTime())) {
          var time = document.createElement('time');
          time.dateTime = note.date;
          time.textContent = date.toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN', {
            day: 'numeric', month: 'short', year: 'numeric'
          });
          card.appendChild(time);
        }
      }
      (hasImage ? wall : textNotes).appendChild(card);
    });
    if (notes.length) {
      var invitation = document.createElement('li');
      invitation.className = 'guestbook-note guestbook-prompt stamp';
      var prompt = document.createElement('p');
      prompt.textContent = copy[lang].invitation;
      invitation.appendChild(prompt);
      textNotes.appendChild(invitation);
      wall.appendChild(textColumn);
    }
    wall.hidden = notes.length === 0;
    renderAttachments();
    if (status) status.textContent = statusKey ? uploadCopy[lang][statusKey] : '';
  }

  input.addEventListener('input', function () {
    input.setCustomValidity('');
    pendingId = null;
    if (!busy) showStatus('');
    resizeInput();
  });
  form.addEventListener('submit', function (event) {
    var message = input.value.trim();
    if (uploadReady) {
      event.preventDefault();
      if (busy) return;
    }
    if (!message && !(uploadReady && attachments.length)) {
      event.preventDefault();
      input.setCustomValidity(copy[language()].empty);
      input.reportValidity();
      return;
    }
    input.setCustomValidity('');
    input.value = message;
    resizeInput();
    if (uploadReady) sendMessage(message);
  });

  function showStatus(key) {
    statusKey = key;
    if (status) status.textContent = key ? uploadCopy[language()][key] : '';
  }

  function renderAttachments() {
    if (!preview) return;
    preview.replaceChildren();
    preview.hidden = attachments.length === 0;
    attachments.forEach(function (photo, index) {
      var item = document.createElement('li');
      item.className = 'guestbook-attachment';
      var image = document.createElement('img');
      image.src = 'data:image/jpeg;base64,' + photo.base64;
      image.alt = photo.name;
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.disabled = busy;
      remove.setAttribute('aria-label', uploadCopy[language()].remove + photo.name);
      remove.addEventListener('click', function () {
        attachments.splice(index, 1);
        pendingId = null;
        input.focus();
        renderAttachments();
        showStatus('');
      });
      item.appendChild(image);
      item.appendChild(remove);
      preview.appendChild(item);
    });
  }

  function setBusy(value, sending) {
    busy = value;
    input.readOnly = !!sending;
    form.setAttribute('aria-busy', String(value));
    if (attachButton) attachButton.disabled = value;
    if (fileInput) fileInput.disabled = value;
    form.querySelector('button[type="submit"]').disabled = value;
    renderAttachments();
  }

  function jsonp(parameters) {
    return new Promise(function (resolve, reject) {
      var callback = 'guestbook_' + crypto.randomUUID().replace(/-/g, '');
      var script = document.createElement('script');
      var url = new URL(endpoint);
      Object.keys(parameters).forEach(function (key) { url.searchParams.set(key, parameters[key]); });
      url.searchParams.set('callback', callback);
      url.searchParams.set('_', String(Date.now()));
      var timer = setTimeout(function () { finish(new Error('timeout')); }, 10000);
      function finish(error, result) {
        clearTimeout(timer);
        delete window[callback];
        script.remove();
        if (error) reject(error);
        else resolve(result);
      }
      window[callback] = function (result) { finish(null, result); };
      script.onerror = function () { finish(new Error('connection')); };
      script.src = url.href;
      document.head.appendChild(script);
    });
  }

  async function preparePhoto(file) {
    if (!/^image\/(?:jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) throw new Error('image');
    var url = URL.createObjectURL(file);
    try {
      var image = await new Promise(function (resolve, reject) {
        var image = new Image();
        image.onload = function () { resolve(image); };
        image.onerror = function () { reject(new Error('image')); };
        image.src = url;
      });
      var scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      var context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      var base64;
      var bytes;
      for (var quality of [0.82, 0.65, 0.45]) {
        base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        bytes = base64.length * 3 / 4 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
        if (bytes <= 1024 * 1024) break;
      }
      if (!base64 || bytes > 1024 * 1024) throw new Error('image');
      return { name: (file.name || 'photo').replace(/\.[^.]+$/, '').slice(0, 110) + '.jpg', type: 'image/jpeg', base64: base64 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function addPhotos(files) {
    if (busy || !uploadReady || !files.length) return;
    var selected = Array.from(files);
    var tooMany = selected.length + attachments.length > 3;
    selected = selected.slice(0, 3 - attachments.length);
    if (!selected.length) { showStatus('limit'); return; }
    setBusy(true, false);
    showStatus('preparing');
    var failed = false;
    try {
      for (var file of selected) {
        try {
          attachments.push(await preparePhoto(file));
          pendingId = null;
        } catch (error) { failed = true; }
      }
      input.setCustomValidity('');
    } finally {
      setBusy(false, false);
      fileInput.value = '';
      input.focus();
      showStatus(failed ? 'image' : tooMany ? 'limit' : '');
    }
  }

  function queuePhotos(files) {
    if (!uploadReady || input.readOnly) return;
    var selected = Array.from(files);
    photoQueue = photoQueue.then(function () { return addPhotos(selected); });
  }

  async function sendMessage(message) {
    pendingId = pendingId || crypto.randomUUID();
    var id = pendingId;
    var controller = new AbortController();
    setBusy(true, true);
    showStatus('sending');
    var timer = setTimeout(function () { controller.abort(); }, 60000);
    try {
      // An opaque POST response is not a delivery confirmation.
      try {
        await fetch(endpoint, {
          method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          signal: controller.signal,
          body: JSON.stringify({ kind: 'pet_guestbook', id: id, message: message, attachments: attachments })
        });
      } catch (error) {}
      var deadline = Date.now() + 45000;
      var receipt;
      while (Date.now() < deadline) {
        try { receipt = await jsonp({ guestbook: 'receipt', id: id }); } catch (error) { receipt = null; }
        if (receipt && receipt.id === id && typeof receipt.ok === 'boolean') break;
        await new Promise(function (resolve) { setTimeout(resolve, 1500); });
      }
      if (!receipt || receipt.id !== id || typeof receipt.ok !== 'boolean') {
        showStatus('unconfirmed');
      } else if (!receipt.ok || receipt.imageCount !== attachments.length) {
        showStatus(receipt.error === 'daily_limit' ? 'daily' : 'failed');
      } else {
        input.value = '';
        attachments = [];
        pendingId = null;
        resizeInput();
        showStatus('sent');
      }
    } catch (error) {
      showStatus('unconfirmed');
    } finally {
      clearTimeout(timer);
      controller.abort();
      setBusy(false, false);
      input.focus();
    }
  }

  if (endpoint && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint) &&
      attachButton && fileInput && preview && status) {
    attachButton.hidden = false;
    attachButton.disabled = true;
    attachButton.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () { queuePhotos(fileInput.files); });
    input.addEventListener('paste', function (event) {
      if (!uploadReady) return;
      var items = event.clipboardData && Array.from(event.clipboardData.items);
      var files = (items || []).filter(function (item) { return item.kind === 'file'; })
        .map(function (item) { return item.getAsFile(); }).filter(Boolean);
      if (!files.length) return;
      event.preventDefault();
      queuePhotos(files);
    });
    jsonp({ guestbook: 'ping' }).then(function (result) {
      if (!result || !result.ok || result.service !== 'pet-guestbook' || result.version !== 1) return;
      uploadReady = true;
      input.required = false;
      input.maxLength = 10000;
      attachButton.disabled = false;
    }).catch(function () {});
  } else if (attachButton) {
    attachButton.hidden = true;
  }
  if (typeof ResizeObserver !== 'undefined') {
    var previousWidth;
    new ResizeObserver(function (entries) {
      var width = entries[0].contentRect.width;
      if (width !== previousWidth) {
        previousWidth = width;
        requestAnimationFrame(resizeInput);
      }
    }).observe(form);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', resizeInput);
  }
  if (document.fonts) document.fonts.ready.then(resizeInput);
  document.addEventListener('sitelanguagechange', render);
  render();
  fetch('./guestbook/notes.json', { cache: 'no-cache' })
    .then(function (response) {
      if (!response.ok) throw new Error('Notes unavailable');
      return response.json();
    })
    .then(function (data) {
      notes = (Array.isArray(data.notes) ? data.notes : []).filter(function (note) {
        return note && typeof note.text === 'string' && note.text.trim();
      });
      render();
    })
    .catch(function () {});
})();
