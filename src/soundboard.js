'use strict';

/**
 * Soundboard meme lay truc tiep tu nguon uy tin MyInstants (12 hieu ung MP3 pho bien nhat)
 * + tu dong preload & cache vao RAM (~460 KB tong cong) de phat tuc thi khong do tre!
 */

const soundCache = new Map(); // id -> Buffer
const inflight = new Map(); // id -> Promise<Buffer|null>

const SOUNDS = {
  bruh: {
    label: '🗿 Bruh (meme huyền thoại)',
    url: 'https://www.myinstants.com/media/sounds/movie_1.mp3'
  },
  vine_boom: {
    label: '💥 Vine Boom (giật mình cực gắt)',
    url: 'https://www.myinstants.com/media/sounds/vine-boom.mp3'
  },
  badumtss: {
    label: '🥁 Ba-Dum-Tss (trống tấu hài)',
    url: 'https://www.myinstants.com/media/sounds/badumtss.mp3'
  },
  sad: {
    label: '🎺 Sad Trombone (quê chữ ê kéo dài)',
    url: 'https://www.myinstants.com/media/sounds/sadtrombone.swf.mp3'
  },
  airhorn: {
    label: '📢 MLG Airhorn (còi quẩy cực cháy)',
    url: 'https://www.myinstants.com/media/sounds/mlg-airhorn.mp3'
  },
  tada: {
    label: '🎉 Ta-Da (kèn chiến thắng)',
    url: 'https://www.myinstants.com/media/sounds/ta-da_yrvBrlS.mp3'
  },
  votay: {
    label: '👏 Vỗ tay rộn ràng',
    url: 'https://www.myinstants.com/media/sounds/applause.mp3'
  },
  bonk: {
    label: '🔨 Bonk! (gõ đầu tỉnh ngủ)',
    url: 'https://www.myinstants.com/media/sounds/bonk-sound-effect.mp3'
  },
  emotional: {
    label: '💀 Emotional Damage!',
    url: 'https://www.myinstants.com/media/sounds/emotional-damage-meme.mp3'
  },
  fbi: {
    label: '🚨 FBI Open Up!',
    url: 'https://www.myinstants.com/media/sounds/fbi-open-up-sfx.mp3'
  },
  crickets: {
    label: '🦗 Tiếng dế kêu (im lặng quê độ)',
    url: 'https://www.myinstants.com/media/sounds/crickets.swf.mp3'
  },
  wow: {
    label: '✨ Anime Wow!',
    url: 'https://www.myinstants.com/media/sounds/anime-wow-sound-effect.mp3'
  }
};

const fs = require('node:fs');
const voiceClipPath = '/etc/secrets/notipeople-voice-clips.json';
const voiceClipLabels = {
  'chao-anh-em': '🎙️ Độ Mixi AI - Chào anh em',
  'dong-du': '🎙️ Độ Mixi AI - Đông đủ rồi',
  'tam-biet': '🎙️ Độ Mixi AI - Tạm biệt'
};

function loadVoiceClips() {
  try {
    if (fs.statSync(voiceClipPath).size > 400_000) {
      throw new Error('Voice clip configuration exceeds its size limit');
    }
    const clips = JSON.parse(fs.readFileSync(voiceClipPath, 'utf8'));
    const entries = Object.entries(voiceClipLabels).map(([id, label]) => {
      const base64 = clips[id];
      if (typeof base64 !== 'string' || base64.length > 90_000 ||
          base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
        throw new Error('Invalid audio for ' + id);
      }
      const buffer = Buffer.from(base64, 'base64');
      const isMp3 = buffer.subarray(0, 3).toString() === 'ID3' ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
      if (buffer.length < 2000 || !isMp3) throw new Error('Invalid MP3 for ' + id);
      return { id: 'mixi-' + id, label, buffer };
    });
    for (const { id, label, buffer } of entries) {
      SOUNDS[id] = { label };
      soundCache.set(id, buffer);
    }
    console.log('[soundboard] Loaded ' + entries.length + ' AI voice clips.');
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('[soundboard] ' + error.message);
  }
}

loadVoiceClips();

async function fetchMp3(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ab = await res.arrayBuffer();
    const buf = Buffer.from(ab);
    if (!buf.length) throw new Error('Empty audio');
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

async function getSoundBuffer(id) {
  const info = SOUNDS[id];
  if (!info) return null;

  if (soundCache.has(id)) return soundCache.get(id);
  if (!info.url) return null;
  if (inflight.has(id)) return inflight.get(id);

  const p = fetchMp3(info.url)
    .then((buf) => {
      soundCache.set(id, buf);
      return buf;
    })
    .catch((err) => {
      console.error('[soundboard] Loi tai am thanh ' + id + ':', err && err.message ? err.message : err);
      return null;
    })
    .finally(() => {
      inflight.delete(id);
    });

  inflight.set(id, p);
  return p;
}

/**
 * Tai san toan bo 12 file MP3 nhe vao RAM (~460 KB) de khi bam /sound la phat ngay tuc thi.
 */
function preloadSounds() {
  Promise.allSettled(Object.keys(SOUNDS).map((id) => getSoundBuffer(id))).then((results) => {
    const ok = results.filter((r) => r.status === 'fulfilled' && r.value).length;
    console.log('[soundboard] Da cache san ' + ok + '/' + Object.keys(SOUNDS).length + ' hieu ung trong RAM.');
  });
}

// Tu dong preload ngam sau khi module duoc nap
setTimeout(preloadSounds, 2000);

module.exports = { SOUNDS, getSoundBuffer, preloadSounds };
