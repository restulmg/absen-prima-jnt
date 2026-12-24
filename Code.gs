const ATTENDANCE_SHEETS = ['PRIMA NIAGA', 'JNT'];
const ATTENDANCE_HEADERS = ['Timestamp Server (WIB)', 'Nama', 'Lokasi Toko', 'Selfie URL'];
const SELFIE_FOLDER_NAME = 'Absensi Prima Niaga - Selfie';
const SPREADSHEET_ID_PROPERTY = 'ATTENDANCE_SPREADSHEET_ID';

function setupAttendanceSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error('Buka Apps Script dari spreadsheet absensi ini, lalu jalankan setupAttendanceSheets().');
  }

  spreadsheet.setSpreadsheetTimeZone('Asia/Jakarta');
  PropertiesService.getScriptProperties().setProperty(SPREADSHEET_ID_PROPERTY, spreadsheet.getId());
  ATTENDANCE_SHEETS.forEach(function (name) {
    let sheet = spreadsheet.getSheetByName(name);
    if (!sheet) sheet = spreadsheet.insertSheet(name);
    configureAttendanceSheet_(sheet);
  });

  DriveApp.getRootFolder().getName();
}

function doPost(event) {
  try {
    const params = event && event.parameter ? event.parameter : {};
    const name = String(params.nama || '').trim();
    const store = String(params.lokasitoko || '').trim();
    const selfieData = String(params.selfie || '');

    if (!name || !ATTENDANCE_SHEETS.includes(store)) {
      throw new Error('Nama atau lokasi toko tidak valid.');
    }

    const imageMatch = selfieData.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!imageMatch) throw new Error('Foto selfie tidak valid. Ambil foto kembali.');

    const spreadsheet = getAttendanceSpreadsheet_();
    const sheet = spreadsheet.getSheetByName(store.toUpperCase());
    if (!sheet || !hasAttendanceHeaders_(sheet)) {
      throw new Error('Jalankan setupAttendanceSheets() pada Apps Script yang terhubung ke spreadsheet ini.');
    }

    const timestamp = new Date();
    const fileName = Utilities.formatDate(timestamp, 'Asia/Jakarta', 'yyyyMMdd-HHmmss') + '-' + sanitizeFileName_(name) + '.jpg';
    const imageBlob = Utilities.newBlob(Utilities.base64Decode(imageMatch[1]), 'image/jpeg', fileName);
    const photoFile = getSelfieFolder_().createFile(imageBlob);
    const lock = LockService.getScriptLock();

    try {
      lock.waitLock(10000);
      sheet.appendRow([timestamp, name, store, photoFile.getUrl()]);
      sheet.getRange(sheet.getLastRow(), 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    } catch (error) {
      photoFile.setTrashed(true);
      throw error;
    } finally {
      if (lock.hasLock()) lock.releaseLock();
    }

    return responsePage_(true, 'Absensi berhasil disimpan.');
  } catch (error) {
    console.error(error);
    return responsePage_(false, error && error.message ? error.message : 'Absensi gagal disimpan.');
  }
}

function getAttendanceSpreadsheet_() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty(SPREADSHEET_ID_PROPERTY);
  if (!spreadsheetId) {
    throw new Error('Jalankan setupAttendanceSheets() sekali dari Apps Script spreadsheet ini.');
  }
  return SpreadsheetApp.openById(spreadsheetId);
}

function configureAttendanceSheet_(sheet) {
  const oldHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 5)).getDisplayValues()[0];
  const hasLegacyLayout = oldHeaders[3] === 'Jam Kedatangan' && oldHeaders[4] === 'Selfie URL';

  if (hasLegacyLayout && sheet.getLastRow() > 1) {
    sheet.insertColumnBefore(4);
    sheet.getRange(1, 5).setValue('Jam Kedatangan (arsip)');
    sheet.getRange(1, 6).setValue('Selfie URL (arsip)');
  } else if (hasLegacyLayout) {
    sheet.getRange(1, 5).clearContent();
  }

  sheet.getRange(1, 1, 1, ATTENDANCE_HEADERS.length).setValues([ATTENDANCE_HEADERS]);
  sheet.getRange(1, 1, 1, ATTENDANCE_HEADERS.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (sheet.getMaxRows() > 1) {
    sheet.getRange(2, 1, sheet.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  }
}

function hasAttendanceHeaders_(sheet) {
  const headers = sheet.getRange(1, 1, 1, ATTENDANCE_HEADERS.length).getDisplayValues()[0];
  return ATTENDANCE_HEADERS.every(function (header, index) {
    return headers[index] === header;
  });
}

function getSelfieFolder_() {
  const folders = DriveApp.getFoldersByName(SELFIE_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(SELFIE_FOLDER_NAME);
}

function sanitizeFileName_(name) {
  return name.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || 'absensi';
}

function responsePage_(success, message) {
  const result = JSON.stringify({ source: 'prima-niaga-absen', success: success, message: message }).replace(/</g, '\\u003c');
  const html = '<!doctype html><html><head><meta charset="utf-8"></head><body><script>window.parent.postMessage(' + result + ', "*");</script></body></html>';
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
