'use strict';

/**
 * Soundboard mini tao am thanh WAV 48kHz truc tiep trong RAM (0ms tai mang, khong can file ngoai)
 * + 1 so hieu ung meme TTS duoc cache san.
 */

const SAMPLE_RATE = 48000;
const wavCache = new Map();

const SOUNDS = {
  badumtss: { label: '🥁 Ba-Dum-Tss (trống tấu hài)', kind: 'wav' },
  sad: { label: '🎺 Sad Trombone (quê chữ ê kéo dài)', kind: 'wav' },
  airhorn: { label: '📢 MLG Airhorn (còi quẩy cực cháy)', kind: 'wav' },
  tada: { label: '🎉 Ta-Da (chiến thắng)', kind: 'wav' },
  votay: { label: '👏 Vỗ tay rộn ràng', kind: 'wav' },
  alert: { label: '🚨 Báo động đỏ', kind: 'wav' },
  bruh: {
    label: '🗿 Bruh (giọng trầm)',
    kind: 'tts',
    text: 'Bruh.',
    voiceEngine: 'edge',
    edgeVoice: 'en-US-AndrewMultilingualNeural'
  },
  cuoideu: {
    label: '🤣 Cười đểu (ha ha ha cười ỉa)',
    kind: 'tts',
    text: 'Ha ha ha ha, cười ỉa!',
    voiceEngine: 'edge',
    edgeVoice: 'en-US-EmmaMultilingualNeural'
  }
};

function encodeWavMono16(samples) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28); // ByteRate
  buf.writeUInt16LE(2, 32); // BlockAlign
  buf.writeUInt16LE(16, 34); // BitsPerSample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function makeSamples(durationSec) {
  return new Float32Array(Math.floor(SAMPLE_RATE * durationSec));
}

function addDrumHit(out, startSec, startFreq, endFreq, durSec, amp, noiseMix) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len && startIdx + i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const progress = i / len;
    const freq = startFreq + (endFreq - startFreq) * Math.pow(progress, 0.6);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * (6 / durSec));
    const tone = Math.sin(phase);
    const noise = (Math.random() * 2 - 1) * noiseMix;
    out[startIdx + i] += (tone * (1 - noiseMix) + noise) * env * amp;
  }
}

function addCymbal(out, startSec, durSec, amp) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let prev = 0;
  for (let i = 0; i < len && startIdx + i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 4.2);
    const white = Math.random() * 2 - 1;
    // High-pass shimmer
    const hp = white - prev * 0.85;
    prev = white;
    const metallic =
      Math.sin(2 * Math.PI * 3420 * t) * 0.2 +
      Math.sin(2 * Math.PI * 5180 * t) * 0.2 +
      Math.sin(2 * Math.PI * 6910 * t) * 0.15;
    out[startIdx + i] += (hp * 0.65 + metallic * 0.35) * env * amp;
  }
}

function addBrassNote(out, startSec, durSec, freqStart, freqEnd, amp) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len && startIdx + i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = i / len;
    const vibrato = p > 0.35 ? Math.sin(2 * Math.PI * 5.5 * t) * 4 : 0;
    const freq = freqStart + (freqEnd - freqStart) * p + vibrato;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.025);
    const release = p > 0.85 ? (1 - p) / 0.15 : 1;
    // Rich brass harmonics
    const wave =
      Math.sin(phase) * 0.55 +
      Math.sin(2 * phase) * 0.28 +
      Math.sin(3 * phase) * 0.15 +
      Math.sin(4 * phase) * 0.08;
    out[startIdx + i] += wave * attack * release * amp;
  }
}

function buildBadumtss() {
  const out = makeSamples(1.55);
  addDrumHit(out, 0.02, 165, 65, 0.22, 0.85, 0.22); // Ba
  addDrumHit(out, 0.24, 135, 52, 0.25, 0.9, 0.25); // Dum
  addCymbal(out, 0.48, 1.0, 0.65); // Tss
  return encodeWavMono16(out);
}

function buildSadTrombone() {
  const out = makeSamples(2.35);
  addBrassNote(out, 0.02, 0.38, 293.66, 286, 0.58); // D4
  addBrassNote(out, 0.44, 0.38, 277.18, 270, 0.58); // C#4
  addBrassNote(out, 0.86, 0.38, 261.63, 255, 0.58); // C4
  addBrassNote(out, 1.28, 1.0, 246.94, 212, 0.65); // B3 -> slide down
  return encodeWavMono16(out);
}

function buildAirhorn() {
  const out = makeSamples(1.65);
  const blasts = [
    [0.02, 0.16],
    [0.24, 0.16],
    [0.46, 1.05]
  ];
  for (const [start, dur] of blasts) {
    addBrassNote(out, start, dur, 480, 485, 0.38);
    addBrassNote(out, start, dur, 605, 610, 0.32);
    addBrassNote(out, start, dur, 725, 730, 0.22);
  }
  return encodeWavMono16(out);
}

function buildTada() {
  const out = makeSamples(1.55);
  // Ta (G4) -> Da! (C5 major chord)
  addBrassNote(out, 0.03, 0.18, 392.0, 392.0, 0.45);
  addBrassNote(out, 0.24, 1.15, 523.25, 523.25, 0.38); // C5
  addBrassNote(out, 0.24, 1.15, 659.25, 659.25, 0.3); // E5
  addBrassNote(out, 0.24, 1.15, 783.99, 783.99, 0.26); // G5
  addCymbal(out, 0.24, 0.75, 0.22);
  return encodeWavMono16(out);
}

function buildAlert() {
  const out = makeSamples(1.65);
  for (let k = 0; k < 3; k++) {
    const start = 0.03 + k * 0.52;
    addBrassNote(out, start, 0.24, 680, 1080, 0.52);
    addBrassNote(out, start + 0.24, 0.24, 1080, 680, 0.52);
  }
  return encodeWavMono16(out);
}

function buildVotay() {
  const out = makeSamples(2.0);
  // Nhieu tieng vo tay chong len nhau tu nhien
  for (let c = 0; c < 42; c++) {
    const start = 0.03 + (c / 42) * 1.65 + (Math.random() - 0.5) * 0.05;
    if (start < 0) continue;
    const startIdx = Math.floor(start * SAMPLE_RATE);
    const dur = 0.055 + Math.random() * 0.04;
    const len = Math.floor(dur * SAMPLE_RATE);
    const amp = 0.18 + Math.random() * 0.18;
    let bp = 0;
    for (let i = 0; i < len && startIdx + i < out.length; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 48);
      const n = Math.random() * 2 - 1;
      bp = bp * 0.55 + n * 0.45;
      out[startIdx + i] += bp * env * amp;
    }
  }
  return encodeWavMono16(out);
}

function getSoundWav(id) {
  if (wavCache.has(id)) return wavCache.get(id);
  let buf = null;
  if (id === 'badumtss') buf = buildBadumtss();
  else if (id === 'sad') buf = buildSadTrombone();
  else if (id === 'airhorn') buf = buildAirhorn();
  else if (id === 'tada') buf = buildTada();
  else if (id === 'alert') buf = buildAlert();
  else if (id === 'votay') buf = buildVotay();
  if (buf) wavCache.set(id, buf);
  return buf;
}

module.exports = { SOUNDS, getSoundWav };
