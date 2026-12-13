(function () {
  'use strict';

  window.setupBucketEditor = function (bucket, data, language, update) {
    if (language !== 'vi' || !/^(127\.0\.0\.1|localhost)$/.test(window.location.hostname) ||
        bucket.getAttribute('data-src') !== './39-42-dieu-hai-chi-em-cung-lam/bo_bucket.json' ||
        document.documentElement.lang !== 'vi') return;
    var fields = { textVi: 'Nội dung điều muốn làm', scribbleVi: 'Ghi chú viết tay có mũi tên', noteVi: 'Ghi chú dưới ảnh' };
    function values(item) {
      var result = {};
      Object.keys(fields).forEach(function (field) { result[field] = item[field] || ''; });
      return result;
    }
    function key(number) { return 'bo-bucket-vi:' + number; }
    function store(number, value) {
      try {
        if (value === null) localStorage.removeItem(key(number));
        else localStorage.setItem(key(number), JSON.stringify(value));
      } catch (_) {}
    }
    function open(item, token) {
      var previous = values(item);
      var initial = previous;
      try { initial = JSON.parse(localStorage.getItem(key(item.n))) || previous; } catch (_) {}
      var dialog = document.createElement('dialog');
      dialog.className = 'bucket-editor-dialog';
      var form = document.createElement('form');
      var title = document.createElement('h2');
      title.textContent = 'Sửa tiếng Việt · Điều ' + item.n;
      title.id = 'bucket-editor-title';
      dialog.setAttribute('aria-labelledby', title.id);
      form.appendChild(title);
      var inputs = {};
      Object.keys(fields).forEach(function (field) {
        var label = document.createElement('label');
        label.textContent = fields[field];
        var input = document.createElement('textarea');
        input.value = initial[field] || '';
        input.maxLength = 10000;
        input.required = field === 'textVi';
        input.rows = field === 'textVi' ? 2 : 4;
        label.appendChild(input);
        form.appendChild(label);
        inputs[field] = input;
      });
      var status = document.createElement('p');
      status.setAttribute('role', 'status');
      var save = document.createElement('button');
      save.type = 'submit';
      save.textContent = 'Lưu tiếng Việt';
      var close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Đóng';
      function entered() {
        var result = {};
        Object.keys(fields).forEach(function (field) { result[field] = inputs[field].value; });
        return result;
      }
      form.addEventListener('input', function () {
        store(item.n, entered());
        status.textContent = 'Chưa lưu · bản nháp được giữ trong trình duyệt.';
      });
      close.addEventListener('click', function () { dialog.close(); });
      dialog.addEventListener('close', function () { dialog.remove(); });
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (save.disabled) return;
        var submitted = entered();
        save.disabled = close.disabled = true;
        Object.values(inputs).forEach(function (input) { input.disabled = true; });
        status.textContent = 'Đang lưu…';
        fetch('/api/bucket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Notes-Token': token },
          body: JSON.stringify({ n: item.n, values: submitted, previous: previous })
        }).then(function (response) {
          if (!response.ok) throw new Error(response.status === 409 ?
            'Nội dung đã thay đổi ở nơi khác. Tải lại trang trước khi lưu.' : 'Chưa lưu được. Vui lòng thử lại.');
          return response.json();
        }).then(function (result) {
          update(result.item);
          previous = values(result.item);
          store(item.n, null);
          status.textContent = 'Đã lưu tiếng Việt vào website ✓';
        }).catch(function (error) { status.textContent = error.message; })
          .finally(function () {
            save.disabled = close.disabled = false;
            Object.values(inputs).forEach(function (input) { input.disabled = false; });
          });
      });
      form.append(save, close, status);
      dialog.appendChild(form);
      document.body.appendChild(dialog);
      dialog.showModal();
    }
    fetch('/api/bucket', { headers: { 'X-Calendar-Editor': '1' }, cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('Editor unavailable');
      return response.json();
    }).then(function (result) {
      if (!bucket.isConnected) return;
      result.items.forEach(update);
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = '✎ Sửa tiếng Việt';
      toggle.setAttribute('aria-pressed', 'false');
      var editing = false;
      var buttons = [];
      data.items.forEach(function (item, index) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'bucket-edit-item';
        button.textContent = '✎ Sửa điều ' + item.n;
        button.hidden = true;
        button.addEventListener('click', function () {
          open(data.items.find(function (entry) { return entry.n === item.n; }), result.token);
        });
        bucket.querySelectorAll('.bucket-card')[index].appendChild(button);
        var listButton = button.cloneNode(true);
        listButton.addEventListener('click', function () {
          open(data.items.find(function (entry) { return entry.n === item.n; }), result.token);
        });
        bucket.querySelector('.bucket-list').children[index].appendChild(listButton);
        buttons.push(button, listButton);
      });
      toggle.addEventListener('click', function () {
        editing = !editing;
        toggle.setAttribute('aria-pressed', String(editing));
        toggle.textContent = editing ? 'Xong chỉnh sửa' : '✎ Sửa tiếng Việt';
        buttons.forEach(function (button) { button.hidden = !editing; });
      });
      bucket.querySelector('.bucket-switch').appendChild(toggle);
    }).catch(function () {});
  };
}());
