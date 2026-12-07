'use strict';

/**
 * Doc ten thanh tieng noi trong kenh voice (toi uu do tre thap):
 * - Dung Microsoft Edge Neural Multilingual (en-US-EmmaMultilingualNeural) doc chuan Viet - Anh,
 *   on dinh tren cloud (tranh loi ngat ket noi 4-10s cua vi-VN-HoaiMyNeural tren Render).
 * - Tai TTS ngay lap tuc song song voi ket noi voice + cache RAM (LRU) de lan sau phat tuc thi.
 * - Tai su dung AudioPlayer theo server + du phong nhanh sang Google TTS sau 3.5s.
 */

const { Readable } = require('stream');

let deps = null; // null = chua thu, false = thieu thu vien, object = san sang
let queue = Promise.resolve();
const stayChannels = new Map(); // guildId -> channel
const guildPlayers = new Map(); // guildId -> AudioPlayer
const audioCache = new Map(); // key -> Buffer (LRU)
const MAX_CACHE_ENTRIES = 200;
const EDGE_TIMEOUT_MS = 3500;
const STALE_EVENT_MS = 8000;

function loadDeps() {
  if (deps !== null) return deps;
  try {
    const voice = require('@discordjs/voice');
    let edgeTTS = null;
    try {
      edgeTTS = require('msedge-tts');
    } catch (_) {
      edgeTTS = null;
    }
    let googleTTS = null;
    try {
      googleTTS = require('google-tts-api');
    } catch (_) {
      googleTTS = null;
    }
    if (!edgeTTS && !googleTTS) {
      deps = false;
      return deps;
    }
    try {
      const ffmpegPath = require('ffmpeg-static');
      if (ffmpegPath) process.env.FFMPEG_PATH = ffmpegPath;
    } catch (_) {
      /* dung ffmpeg he thong neu co */
    }
    deps = { voice, edgeTTS, googleTTS };
  } catch (err) {
    deps = false;
  }
  return deps;
}

function isAvailable() {
  return loadDeps() !== false;
}

function hasEdgeNeural() {
  const d = loadDeps();
  return Boolean(d && d.edgeTTS);
}

/**
 * Lam sach cau doc de giong Neural phat am chuan tu Viet - Anh:
 * - Bo emoji va ky tu dac biet
 * - Tach tu CamelCase (VD: NotiPeople -> Noti People)
 * - Doi dau gach duoi/gach dung thanh khoang trang
 */
function cleanSpeechText(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[_|]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function cacheGet(key) {
  if (!audioCache.has(key)) return null;
  const val = audioCache.get(key);
  audioCache.delete(key);
  audioCache.set(key, val);
  return val;
}

function cacheSet(key, buf) {
  if (!buf || !buf.length) return;
  if (audioCache.has(key)) audioCache.delete(key);
  audioCache.set(key, buf);
  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldest = audioCache.keys().next().value;
    audioCache.delete(oldest);
  }
}

function countHumans(channel) {
  if (!channel || !channel.members) return 0;
  return channel.members.filter((m) => m && m.user && !m.user.bot).size;
}

function getOrCreatePlayer(guildId, connection, voice) {
  let player = guildPlayers.get(guildId);
  if (!player) {
    player = voice.createAudioPlayer();
    guildPlayers.set(guildId, player);
  }
  connection.subscribe(player);
  return player;
}

function connectToChannel(channel, d, keepConnected) {
  const { voice } = d;
  const guildId = channel.guild.id;
  let connection = voice.getVoiceConnection(guildId);

  if (
    connection &&
    connection.state.status !== voice.VoiceConnectionStatus.Destroyed &&
    connection.joinConfig.channelId === channel.id
  ) {
    return connection;
  }

  connection = voice.joinVoiceChannel({
    channelId: channel.id,
    guildId,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: false
  });

  connection.on('error', (err) => {
    console.error('[voice] Loi ket noi voice:', err && err.message ? err.message : err);
  });

  if (keepConnected) {
    stayChannels.set(guildId, channel);
    connection.on(voice.VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          voice.entersState(connection, voice.VoiceConnectionStatus.Signalling, 5_000),
          voice.entersState(connection, voice.VoiceConnectionStatus.Connecting, 5_000)
        ]);
      } catch (_) {
        try {
          connection.destroy();
        } catch (__) {}
        const target = stayChannels.get(guildId);
        if (target) {
          console.log('[voice] Mat ket noi, dang tu dong vao lai kenh ' + target.name + '...');
          setTimeout(() => {
            joinAndStay(target).catch(() => {});
          }, 5_000);
        }
      }
    });
  }

  return connection;
}

/**
 * Cho bot vao truc san trong 1 kenh voice (giu ket noi 24/7).
 */
async function joinAndStay(channel) {
  const d = loadDeps();
  if (!d || !channel) return false;

  const { voice } = d;
  try {
    const connection = connectToChannel(channel, d, true);
    await voice.entersState(connection, voice.VoiceConnectionStatus.Ready, 15_000);
    console.log('[voice] Da vao truc kenh voice: ' + channel.name + ' (' + channel.id + ')');
    return true;
  } catch (err) {
    console.error('[voice] Khong vao truc duoc kenh voice:', err && err.message ? err.message : err);
    return false;
  }
}

/**
 * Roi khoi kenh voice trong server (dung khi khong con nguoi dung nao).
 */
function leaveGuild(guildId) {
  const d = loadDeps();
  if (!d || !guildId) return false;
  stayChannels.delete(guildId);
  const player = guildPlayers.get(guildId);
  if (player) {
    try {
      player.stop(true);
    } catch (_) {}
  }
  const connection = d.voice.getVoiceConnection(guildId);
  if (connection && connection.state.status !== d.voice.VoiceConnectionStatus.Destroyed) {
    try {
      connection.destroy();
      console.log('[voice] Khong con nguoi trong phong -> bot da tu dong roi kenh voice.');
      return true;
    } catch (_) {}
  }
  return false;
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + ' qua ' + ms + 'ms')), ms);
    })
  ]);
}

async function synthesizeEdge(edgeTTS, voiceName, sentence) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = edgeTTS;
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: EDGE_TIMEOUT_MS,
    synthesisTimeoutMs: EDGE_TIMEOUT_MS
  });
  const format = voiceName.startsWith('vi-')
    ? OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS
    : OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;

  try {
    const run = async () => {
      await tts.setMetadata(voiceName, format);
      const { audioStream } = tts.toStream(sentence);
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      const buf = Buffer.concat(chunks);
      if (!buf.length) throw new Error('Edge TTS tra ve audio rong');
      return buf;
    };
    return await withTimeout(run(), EDGE_TIMEOUT_MS, 'Edge TTS (' + voiceName + ')');
  } finally {
    try {
      tts.close();
    } catch (_) {}
  }
}

async function synthesizeGoogle(googleTTS, sentence, lang) {
  const url = googleTTS.getAudioUrl(sentence, {
    lang: lang || 'vi',
    slow: false,
    host: 'https://translate.google.com'
  });
  const res = await withTimeout(
    fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }),
    4000,
    'Google TTS'
  );
  if (!res.ok) {
    throw new Error('Google TTS tra ve HTTP ' + res.status);
  }
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

function resolvePrimaryEdgeVoice(options) {
  const configured = options && options.edgeVoice;
  const multilingual = (options && options.edgeVoiceEn) || 'en-US-EmmaMultilingualNeural';
  // vi-VN-HoaiMyNeural thuong bi Bing dong ket noi tren cloud -> uu tien giong Multilingual on dinh & nhanh
  if (!configured || configured === 'vi-VN-HoaiMyNeural') {
    return multilingual;
  }
  return configured;
}

async function synthesizeAudio(sentence, lang, d, options) {
  const engine = (options && options.voiceEngine) || 'edge';
  const primaryVoice = resolvePrimaryEdgeVoice(options);
  const cacheKey = engine + '|' + primaryVoice + '|' + sentence;

  const cached = cacheGet(cacheKey);
  if (cached) {
    return { buffer: cached, fromCache: true };
  }

  if (engine === 'edge' && d.edgeTTS) {
    try {
      const buf = await synthesizeEdge(d.edgeTTS, primaryVoice, sentence);
      cacheSet(cacheKey, buf);
      return { buffer: buf, fromCache: false };
    } catch (err) {
      console.warn('[voice] Edge TTS (' + primaryVoice + ') cham/loi, dung Google TTS:', err && err.message ? err.message : err);
    }
  }

  if (d.googleTTS) {
    const buf = await synthesizeGoogle(d.googleTTS, sentence, lang);
    cacheSet(cacheKey, buf);
    return { buffer: buf, fromCache: false };
  }

  throw new Error('Khong co bo TTS kha dung');
}

/**
 * Doc 1 cau trong kenh voice voi do tre toi thieu:
 * Bat dau tai TTS NGAY LAP TUC (truoc ca khi toi luot trong hang doi) va song song voi ket noi voice.
 */
function speak(channel, text, lang = 'vi', options = {}) {
  const d = loadDeps();
  if (!d || !channel) return Promise.resolve(false);

  const sentence = cleanSpeechText(text);
  if (!sentence) return Promise.resolve(false);

  const startedAt = Date.now();
  const keepConnected = Boolean(options && options.keepConnected) || stayChannels.has(channel.guild.id);

  // Kiem tra nhanh: neu phong da trong va khong truc 24/7 thi khong tai TTS
  if (!keepConnected && countHumans(channel) === 0) {
    leaveGuild(channel.guild.id);
    return Promise.resolve(false);
  }

  // Khoi chay ket noi voice va tai audio SONG SONG ngay lap tuc
  let connectionPromise;
  try {
    const connection = connectToChannel(channel, d, keepConnected);
    connectionPromise =
      connection.state.status === d.voice.VoiceConnectionStatus.Ready
        ? Promise.resolve(connection)
        : d.voice.entersState(connection, d.voice.VoiceConnectionStatus.Ready, 10_000).then(() => connection);
  } catch (err) {
    console.error('[voice] Khong vao duoc kenh voice:', err && err.message ? err.message : err);
    return Promise.resolve(false);
  }

  const audioPromise = synthesizeAudio(sentence, lang, d, options).catch((err) => {
    console.error('[voice] Khong tao duoc audio TTS:', err && err.message ? err.message : err);
    return null;
  });

  queue = queue
    .then(() =>
      playPrepared({
        channel,
        d,
        keepConnected,
        startedAt,
        connectionPromise,
        audioPromise
      })
    )
    .catch((err) => {
      console.error('[voice] Loi phat tieng:', err && err.message ? err.message : err);
      return false;
    });

  return queue;
}

async function playPrepared({ channel, d, keepConnected, startedAt, connectionPromise, audioPromise }) {
  const { voice } = d;

  // Bo qua su kien qua cu (>8s) khi nhieu nguoi vao/ra lien tuc
  if (Date.now() - startedAt > STALE_EVENT_MS) {
    return false;
  }

  if (!keepConnected && countHumans(channel) === 0) {
    leaveGuild(channel.guild.id);
    return false;
  }

  let connection;
  let ttsResult;
  try {
    [connection, ttsResult] = await Promise.all([connectionPromise, audioPromise]);
  } catch (err) {
    console.error('[voice] Loi chuan bi phat voice:', err && err.message ? err.message : err);
    return false;
  }

  if (!connection || !ttsResult || !ttsResult.buffer) return false;
  if (!keepConnected && countHumans(channel) === 0) {
    leaveGuild(channel.guild.id);
    return false;
  }

  const latencyMs = Date.now() - startedAt;
  console.log('[voice] San sang phat sau ' + latencyMs + 'ms (cache=' + ttsResult.fromCache + ')');

  return new Promise((resolve) => {
    let player;
    let finished = false;
    let safetyTimer = null;

    const cleanup = (ok) => {
      if (finished) return;
      finished = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      if (player) {
        player.off(voice.AudioPlayerStatus.Idle, onIdle);
        player.off('error', onError);
      }
      if (!keepConnected) {
        setTimeout(() => {
          if (countHumans(channel) === 0) leaveGuild(channel.guild.id);
        }, 1200);
      }
      resolve(ok);
    };

    const onIdle = () => cleanup(true);
    const onError = (err) => {
      console.error('[voice] Loi player:', err && err.message ? err.message : err);
      cleanup(false);
    };

    try {
      player = getOrCreatePlayer(channel.guild.id, connection, voice);
      const stream = Readable.from(ttsResult.buffer);
      const resource = voice.createAudioResource(stream, {
        inputType: voice.StreamType ? voice.StreamType.Arbitrary : undefined
      });

      safetyTimer = setTimeout(() => cleanup(true), 12_000);
      player.once(voice.AudioPlayerStatus.Idle, onIdle);
      player.once('error', onError);
      player.play(resource);
    } catch (err) {
      console.error('[voice] Loi phat audio:', err && err.message ? err.message : err);
      cleanup(false);
    }
  });
}

module.exports = { speak, joinAndStay, leaveGuild, countHumans, isAvailable, hasEdgeNeural, cleanSpeechText };
