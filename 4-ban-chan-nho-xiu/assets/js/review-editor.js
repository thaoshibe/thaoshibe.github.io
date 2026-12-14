(function () {
  'use strict';

  function available() {
    return /^(127\.0\.0\.1|localhost)$/.test(window.location.hostname) &&
      new URLSearchParams(window.location.search).get('post') === 'review-lon-xon-ve-viec-nuoi-cho-meo' &&
      document.documentElement.lang === 'vi';
  }

  var session;
  function loadSession() {
    if (!session) session = fetch('/api/review', {
      headers: { 'X-Calendar-Editor': '1' }, cache: 'no-store'
    }).then(function (response) {
      if (!response.ok) throw new Error('Không mở được trình sửa bài.');
      return response.json();
    });
    return session;
  }

  function draft(key, value) {
    try {
      if (arguments.length === 1) return JSON.parse(localStorage.getItem(key));
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function dialog(title) {
    var host = document.createElement('dialog');
    host.className = 'bucket-editor-dialog review-editor-dialog';
    var form = document.createElement('form');
    var heading = document.createElement('h2');
    heading.textContent = title;
    heading.id = 'review-editor-title';
    host.setAttribute('aria-labelledby', heading.id);
    form.appendChild(heading);
    var status = document.createElement('p');
    status.setAttribute('role', 'status');
    var save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Lưu';
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Đóng';
    close.addEventListener('click', function () { host.close(); });
    host.addEventListener('close', function () { host.remove(); });
    host.appendChild(form);
    return {
      form: form, status: status,
      show: function (key, entered, body, token, saved) {
        form.addEventListener('input', function () {
          draft(key, entered());
          status.textContent = 'Chưa lưu · bản nháp được giữ trong trình duyệt.';
        });
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          if (save.disabled) return;
          var submitted = entered();
          draft(key, submitted);
          Array.from(form.elements).forEach(function (input) { input.disabled = true; });
          status.textContent = 'Đang lưu…';
          fetch('/api/review', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Notes-Token': token },
            body: JSON.stringify(body(submitted))
          }).then(function (response) {
            if (!response.ok) throw new Error(response.status === 409 ?
              'Nội dung đã thay đổi ở nơi khác. Tải lại trang trước khi lưu.' :
              'Chưa lưu được. Vui lòng thử lại.');
            return response.json();
          }).then(function (result) {
            draft(key, null);
            saved(result);
            status.textContent = 'Đã lưu vào website ✓';
          }).catch(function (error) { status.textContent = error.message; })
            .finally(function () {
              Array.from(form.elements).forEach(function (input) { input.disabled = false; });
            });
        });
        form.append(save, close, status);
        document.body.appendChild(host);
        host.showModal();
      }
    };
  }

  function textarea(form, title, value, rows) {
    var label = document.createElement('label');
    label.textContent = title;
    var input = document.createElement('textarea');
    input.value = value || '';
    input.rows = rows || 3;
    input.maxLength = 10000;
    label.appendChild(input);
    form.appendChild(label);
    return input;
  }

  function values(item) {
    return {
      textVi: item.textVi || '', date: item.date || '',
      noteVi: item.noteVi || '', scribbleVi: item.scribbleVi || '',
      photos: item.photos.map(function (photo) {
        return { src: photo.src, crop: photo.crop || '50% 50%', note: photo.note || '', top: !!photo.top };
      })
    };
  }

  function openCard(item, folder, token, update) {
    var previous = values(item);
    var key = 'bo-review-card:' + item.n;
    var initial = draft(key) || previous;
    if (!initial.photos || initial.photos.length !== previous.photos.length ||
        initial.photos.some(function (photo, i) { return photo.src !== previous.photos[i].src; })) initial = previous;
    var editor = dialog('Sửa món · ' + item.textVi);
    var inputs = {};
    [['textVi', 'Tên món'], ['date', 'Mốc thời gian (ghi rõ ngày ảnh / ngày mua / thời gian dùng)'],
      ['noteVi', 'Ghi chú hai bên (Enter xuống dòng; dòng trống để tách ý)'], ['scribbleVi', 'Điểm đánh giá cạnh tiêu đề']].forEach(function (field) {
      inputs[field[0]] = textarea(editor.form, field[1], initial[field[0]], field[0] === 'textVi' ? 2 : 3);
    });
    inputs.textVi.required = true;
    var top = initial.photos.findIndex(function (photo) { return photo.top; });
    if (top < 0) {
      top = 0;
      item.photos.forEach(function (photo, i) {
        if (photo.w / photo.h > item.photos[top].w / item.photos[top].h) top = i;
      });
    }
    var photoInputs = item.photos.map(function (photo, index) {
      var section = document.createElement('fieldset');
      section.className = 'review-photo-editor';
      var legend = document.createElement('legend');
      legend.textContent = 'Ảnh ' + (index + 1) + ' · ' + photo.src;
      section.appendChild(legend);
      var image = document.createElement('img');
      image.src = folder + photo.src;
      image.alt = item.textVi;
      section.appendChild(image);
      var primaryLabel = document.createElement('label');
      var primary = document.createElement('input');
      primary.type = 'radio';
      primary.name = 'top-photo';
      primary.checked = index === top;
      primaryLabel.append(primary, document.createTextNode('Ảnh trên cùng'));
      section.appendChild(primaryLabel);
      var position = (initial.photos[index].crop || '50% 50%').split(' ').map(parseFloat);
      var sliders = ['Vị trí ngang', 'Vị trí dọc'].map(function (title, axis) {
        var label = document.createElement('label');
        label.textContent = title;
        var slider = document.createElement('input');
        slider.type = 'range';
        slider.min = 0;
        slider.max = 100;
        slider.step = 1;
        slider.value = Number.isFinite(position[axis]) ? position[axis] : 50;
        label.appendChild(slider);
        section.appendChild(label);
        return slider;
      });
      function crop() { return sliders[0].value + '% ' + sliders[1].value + '%'; }
      function preview() { image.style.objectPosition = crop(); }
      sliders.forEach(function (slider) { slider.addEventListener('input', preview); });
      preview();
      var note = textarea(section, 'Ngày / ghi chú riêng cho ảnh này', initial.photos[index].note, 2);
      editor.form.appendChild(section);
      return function () { return { src: photo.src, crop: crop(), note: note.value, top: primary.checked }; };
    });
    function entered() {
      var result = {};
      Object.keys(inputs).forEach(function (field) { result[field] = inputs[field].value; });
      result.photos = photoInputs.map(function (input) { return input(); });
      return result;
    }
    editor.show(key, entered, function (submitted) {
      return { action: 'item', n: item.n, values: submitted, previous: previous };
    }, token, function (result) {
      previous = values(result.item);
      update(result.item);
    });
  }

  window.setupReviewCardEditor = function (bucket, data, update) {
    if (!available() || bucket.getAttribute('data-src') !== './review-lon-xon-ve-viec-nuoi-cho-meo/products.json') return;
    loadSession().then(function (result) {
      if (!bucket.isConnected) return;
      result.items.forEach(update);
      var buttons = [];
      data.items.forEach(function (item, index) {
        function open() {
          openCard(data.items.find(function (entry) { return entry.n === item.n; }), data.folder, result.token, update);
        }
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'bucket-edit-item';
        button.textContent = '✎ Sửa món';
        button.hidden = true;
        button.addEventListener('click', open);
        bucket.querySelectorAll('.bucket-card')[index].appendChild(button);
        var listButton = button.cloneNode(true);
        listButton.addEventListener('click', open);
        bucket.querySelector('.bucket-list').children[index].appendChild(listButton);
        buttons.push(button, listButton);
      });
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = '✎ Sửa ảnh & ghi chú';
      toggle.setAttribute('aria-pressed', 'false');
      var editing = false;
      toggle.addEventListener('click', function () {
        editing = !editing;
        toggle.setAttribute('aria-pressed', String(editing));
        toggle.textContent = editing ? 'Xong chỉnh sửa' : '✎ Sửa ảnh & ghi chú';
        buttons.forEach(function (button) { button.hidden = !editing; });
      });
      bucket.querySelector('.bucket-switch').appendChild(toggle);
    }).catch(function () {});
  };

  window.setupReviewArticleEditor = function (content) {
    if (!available()) return;
    loadSession().then(function (result) {
      if (!content.isConnected) return;
      var tools = document.createElement('div');
      tools.className = 'review-editor-tools';
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = '✎ Sửa nội dung bài';
      button.title = 'Chỉ trên localhost · sửa chữ ở đây; sửa ảnh, ngày và ghi chú tại từng mục. Bấm Lưu để ghi thay đổi.';
      button.addEventListener('click', function () {
        var editor = dialog('Sửa nội dung bài · Markdown');
        var key = 'bo-review-article';
        var savedDraft = draft(key);
        var input = textarea(editor.form, 'Nội dung bài (giữ các dòng <div class="bucket…"> để giữ nhóm ảnh)', savedDraft == null ? result.markdown : savedDraft, 22);
        input.className = 'review-markdown';
        input.maxLength = 100000;
        input.required = true;
        editor.show(key, function () { return input.value; }, function (submitted) {
          return { action: 'article', markdown: submitted, previous: result.markdown };
        }, result.token, function () { window.location.reload(); });
      });
      tools.appendChild(button);
      content.before(tools);
    }).catch(function () {});
  };
}());
