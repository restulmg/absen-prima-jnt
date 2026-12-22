// ========================
// Elements
// ========================
const welcome = document.getElementById('welcome');
const container = document.querySelector('.container');

const wibClock = document.getElementById('wibClock');
const statusBanner = document.getElementById('statusBanner');

const form = document.getElementById('absenForm');
const errorBox = document.getElementById('error-message');
const messageBox = document.getElementById('message');
const submitBtn = document.getElementById('submitBtn');

const lokasitokoGroup = document.getElementById('lokasitokoGroup');

const cameraBtn = document.getElementById('cameraBtn');
const video = document.getElementById('video');
const photoPreview = document.getElementById('photoPreview');
const canvas = document.getElementById('captureCanvas');

const selfieInput = document.getElementById('selfieInput');
const statusWaktu = document.getElementById('statusWaktu');
const clientWib = document.getElementById('clientWib');

const iframe = document.getElementById('submit_iframe');

// ========================
// Welcome
// ========================
window.addEventListener('load', () => {
  setTimeout(() => {
    if (welcome) welcome.style.display = 'none';
    if (container) container.style.display = 'block';
  }, 2500);
});

// ========================
// WIB time helpers (no API)
// ========================
function formatWibNow(date = new Date()) {
  return date.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getJakartaParts(date = new Date()) {
  const dtf = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const parts = dtf.formatToParts(date);
  const m = {};
  parts.forEach(p => { if (p.type !== 'literal') m[p.type] = p.value; });
  return { h: Number(m.hour), m: Number(m.minute), s: Number(m.second) };
}

function isWithinWindow(parts, startH, startM, endH, endM) {
  const t = parts.h * 3600 + parts.m * 60 + parts.s;
  const start = startH * 3600 + startM * 60;
  const end = endH * 3600 + endM * 60 + 59; // inclusive
  return t >= start && t <= end;
}

function computeStatus(parts) {
  const onTime =
    isWithinWindow(parts, 8, 30, 8, 40) ||
    isWithinWindow(parts, 16, 30, 16, 40);

  return onTime ? 'ON_TIME' : 'LATE';
}

function updateWibUI() {
  const now = new Date();
  const parts = getJakartaParts(now);
  const st = computeStatus(parts);

  wibClock.textContent = `Waktu sekarang (WIB): ${formatWibNow(now)}`;
  clientWib.value = formatWibNow(now);
  statusWaktu.value = st;

  if (st === 'ON_TIME') {
    statusBanner.className = 'status-banner status-on-time';
    statusBanner.textContent = 'Status: ON TIME. Pengisian berada dalam rentang jam masuk yang ditentukan.';
  } else {
    statusBanner.className = 'status-banner status-late';
    statusBanner.textContent =
      'Pemberitahuan: Pengisian dilakukan di luar rentang jam masuk yang ditentukan. Data tetap tersimpan, namun akan tercatat sebagai terlambat.';
  }
}

updateWibUI();
setInterval(updateWibUI, 1000);

// ========================
// UI helpers
// ========================
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = 'block';
}

function clearError() {
  errorBox.textContent = '';
  errorBox.style.display = 'none';
}

function showSuccess(msg) {
  messageBox.textContent = msg;
  messageBox.classList.add('fade-in');
  setTimeout(() => messageBox.classList.remove('fade-in'), 900);
}

function shakeForm() {
  form.classList.add('shake');
  setTimeout(() => form.classList.remove('shake'), 450);
}

// clear field errors when typing
document.querySelectorAll('#absenForm input[type="text"], #absenForm input[type="time"]').forEach(inp => {
  inp.addEventListener('input', () => inp.classList.remove('error'));
});
document.querySelectorAll('#absenForm input[type="radio"][name="lokasitoko"]').forEach(r => {
  r.addEventListener('change', () => {
    if (lokasitokoGroup) lokasitokoGroup.classList.remove('error');
  });
});

// ========================
// Camera logic (resize+compress)
// ========================
let mediaStream = null;
let cameraState = 'NOT_STARTED'; // NOT_STARTED | STREAMING | CAPTURED

function stopCamera() {
  if (mediaStream) {
    mediaStream.getTracks().forEach(t => t.stop());
    mediaStream = null;
  }
  video.srcObject = null;
  video.style.display = 'none';
}

async function startCamera() {
  try {
    if (!window.isSecureContext) {
      showError('Kamera hanya bisa digunakan di HTTPS. Pastikan website kamu menggunakan HTTPS.');
      return;
    }

    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });

    video.srcObject = mediaStream;
    await video.play();

    video.style.display = 'block';
    photoPreview.style.display = 'none';

    cameraState = 'STREAMING';
    cameraBtn.textContent = 'Capture Photo';
    clearError();
  } catch (err) {
    showError('Tidak dapat mengakses kamera. Pastikan izin kamera diaktifkan.');
  }
}

// center-crop & resize to 640x480, JPEG quality ~0.70
function captureResizedJPEG() {
  const targetW = 640;
  const targetH = 480;

  const vw = video.videoWidth;
  const vh = video.videoHeight;

  // fallback
  if (!vw || !vh) {
    showError('Kamera belum siap. Coba beberapa detik lagi.');
    return null;
  }

  // compute center-crop rectangle based on aspect ratio
  const targetRatio = targetW / targetH;
  const videoRatio = vw / vh;

  let sx, sy, sw, sh;
  if (videoRatio > targetRatio) {
    // video too wide
    sh = vh;
    sw = Math.floor(vh * targetRatio);
    sx = Math.floor((vw - sw) / 2);
    sy = 0;
  } else {
    // video too tall
    sw = vw;
    sh = Math.floor(vw / targetRatio);
    sx = 0;
    sy = Math.floor((vh - sh) / 2);
  }

  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', 0.70);
}

function capturePhoto() {
  const dataUrl = captureResizedJPEG();
  if (!dataUrl) return;

  selfieInput.value = dataUrl;

  photoPreview.src = dataUrl;
  photoPreview.style.display = 'block';

  stopCamera();
  cameraState = 'CAPTURED';
  cameraBtn.textContent = 'Retake Picture';
}

async function retakePhoto() {
  selfieInput.value = '';
  photoPreview.src = '';
  photoPreview.style.display = 'none';
  await startCamera();
}

// camera button
cameraBtn.addEventListener('click', async () => {
  cameraBtn.disabled = true;
  setTimeout(() => (cameraBtn.disabled = false), 450);

  if (cameraState === 'NOT_STARTED') {
    await startCamera();
  } else if (cameraState === 'STREAMING') {
    capturePhoto();
  } else if (cameraState === 'CAPTURED') {
    await retakePhoto();
  }
});

// ========================
// Submit via iframe (anti-CORS)
// ========================
let pending = false;
let submitTimeout = null;
let iframeReady = false;

iframe.addEventListener('load', () => {
  // Abaikan load pertama (about:blank)
  if (!iframeReady) {
    iframeReady = true;
    return;
  }
  if (!pending) return;

  pending = false;
  clearTimeout(submitTimeout);

  submitBtn.classList.remove('loading');
  submitBtn.disabled = false;

  showSuccess('✅ Data berhasil dikirim. Terima kasih.');
  form.reset();

  // reset selfie UI
  selfieInput.value = '';
  photoPreview.src = '';
  photoPreview.style.display = 'none';

  // reset camera state
  stopCamera();
  cameraState = 'NOT_STARTED';
  cameraBtn.textContent = 'Take Picture';
});

// main validation
function validateForm() {
  clearError();

  const nama = document.getElementById('nama');
  const jamDatang = document.getElementById('jamkedatangan');
  const jamPulang = document.getElementById('jamkepulangan');

  // clear previous
  [nama, jamDatang, jamPulang].forEach(x => x.classList.remove('error'));
  if (lokasitokoGroup) lokasitokoGroup.classList.remove('error');

  let ok = true;

  if (!nama.value || !nama.value.trim()) {
    nama.classList.add('error');
    ok = false;
  }

  const lokasiChecked = form.querySelector('input[name="lokasitoko"]:checked');
  if (!lokasiChecked) {
    if (lokasitokoGroup) lokasitokoGroup.classList.add('error');
    ok = false;
  }

  if (!jamDatang.value) {
    jamDatang.classList.add('error');
    ok = false;
  }

  if (!jamPulang.value) {
    jamPulang.classList.add('error');
    ok = false;
  }

  if (!selfieInput.value) {
    ok = false;
    showError('⚠️ Harap ambil foto selfie sebelum submit.');
  }

  if (!ok) {
    if (!errorBox.textContent) showError('⚠️ Harap lengkapi semua field yang wajib diisi.');
    shakeForm();
  }

  return ok;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();

  // update hidden time fields right before submit
  updateWibUI();

  if (!validateForm()) return;

  // submit
  pending = true;
  submitBtn.classList.add('loading');
  submitBtn.disabled = true;

  // timeout fallback
  submitTimeout = setTimeout(() => {
    if (!pending) return;
    pending = false;
    submitBtn.classList.remove('loading');
    submitBtn.disabled = false;
    showError('Pengiriman belum terkonfirmasi. Pastikan koneksi internet stabil lalu coba lagi.');
  }, 15000);

  // actual post to iframe
  form.submit();
});
