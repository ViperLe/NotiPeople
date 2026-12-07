'use strict';

/**
 * Trang web Vong Quay May Man (Wheel of Names) chay truc tiep tren cung server HTTP cua bot:
 *  - GET /wheel/<spinId> : Quay dung danh sach thanh vien tu lenh /quay & dung trung nguoi thang + Pop-up + phao giay!
 *  - GET /wheel          : Vong quay mac dinh voi 13 thanh vien Hooti Fruitti de quay truc tiep bat cu luc nao.
 */

const crypto = require('crypto');

const spins = new Map(); // id -> { reason, participants, winnerIndex, channelName, createdAt }
const MAX_SPINS = 120;
const SPIN_TTL_MS = 2 * 3600 * 1000;

const DEFAULT_MEMBERS = [
  'Quỳnh Như',
  'Bùi Lê Tuấn Anh',
  'Vai Bơ',
  'Việt Tôm mì',
  'Nguyễn Đỗ Việt Hưng',
  'Triết',
  'Ánh Bonsai',
  'con chó Toàn',
  'Gót ít',
  'Li me',
  'Alex',
  'hehe'
];

function cleanupOldSpins() {
  const now = Date.now();
  for (const [id, data] of spins.entries()) {
    if (now - data.createdAt > SPIN_TTL_MS) spins.delete(id);
  }
  while (spins.size > MAX_SPINS) {
    const oldest = spins.keys().next().value;
    spins.delete(oldest);
  }
}

function getBaseUrl() {
  const raw =
    process.env.RENDER_EXTERNAL_URL ||
    process.env.PUBLIC_URL ||
    'https://notipeople-discord-bot.onrender.com';
  return String(raw).replace(/\/+$/, '');
}

function createSpin({ reason, participants, winnerIndex, channelName }) {
  cleanupOldSpins();
  const id = crypto.randomBytes(5).toString('hex');
  spins.set(id, {
    reason: String(reason || 'Vòng quay nhân phẩm Hooti Fruitti'),
    participants: Array.isArray(participants) && participants.length ? participants : DEFAULT_MEMBERS,
    winnerIndex: Number.isInteger(winnerIndex) ? winnerIndex : 0,
    channelName: String(channelName || 'General'),
    createdAt: Date.now()
  });
  return {
    id,
    url: getBaseUrl() + '/wheel/' + id
  };
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function renderWheelPage(spinData, autoSpinOnLoad) {
  const payload = safeJsonForScript({
    reason: spinData.reason,
    participants: spinData.participants,
    winnerIndex: spinData.winnerIndex,
    channelName: spinData.channelName,
    autoSpinOnLoad: Boolean(autoSpinOnLoad)
  });

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>🎡 ${escapeHtml(spinData.reason)} — NotiPeople Wheel</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background: radial-gradient(circle at top, #1e1b4b 0%, #0f172a 55%, #090d16 100%);
    color: #f8fafc;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px;
    overflow-x: hidden;
  }
  .header {
    text-align: center;
    margin-bottom: 18px;
    z-index: 2;
  }
  .badge {
    display: inline-block;
    background: rgba(88, 101, 242, 0.22);
    border: 1px solid rgba(129, 140, 248, 0.45);
    color: #c7d2fe;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 8px;
  }
  h1 {
    font-size: clamp(22px, 4vw, 34px);
    font-weight: 800;
    background: linear-gradient(90deg, #fde047, #fb923c, #f472b6);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    text-shadow: 0 2px 18px rgba(251, 146, 60, 0.2);
  }
  .wheel-stage {
    position: relative;
    width: min(90vw, 520px);
    height: min(90vw, 520px);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 6px 0 18px;
    z-index: 2;
  }
  canvas#wheel {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    box-shadow: 0 0 0 8px rgba(255,255,255,0.08), 0 0 50px rgba(99, 102, 241, 0.45);
    cursor: pointer;
  }
  .pointer {
    position: absolute;
    right: -14px;
    top: 50%;
    transform: translateY(-50%);
    width: 0;
    height: 0;
    border-top: 22px solid transparent;
    border-bottom: 22px solid transparent;
    border-right: 40px solid #facc15;
    filter: drop-shadow(-3px 0 8px rgba(0,0,0,0.65));
    z-index: 5;
    pointer-events: none;
  }
  .center-btn {
    position: absolute;
    width: 84px;
    height: 84px;
    border-radius: 50%;
    border: 4px solid #fff;
    background: radial-gradient(circle at 30% 30%, #f59e0b, #dc2626);
    color: #fff;
    font-weight: 900;
    font-size: 16px;
    letter-spacing: 0.5px;
    cursor: pointer;
    box-shadow: 0 6px 20px rgba(0,0,0,0.55);
    z-index: 4;
    transition: transform 0.12s ease;
  }
  .center-btn:hover { transform: scale(1.06); }
  .center-btn:active { transform: scale(0.95); }
  .controls {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
    z-index: 2;
  }
  .btn {
    padding: 10px 18px;
    border-radius: 12px;
    border: 1px solid rgba(255,255,255,0.16);
    background: rgba(30, 41, 59, 0.88);
    color: #f8fafc;
    font-weight: 700;
    font-size: 14px;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .btn:hover { background: rgba(51, 65, 85, 0.95); transform: translateY(-1px); }
  .btn-primary {
    background: linear-gradient(135deg, #6366f1, #ec4899);
    border: none;
  }
  .btn-primary:hover { filter: brightness(1.1); }
  .btn-danger {
    background: rgba(220, 38, 38, 0.85);
    border: none;
  }
  .members-bar {
    margin-top: 14px;
    max-width: 560px;
    text-align: center;
    font-size: 13px;
    color: #94a3b8;
    z-index: 2;
  }
  /* Winner Pop-up Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.78);
    backdrop-filter: blur(6px);
    display: none;
    align-items: center;
    justify-content: center;
    z-index: 20;
    padding: 16px;
  }
  .modal-backdrop.open { display: flex; animation: fadeIn 0.25s ease; }
  .modal {
    background: linear-gradient(160deg, #1e293b 0%, #0f172a 100%);
    border: 2px solid #facc15;
    border-radius: 24px;
    padding: 32px 28px;
    max-width: 440px;
    width: 100%;
    text-align: center;
    box-shadow: 0 24px 70px rgba(0,0,0,0.7), 0 0 40px rgba(250, 204, 21, 0.28);
    animation: popIn 0.35s cubic-bezier(0.22, 1.25, 0.36, 1);
  }
  .modal .trophy { font-size: 56px; margin-bottom: 6px; }
  .modal .sub { color: #cbd5e1; font-size: 15px; margin-bottom: 10px; }
  .modal .winner-name {
    font-size: clamp(28px, 6vw, 40px);
    font-weight: 900;
    color: #fde047;
    text-shadow: 0 2px 16px rgba(253, 224, 71, 0.45);
    margin: 8px 0 22px;
    word-break: break-word;
  }
  .modal-actions {
    display: flex;
    gap: 10px;
    justify-content: center;
    flex-wrap: wrap;
  }
  canvas#confetti {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 15;
  }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes popIn {
    from { opacity: 0; transform: scale(0.75) translateY(20px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
</style>
</head>
<body>
  <canvas id="confetti"></canvas>

  <div class="header">
    <div class="badge">🎙️ Hooti Fruitti • Phòng <span id="roomName"></span></div>
    <h1 id="reasonTitle"></h1>
  </div>

  <div class="wheel-stage">
    <canvas id="wheel" width="600" height="600"></canvas>
    <div class="pointer"></div>
    <button class="center-btn" id="spinBtn">QUAY</button>
  </div>

  <div class="controls">
    <button class="btn btn-primary" id="spinBtn2">🎡 Quay vòng quay mới</button>
    <button class="btn" id="soundToggle">🔊 Âm thanh: BẬT</button>
  </div>
  <div class="members-bar" id="membersBar"></div>

  <div class="modal-backdrop" id="winnerModal">
    <div class="modal">
      <div class="trophy">🏆🎉</div>
      <div class="sub" id="modalReason">Người được chọn là:</div>
      <div class="winner-name" id="winnerName">...</div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="spinAgainBtn">🔄 Quay lại</button>
        <button class="btn btn-danger" id="removeWinnerBtn">🗑️ Loại & Quay tiếp</button>
        <button class="btn" id="closeModalBtn">Đóng</button>
      </div>
    </div>
  </div>

<script>
const DATA = ${payload};
const COLORS = [
  '#ef4444', '#3b82f6', '#22c55e', '#f59e0b',
  '#a855f7', '#ec4899', '#06b6d4', '#f97316',
  '#10b981', '#6366f1', '#eab308', '#e11d48'
];

let names = DATA.participants.slice();
let angle = 0;
let spinning = false;
let soundEnabled = true;
let lastWinnerIdx = -1;
let audioCtx = null;

const canvas = document.getElementById('wheel');
const ctx = canvas.getContext('2d');
const confettiCanvas = document.getElementById('confetti');
const cctx = confettiCanvas.getContext('2d');

document.getElementById('roomName').textContent = DATA.channelName;
document.getElementById('reasonTitle').textContent = DATA.reason;

function updateMembersBar() {
  document.getElementById('membersBar').textContent =
    'Thành viên trên vòng quay (' + names.length + '): ' + names.join(' • ');
}

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTick() {
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(280, ac.currentTime + 0.035);
    gain.gain.setValueAtTime(0.18, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.04);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.045);
  } catch (_) {}
}

function playFanfare() {
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      const t = ac.currentTime + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  } catch (_) {}
}

function drawWheel() {
  const n = names.length;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r = cx - 10;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (n === 0) return;
  const slice = (Math.PI * 2) / n;

  for (let i = 0; i < n; i++) {
    const start = angle + i * slice;
    const end = start + slice;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();

    // Label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + slice / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 4;
    const fontSize = n > 10 ? 18 : n > 6 ? 22 : 26;
    ctx.font = '800 ' + fontSize + 'px Segoe UI, sans-serif';
    const label = names[i].length > 18 ? names[i].slice(0, 17) + '…' : names[i];
    ctx.fillText(label, r - 22, fontSize * 0.35);
    ctx.restore();
  }
}

// Pointer is at angle 0 (3 o'clock). Find which slice covers angle 0.
function getSliceAtPointer(currentAngle) {
  const n = names.length;
  const slice = (Math.PI * 2) / n;
  const norm = ((-currentAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.floor(norm / slice) % n;
}

function launchConfetti() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
  const pieces = [];
  for (let i = 0; i < 140; i++) {
    pieces.push({
      x: Math.random() * confettiCanvas.width,
      y: -20 - Math.random() * 200,
      w: 8 + Math.random() * 8,
      h: 6 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: COLORS[i % COLORS.length]
    });
  }
  const start = performance.now();
  function frame(now) {
    cctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.rot += p.vrot;
      cctx.save();
      cctx.translate(p.x, p.y);
      cctx.rotate(p.rot);
      cctx.fillStyle = p.color;
      cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cctx.restore();
    }
    if (now - start < 3200) requestAnimationFrame(frame);
    else cctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
  requestAnimationFrame(frame);
}

function showWinnerPopup(idx) {
  lastWinnerIdx = idx;
  document.getElementById('modalReason').textContent = DATA.reason + ' — Người được chọn:';
  document.getElementById('winnerName').textContent = names[idx];
  document.getElementById('removeWinnerBtn').style.display = names.length > 1 ? 'inline-block' : 'none';
  document.getElementById('winnerModal').classList.add('open');
  playFanfare();
  launchConfetti();
}

function spinWheel(forcedWinnerIdx) {
  if (spinning || names.length === 0) return;
  spinning = true;
  document.getElementById('winnerModal').classList.remove('open');

  const n = names.length;
  const slice = (Math.PI * 2) / n;
  const targetIdx =
    Number.isInteger(forcedWinnerIdx) && forcedWinnerIdx >= 0 && forcedWinnerIdx < n
      ? forcedWinnerIdx
      : Math.floor(Math.random() * n);

  // Target angle so slice [targetIdx] lands under pointer (angle 0)
  const jitter = (0.2 + Math.random() * 0.6) * slice;
  const targetMod = (Math.PI * 2 - (targetIdx * slice + jitter)) % (Math.PI * 2);
  const currentMod = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let delta = targetMod - currentMod;
  if (delta < 0) delta += Math.PI * 2;
  const fullTurns = (6 + Math.floor(Math.random() * 3)) * Math.PI * 2;
  const startAngle = angle;
  const totalDelta = fullTurns + delta;
  const duration = 5200;
  const startTime = performance.now();
  let prevSlice = getSliceAtPointer(angle);

  function animate(now) {
    const t = Math.min(1, (now - startTime) / duration);
    // Quintic ease-out for super realistic Wheel of Names deceleration
    const eased = 1 - Math.pow(1 - t, 4.2);
    angle = startAngle + totalDelta * eased;
    drawWheel();

    const curSlice = getSliceAtPointer(angle);
    if (curSlice !== prevSlice) {
      prevSlice = curSlice;
      playTick();
    }

    if (t < 1) {
      requestAnimationFrame(animate);
    } else {
      spinning = false;
      showWinnerPopup(getSliceAtPointer(angle));
    }
  }
  requestAnimationFrame(animate);
}

document.getElementById('spinBtn').addEventListener('click', () => { ensureAudio(); spinWheel(null); });
document.getElementById('spinBtn2').addEventListener('click', () => { ensureAudio(); spinWheel(null); });
canvas.addEventListener('click', () => { ensureAudio(); spinWheel(null); });
document.getElementById('spinAgainBtn').addEventListener('click', () => { ensureAudio(); spinWheel(null); });
document.getElementById('removeWinnerBtn').addEventListener('click', () => {
  ensureAudio();
  if (lastWinnerIdx >= 0 && lastWinnerIdx < names.length && names.length > 1) {
    names.splice(lastWinnerIdx, 1);
    updateMembersBar();
    drawWheel();
  }
  spinWheel(null);
});
document.getElementById('closeModalBtn').addEventListener('click', () => {
  document.getElementById('winnerModal').classList.remove('open');
});
document.getElementById('soundToggle').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  document.getElementById('soundToggle').textContent = soundEnabled ? '🔊 Âm thanh: BẬT' : '🔇 Âm thanh: TẮT';
  if (soundEnabled) ensureAudio();
});

updateMembersBar();
drawWheel();

if (DATA.autoSpinOnLoad) {
  setTimeout(() => spinWheel(DATA.winnerIndex), 350);
}
</script>
</body>
</html>`;
}

function handleHttpRequest(req, res) {
  const urlPath = String((req && req.url) || '/').split('?')[0];
  if (urlPath === '/wheel' || urlPath === '/wheel/') {
    const html = renderWheelPage(
      {
        reason: 'Vòng quay nhân phẩm Hooti Fruitti',
        participants: DEFAULT_MEMBERS,
        winnerIndex: 0,
        channelName: 'General'
      },
      false
    );
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return true;
  }

  if (urlPath.startsWith('/wheel/')) {
    const id = urlPath.slice('/wheel/'.length).replace(/[^a-zA-Z0-9_-]/g, '');
    const spinData = spins.get(id) || {
      reason: 'Vòng quay nhân phẩm Hooti Fruitti',
      participants: DEFAULT_MEMBERS,
      winnerIndex: 0,
      channelName: 'General'
    };
    const html = renderWheelPage(spinData, Boolean(spins.has(id)));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return true;
  }

  return false;
}

module.exports = { createSpin, handleHttpRequest, renderWheelPage };
