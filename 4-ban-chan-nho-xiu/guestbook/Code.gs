// Use BOTH supplied files (Code.gs and appsscript.json) in the new blog project.
// setupGuestbook creates app-owned storage covered by the drive.file scope.
// Leave camroll untouched. Keep the original Sheet if it contains this project.
// Deploy > New deployment > Web app > Execute as ME > Access ANYONE.

const GUESTBOOK_TAB = 'pet_guestbook';
const GUESTBOOK_COLUMNS = [
  'received_at', 'submission_id', 'message', 'image_count', 'image_files', 'review_status',
];
const GUESTBOOK_MAX_IMAGES = 3;
const GUESTBOOK_MAX_IMAGE_BYTES = 1024 * 1024;
const GUESTBOOK_MAX_TEXT = 10000;
const GUESTBOOK_STORAGE_KEY = 'PET_GUESTBOOK_FILE_STORAGE';
// Failed new submissions also count, bounding Drive writes during a Sheets outage.
const GUESTBOOK_MAX_DAILY_NOTES = 100;

function doPost(e) {
  let payload = {};
  try {
    payload = JSON.parse(e.postData.contents || '{}');
  } catch (err) {
    return _json({ ok: false, error: 'invalid_json: ' + err.message });
  }
  if (payload && payload.kind === 'pet_guestbook') return guestbookPost_(payload);

  return _json({ ok: false, error: 'unsupported_request' });
}

function doGet(e) {
  if (e && e.parameter && e.parameter.guestbook) return guestbookGet_(e.parameter);
  return guestbookGet_({ guestbook: 'ping' });
}

function _json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function setupGuestbook() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const storage = JSON.parse(properties.getProperty(GUESTBOOK_STORAGE_KEY) || '{}');
    if (!storage.folderId) {
      const folder = Drive.Files.create({
        name: '4-ban-chan-nho-xiu_guestbook_photos',
        mimeType: 'application/vnd.google-apps.folder',
      });
      storage.folderId = folder.id;
      properties.setProperty(GUESTBOOK_STORAGE_KEY, JSON.stringify(storage));
    }
    guestbookFile_(storage.folderId, 'application/vnd.google-apps.folder');
    guestbookPrivate_(storage.folderId);
    if (!storage.spreadsheetId) {
      const spreadsheet = Sheets.Spreadsheets.create({
        properties: { title: '4-ban-chan-nho-xiu_guestbook' },
        sheets: [{ properties: { title: GUESTBOOK_TAB, gridProperties: { frozenRowCount: 1 } } }],
      });
      storage.spreadsheetId = spreadsheet.spreadsheetId;
      properties.setProperty(GUESTBOOK_STORAGE_KEY, JSON.stringify(storage));
    }
    guestbookFile_(storage.spreadsheetId, 'application/vnd.google-apps.spreadsheet');
    guestbookPrivate_(storage.spreadsheetId);
    const headers = Sheets.Spreadsheets.Values.get(storage.spreadsheetId, GUESTBOOK_TAB + '!A1:F1').values || [];
    if (!headers.length) {
      Sheets.Spreadsheets.Values.update(
        { values: [GUESTBOOK_COLUMNS] }, storage.spreadsheetId, GUESTBOOK_TAB + '!A1:F1',
        { valueInputOption: 'RAW' }
      );
    } else if (JSON.stringify(headers[0]) !== JSON.stringify(GUESTBOOK_COLUMNS)) {
      throw new Error('The guestbook headers have changed; setup will not overwrite existing data.');
    }
    Logger.log('Private guestbook Sheet: https://docs.google.com/spreadsheets/d/' + storage.spreadsheetId + '/edit');
    Logger.log('Private guestbook photos: https://drive.google.com/drive/folders/' + storage.folderId);
  } finally {
    lock.releaseLock();
  }
}

function guestbookValidId_(id) {
  return typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
}

function guestbookCache_(id, receipt) {
  try {
    CacheService.getScriptCache().put('pet_guestbook_file_' + id, JSON.stringify(receipt), 21600);
  } catch (err) {}
}

function guestbookGet_(parameters) {
  let result = { ok: false, error: 'invalid_request' };
  if (parameters.guestbook === 'ping') {
    let configured = false;
    try {
      const storage = guestbookStorage_();
      if (storage) {
        const key = 'pet_guestbook_ready_' + storage.spreadsheetId + '_' + storage.folderId;
        const cache = CacheService.getScriptCache();
        configured = cache.get(key) === 'true';
        if (!configured) {
          guestbookFile_(storage.folderId, 'application/vnd.google-apps.folder');
          guestbookPrivate_(storage.folderId);
          guestbookPrivate_(storage.spreadsheetId);
          const headers = Sheets.Spreadsheets.Values.get(storage.spreadsheetId, GUESTBOOK_TAB + '!A1:F1').values || [];
          configured = JSON.stringify(headers[0]) === JSON.stringify(GUESTBOOK_COLUMNS);
          if (configured) cache.put(key, 'true', 60);
        }
      }
    } catch (err) {}
    result = { ok: configured, service: 'pet-guestbook', version: 1 };
  } else if (parameters.guestbook === 'receipt' && guestbookValidId_(parameters.id)) {
    const saved = CacheService.getScriptCache().get('pet_guestbook_file_' + parameters.id);
    result = saved ? JSON.parse(saved) : { ok: null, id: parameters.id };
  }
  // Only a random receipt is public, never the message or private Drive links.
  if (typeof parameters.callback === 'string' && /^guestbook_[a-f0-9]{32}$/.test(parameters.callback)) {
    return ContentService.createTextOutput(parameters.callback + '(' + JSON.stringify(result) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return _json(result);
}

function guestbookStorage_() {
  const raw = PropertiesService.getScriptProperties().getProperty(GUESTBOOK_STORAGE_KEY);
  if (!raw) return null;
  const storage = JSON.parse(raw);
  return storage.spreadsheetId && storage.folderId ? storage : null;
}

function guestbookFile_(id, mimeType) {
  const file = Drive.Files.get(id, { fields: 'id,mimeType,trashed' });
  if (file.trashed || file.mimeType !== mimeType) throw new Error('storage_unavailable');
  return file;
}

function guestbookPrivate_(id) {
  let pageToken;
  do {
    const options = { fields: 'permissions(type),nextPageToken', pageSize: 100 };
    if (pageToken) options.pageToken = pageToken;
    const page = Drive.Permissions.list(id, options);
    if ((page.permissions || []).some(function (permission) {
      return permission.type === 'anyone' || permission.type === 'domain';
    })) throw new Error('storage_not_private');
    pageToken = page.nextPageToken;
  } while (pageToken);
}

function guestbookFind_(spreadsheetId, id) {
  const result = Sheets.Spreadsheets.Values.batchGet(spreadsheetId, {
    ranges: [GUESTBOOK_TAB + '!B2:B', GUESTBOOK_TAB + '!D2:D'], valueRenderOption: 'UNFORMATTED_VALUE',
  });
  const ranges = result.valueRanges || [];
  const ids = ranges[0] && ranges[0].values || [];
  const counts = ranges[1] && ranges[1].values || [];
  const index = ids.findIndex(function (row) { return row[0] === id; });
  return index < 0 ? null : { ok: true, id: id, imageCount: Number(counts[index] && counts[index][0]) || 0 };
}

function guestbookPost_(payload) {
  const id = payload.id;
  if (!guestbookValidId_(id)) return _json({ ok: false, error: 'invalid_id' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    const busy = { ok: false, id: id, error: 'busy' };
    guestbookCache_(id, busy);
    return _json(busy);
  }
  const files = [];
  let storage;
  let appendAttempted = false;
  let receipt;
  try {
    storage = guestbookStorage_();
    const properties = PropertiesService.getScriptProperties();
    if (!storage) throw new Error('not_configured');
    const existing = guestbookFind_(storage.spreadsheetId, id);
    if (existing) {
      guestbookCache_(id, existing);
      return _json(existing);
    }
    const message = typeof payload.message === 'string' ? payload.message.trim() : '';
    const attachments = payload.attachments;
    if (!Array.isArray(attachments) || attachments.length > GUESTBOOK_MAX_IMAGES ||
        message.length > GUESTBOOK_MAX_TEXT || (!message && !attachments.length)) {
      throw new Error('invalid_message');
    }
    const images = attachments.map(function (a) {
      if (!a || a.type !== 'image/jpeg' || typeof a.base64 !== 'string' ||
          a.base64.length > Math.ceil(GUESTBOOK_MAX_IMAGE_BYTES / 3) * 4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(a.base64) || a.base64.length % 4) {
        throw new Error('invalid_image');
      }
      const bytes = Utilities.base64Decode(a.base64);
      if (bytes.length > GUESTBOOK_MAX_IMAGE_BYTES || bytes.length < 5 ||
          (bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216 || (bytes[2] & 255) !== 255 ||
          (bytes[bytes.length - 2] & 255) !== 255 || (bytes[bytes.length - 1] & 255) !== 217) {
        throw new Error('invalid_image');
      }
      const name = String(a.name || 'photo.jpg').replace(/[\x00-\x1f\\/:*?"<>|]/g, '_').slice(0, 120);
      return { bytes: bytes, name: name };
    });
    const day = new Date().toISOString().slice(0, 10);
    const daily = JSON.parse(properties.getProperty('PET_GUESTBOOK_DAILY') || '{}');
    const count = daily.day === day ? Number(daily.count) || 0 : 0;
    if (count >= GUESTBOOK_MAX_DAILY_NOTES) throw new Error('daily_limit');
    guestbookFile_(storage.folderId, 'application/vnd.google-apps.folder');
    guestbookPrivate_(storage.folderId);
    guestbookPrivate_(storage.spreadsheetId);
    const headers = Sheets.Spreadsheets.Values.get(storage.spreadsheetId, GUESTBOOK_TAB + '!A1:F1').values || [];
    if (JSON.stringify(headers[0]) !== JSON.stringify(GUESTBOOK_COLUMNS)) throw new Error('storage_headers_changed');
    properties.setProperty('PET_GUESTBOOK_DAILY', JSON.stringify({ day: day, count: count + 1 }));
    guestbookCache_(id, { ok: null, id: id });
    if (images.length) {
      images.forEach(function (image, i) {
        files.push(Drive.Files.create(
          { name: id + '_' + i + '.jpg', mimeType: 'image/jpeg', parents: [storage.folderId] },
          Utilities.newBlob(image.bytes, 'image/jpeg', id + '_' + i + '.jpg'),
          { fields: 'id' }
        ));
      });
    }
    const links = files.map(function (file, i) {
      return images[i].name + ' → https://drive.google.com/file/d/' + file.id + '/view';
    }).join('\n');
    appendAttempted = true;
    Sheets.Spreadsheets.Values.append(
      { values: [[new Date().toISOString(), id, message, files.length, links, 'pending']] },
      storage.spreadsheetId, GUESTBOOK_TAB + '!A:F',
      { valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' }
    );
    receipt = { ok: true, id: id, imageCount: files.length };
  } catch (err) {
    Logger.log('Guestbook save failed for ' + id + ': ' + err.message);
    // Keep photos if the write outcome is unknown; they may belong to a committed row.
    if (appendAttempted) {
      try { receipt = guestbookFind_(storage.spreadsheetId, id); }
      catch (readError) { receipt = { ok: null, id: id }; }
    }
    if (!receipt) {
      files.forEach(function (file) {
        try { Drive.Files.update({ trashed: true }, file.id, null, { fields: 'id' }); } catch (cleanupError) {}
      });
      const allowed = ['not_configured', 'invalid_message', 'invalid_image', 'daily_limit',
        'storage_unavailable', 'storage_not_private', 'storage_headers_changed'];
      receipt = { ok: false, id: id, error: allowed.indexOf(err.message) >= 0 ? err.message : 'save_failed' };
    }
  } finally {
    lock.releaseLock();
  }
  guestbookCache_(id, receipt);
  return _json(receipt);
}
