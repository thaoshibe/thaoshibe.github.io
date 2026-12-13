(function () {
  'use strict';

  window.setupLifeCalendarNotes = function (host, data, language) {
    if (window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') return;
    var locale = language === 'en' ? 'en-US' : 'vi-VN';
    var format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    var token;
    var editing = false;
    var form, selectedDay;

    function draftKey(date) { return 'bo-calendar-note:' + date; }
    function draft(date, value) {
      try {
        if (arguments.length === 1) return localStorage.getItem(draftKey(date));
        if (value === null) localStorage.removeItem(draftKey(date));
        else localStorage.setItem(draftKey(date), value);
      } catch (_) {}
      return null;
    }
    function noteFor(date) {
      return (data.notes || []).find(function (note) { return note.date === date; });
    }
    function closeEditor() {
      if (form) form.remove();
      if (selectedDay) selectedDay.classList.remove('is-editing-note');
      form = selectedDay = null;
      window.positionLifeCalendarNotes(host);
    }
    function renderNotes(side, month) {
      side.replaceChildren();
      (data.notes || []).filter(function (note) { return note.date.slice(0, 7) === month; }).forEach(function (note) {
        var p = document.createElement('p');
        p.className = 'calendar-note';
        var link = document.createElement('a');
        link.href = '#day-' + note.date;
        var time = document.createElement('time');
        time.dateTime = note.date;
        time.hidden = true;
        var text = document.createElement('span');
        text.textContent = note[language === 'en' ? 'textEn' : 'textVi'] || note.text || note.textVi || note.textEn || '';
        link.append(time, text);
        p.appendChild(link);
        p.insertAdjacentHTML('beforeend', '<svg class="calendar-note-arrow" viewBox="0 0 60 42" aria-hidden="true"><path d="M46 38C44 20 30 10 10 4M10 4l8 7M10 4l10-2"/></svg>');
        side.appendChild(p);
      });
    }
    function openEditor(day) {
      closeEditor();
      selectedDay = day;
      day.classList.add('is-editing-note');
      var date = day.getAttribute('data-date');
      var original = noteFor(date);
      var savedText = original ? original.textVi || original.text || '' : '';
      var side = day.closest('.calendar-month').querySelector('.calendar-notes');
      form = document.createElement('form');
      form.className = 'calendar-note-editor';
      var label = document.createElement('label');
      label.htmlFor = 'calendar-note-input';
      label.textContent = 'Ghi chú · ' + format.format(new Date(date + 'T00:00:00Z'));
      var input = document.createElement('textarea');
      input.id = 'calendar-note-input';
      input.maxLength = 10000;
      var stored = draft(date);
      input.value = stored === null ? savedText : stored;
      input.placeholder = 'Viết ghi chú tiếng Việt ở đây…';
      var save = document.createElement('button');
      save.type = 'submit';
      save.textContent = 'Lưu';
      var close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Đóng';
      var status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.textContent = stored === null ? '' : 'Đã khôi phục bản nháp chưa lưu.';
      input.addEventListener('input', function () {
        draft(date, input.value);
        status.textContent = 'Chưa lưu · bấm Lưu để ghi vào website.';
      });
      close.addEventListener('click', closeEditor);
      form.append(label, input, save, close, status);
      if (!day.classList.contains('has-photo')) {
        var pasteHint = document.createElement('p');
        pasteHint.textContent = 'Ô trống: dán ảnh bằng ⌘V / Ctrl+V, hoặc chọn ảnh bên dưới.';
        var choose = document.createElement('input');
        choose.type = 'file';
        choose.accept = 'image/*';
        choose.setAttribute('aria-label', 'Chọn ảnh cho ngày ' + date);
        var preview = document.createElement('img');
        preview.className = 'calendar-paste-preview';
        preview.hidden = true;
        preview.alt = 'Ảnh chuẩn bị thêm cho ngày ' + date;
        var savePhoto = document.createElement('button');
        savePhoto.type = 'button';
        savePhoto.textContent = 'Lưu ảnh';
        savePhoto.hidden = true;
        var imageData = null;
        function preparePhoto(file) {
          if (!file || !file.type.startsWith('image/')) return;
          if (file.size > 20000000) { status.textContent = 'Ảnh cần nhỏ hơn 20 MB.'; return; }
          var reader = new FileReader();
          reader.onload = function () {
            if (form !== currentForm) return;
            imageData = reader.result.split(',')[1];
            preview.src = reader.result;
            preview.hidden = savePhoto.hidden = false;
            status.textContent = 'Ảnh chưa lưu · bấm Lưu ảnh để thêm vào ngày này.';
            window.positionLifeCalendarNotes(host);
          };
          reader.onerror = function () { status.textContent = 'Không đọc được ảnh. Vui lòng thử lại.'; };
          reader.readAsDataURL(file);
        }
        choose.addEventListener('change', function () { preparePhoto(choose.files[0]); });
        form.addEventListener('paste', function (event) {
          var item = Array.prototype.find.call(event.clipboardData.items, function (entry) { return entry.type.startsWith('image/'); });
          if (!item) return;
          event.preventDefault();
          preparePhoto(item.getAsFile());
        });
        savePhoto.addEventListener('click', function () {
          if (!imageData || savePhoto.disabled) return;
          savePhoto.disabled = choose.disabled = true;
          status.textContent = 'Đang lưu ảnh…';
          fetch('/api/photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Notes-Token': token },
            body: JSON.stringify({ date: date, image: imageData })
          }).then(function (response) {
            if (!response.ok) throw new Error(response.status === 409 ? 'Ngày này đã có ảnh. Tải lại trang để xem.' : 'Chưa lưu được ảnh. Vui lòng thử lại.');
            return response.json();
          }).then(function (result) {
            data.photos.push(result.photo);
            day.classList.remove('is-empty');
            day.classList.add('has-photo');
            day.querySelectorAll('.calendar-paw, .calendar-sr-only').forEach(function (element) { element.remove(); });
            var link = document.createElement('a');
            link.className = 'calendar-photo';
            link.href = result.photo.src;
            link.setAttribute('aria-label', 'Bơ · ' + date);
            var image = document.createElement('img');
            image.src = result.photo.thumb;
            image.width = result.photo.w;
            image.height = result.photo.h;
            image.alt = 'Bơ · ' + date;
            link.appendChild(image);
            day.prepend(link);
            preview.hidden = savePhoto.hidden = choose.hidden = pasteHint.hidden = true;
            window.positionLifeCalendarNotes(host);
            status.textContent = 'Đã lưu ảnh vào website ✓';
          }).catch(function (error) { status.textContent = error.message; })
            .finally(function () { savePhoto.disabled = choose.disabled = false; });
        });
        form.append(pasteHint, choose, preview, savePhoto);
      }
      var currentForm = form;
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = input.disabled = close.disabled = true;
        status.textContent = 'Đang lưu…';
        var submittedText = input.value;
        fetch('/api/notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Notes-Token': token },
          body: JSON.stringify({ date: date, text: submittedText, previous: savedText })
        }).then(function (response) {
          if (!response.ok) throw new Error(response.status === 409 ? 'Ghi chú đã thay đổi ở nơi khác. Tải lại trang trước khi lưu.' : 'Chưa lưu được. Vui lòng thử lại.');
          return response.json();
        }).then(function (result) {
          data.notes = result.notes;
          savedText = submittedText.trim();
          if (draft(date) === submittedText) draft(date, null);
          var activeForm = form && form.parentElement === side ? form : null;
          renderNotes(side, date.slice(0, 7));
          if (activeForm) side.appendChild(activeForm);
          window.positionLifeCalendarNotes(host);
          if (form === currentForm) status.textContent = 'Đã lưu vào website ✓';
        }).catch(function (error) {
          status.textContent = error.message;
        }).finally(function () {
          save.disabled = input.disabled = close.disabled = false;
        });
      });
      day.closest('.calendar-month').appendChild(form);
      window.positionLifeCalendarNotes(host);
      input.focus({ preventScroll: true });
      form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    fetch('/api/notes', { headers: { 'X-Calendar-Editor': '1' }, cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('Notes editor unavailable');
      return response.json();
    }).then(function (result) {
      if (!host.isConnected) return;
      token = result.token;
      data.notes = result.notes;
      host.querySelectorAll('.calendar-month').forEach(function (month) {
        renderNotes(month.querySelector('.calendar-notes'), month.getAttribute('aria-labelledby').slice(6));
      });
      window.positionLifeCalendarNotes(host);
      var tools = document.createElement('div');
      tools.className = 'calendar-notes-tools';
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = '✎ Viết ghi chú';
      toggle.setAttribute('aria-pressed', 'false');
      var hint = document.createElement('p');
      hint.hidden = true;
      hint.textContent = 'Chọn ngày để viết ghi chú hoặc dán ảnh vào ô trống, rồi bấm Lưu. Chỉ có trên bản localhost.';
      toggle.addEventListener('click', function () {
        editing = !editing;
        host.classList.toggle('is-editing-notes', editing);
        toggle.setAttribute('aria-pressed', String(editing));
        toggle.textContent = editing ? 'Xong ghi chú' : '✎ Viết ghi chú';
        hint.hidden = !editing;
        if (!editing) closeEditor();
      });
      tools.append(toggle, hint);
      host.prepend(tools);
      host.querySelectorAll('.calendar-day:not(.is-outside)').forEach(function (day) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'calendar-edit-day';
        button.textContent = '✎';
        button.setAttribute('aria-label', 'Ghi chú cho ngày ' + day.getAttribute('data-date'));
        day.appendChild(button);
      });
      host.addEventListener('click', function (event) {
        if (!editing) return;
        var day = event.target.closest('.calendar-day:not(.is-outside)');
        if (!day || !host.contains(day)) return;
        event.preventDefault();
        event.stopPropagation();
        openEditor(day);
      }, true);
    }).catch(function () {});
  };
}());
