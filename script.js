const wibClock = document.getElementById('wibClock');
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
const iframe = document.getElementById('submit_iframe');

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

function updateWibClock() {
  wibClock.textContent = `Waktu sekarang (WIB) · ${formatWibNow()}`;
}

updateWibClock();
setInterval(updateWibClock, 1000);

function showError(message) {
  errorBox.textContent = message;
  errorBox.style.display = 'block';
}

function clearError() {
  errorBox.textContent = '';
  errorBox.style.display = 'none';
}

function showSuccess(message) {
  messageBox.textContent = message;
  messageBox.classList.add('fade-in');
  setTimeout(() => messageBox.classList.remove('fade-in'), 900);
}

function shakeForm() {
  form.classList.add('shake');
  setTimeout(() => form.classList.remove('shake'), 450);
}

document.getElementById('nama').addEventListener('input', (event) => {
  event.currentTarget.classList.remove('error');
});

form.querySelectorAll('input[type="radio"][name="lokasitoko"]').forEach((radio) => {
  radio.addEventListener('change', () => lokasitokoGroup.classList.remove('error'));
});

let mediaStream = null;
let cameraState = 'NOT_STARTED';

function stopCamera() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }
  video.srcObject = null;
  video.style.display = 'none';
  document.querySelector('.camera-placeholder').style.display = 'grid';
}

async function startCamera() {
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showError('Kamera hanya tersedia melalui HTTPS pada browser yang mendukung kamera.');
      return;
    }

    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    video.srcObject = mediaStream;
    await video.play();
    video.style.display = 'block';
    document.querySelector('.camera-placeholder').style.display = 'none';
    photoPreview.style.display = 'none';
    cameraState = 'STREAMING';
    cameraBtn.textContent = 'Ambil foto';
    clearError();
  } catch (error) {
    showError('Kamera tidak dapat diakses. Periksa izin kamera pada browser.');
  }
}

function captureResizedJPEG() {
  const targetWidth = 640;
  const targetHeight = 480;
  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;

  if (!videoWidth || !videoHeight) {
    showError('Kamera belum siap. Coba lagi beberapa detik.');
    return null;
  }

  const targetRatio = targetWidth / targetHeight;
  const videoRatio = videoWidth / videoHeight;
  let sx = 0;
  let sy = 0;
  let sw = videoWidth;
  let sh = videoHeight;

  if (videoRatio > targetRatio) {
    sw = Math.floor(videoHeight * targetRatio);
    sx = Math.floor((videoWidth - sw) / 2);
  } else {
    sh = Math.floor(videoWidth / targetRatio);
    sy = Math.floor((videoHeight - sh) / 2);
  }

  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  context.drawImage(video, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/jpeg', 0.7);
}

function capturePhoto() {
  const dataUrl = captureResizedJPEG();
  if (!dataUrl) return;

  selfieInput.value = dataUrl;
  photoPreview.src = dataUrl;
  photoPreview.style.display = 'block';
  document.querySelector('.camera-placeholder').style.display = 'none';
  stopCamera();
  cameraState = 'CAPTURED';
  cameraBtn.textContent = 'Ulangi foto';
}

async function retakePhoto() {
  selfieInput.value = '';
  photoPreview.src = '';
  photoPreview.style.display = 'none';
  await startCamera();
}

cameraBtn.addEventListener('click', async () => {
  cameraBtn.disabled = true;
  setTimeout(() => { cameraBtn.disabled = false; }, 450);

  if (cameraState === 'NOT_STARTED') await startCamera();
  else if (cameraState === 'STREAMING') capturePhoto();
  else await retakePhoto();
});

let pending = false;
let submitTimeout = null;

function finishSubmission(result) {
  if (!pending) return;
  pending = false;
  clearTimeout(submitTimeout);
  submitBtn.classList.remove('loading');
  submitBtn.disabled = false;

  if (!result.success) {
    showError(result.message || 'Absensi gagal disimpan. Silakan coba lagi.');
    return;
  }

  showSuccess('Absensi berhasil tersimpan. Terima kasih.');
  form.reset();
  selfieInput.value = '';
  photoPreview.src = '';
  photoPreview.style.display = 'none';
  stopCamera();
  cameraState = 'NOT_STARTED';
  cameraBtn.textContent = 'Mulai kamera';
  lokasitokoGroup.classList.remove('error');
}

window.addEventListener('message', (event) => {
  const validOrigin = event.origin === 'https://script.google.com' || event.origin.endsWith('.googleusercontent.com');
  if (!validOrigin || event.data?.source !== 'prima-niaga-absen') return;
  finishSubmission(event.data);
});

function validateForm() {
  clearError();
  const nameInput = document.getElementById('nama');
  nameInput.classList.remove('error');
  lokasitokoGroup.classList.remove('error');

  let valid = true;
  if (!nameInput.value.trim()) {
    nameInput.classList.add('error');
    valid = false;
  }
  if (!form.querySelector('input[name="lokasitoko"]:checked')) {
    lokasitokoGroup.classList.add('error');
    valid = false;
  }
  if (!selfieInput.value) {
    showError('Ambil foto selfie sebelum mengirim absensi.');
    valid = false;
  }
  if (!valid) {
    if (!errorBox.textContent) showError('Lengkapi nama dan lokasi toko terlebih dahulu.');
    shakeForm();
  }
  return valid;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  pending = true;
  submitBtn.classList.add('loading');
  submitBtn.disabled = true;
  submitTimeout = setTimeout(() => {
    if (!pending) return;
    pending = false;
    submitBtn.classList.remove('loading');
    submitBtn.disabled = false;
    showError('Pengiriman belum terkonfirmasi. Periksa koneksi lalu coba lagi.');
  }, 20000);

  form.submit();
});
