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
  if (!info || !info.url) return null;

  if (soundCache.has(id)) return soundCache.get(id);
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
    console.log('[soundboard] Da cache san ' + ok + '/' + Object.keys(SOUNDS).length + ' hieu ung MyInstants trong RAM.');
  });
}

// Tu dong preload ngam sau khi module duoc nap
setTimeout(preloadSounds, 2000);

module.exports = { SOUNDS, getSoundBuffer, preloadSounds };
