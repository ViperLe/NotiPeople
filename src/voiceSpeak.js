'use strict';

/**
 * Doc ten thanh tieng noi trong kenh voice + ho tro truc kenh 24/7.
 * Su dung Microsoft Edge Neural TTS (giong doc tu nhien Viet - Anh)
 * va tu dong du phong sang Google TTS neu can.
 */

const { Readable } = require('stream');

let deps = null; // null = chua thu, false = thieu thu vien, object = san sang
let queue = Promise.resolve();
const stayChannels = new Map(); // guildId -> channel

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
 * - Doi dau gach duoi/cham thanh khoang trang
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

function hasVietnameseChars(text) {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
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
 * Doc 1 cau trong kenh voice.
 * Tra ve Promise<boolean> thanh cong hay khong, khong bao gio throw.
 */
function speak(channel, text, lang = 'vi', options = {}) {
  const d = loadDeps();
  if (!d || !channel) return Promise.resolve(false);

  const sentence = cleanSpeechText(text);
  if (!sentence) return Promise.resolve(false);

  queue = queue
    .then(() => playOnce(channel, sentence, lang, d, options))
    .catch((err) => {
      console.error('[voice] Loi phat tieng:', err && err.message ? err.message : err);
      return false;
    });

  return queue;
}

async function synthesizeEdge(edgeTTS, voiceName, sentence) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = edgeTTS;
  const tts = new MsEdgeTTS();
  // Giong vi-VN on dinh nhat voi webm-24khz-16bit-mono-opus (chat luong cao, phat truc tiep)
  const format = voiceName.startsWith('vi-')
    ? OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS
    : OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;

  try {
    await tts.setMetadata(voiceName, format);
    const { audioStream } = tts.toStream(sentence);
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    if (!buf.length) throw new Error('Edge TTS tra ve audio rong');
    return buf;
  } finally {
    try {
      tts.close();
    } catch (_) {}
  }
}

async function synthesizeGoogle(googleTTS, sentence, lang) {
  const url = googleTTS.getAudioUrl(sentence, {
    lang,
    slow: false,
    host: 'https://translate.google.com'
  });
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) {
    throw new Error('Google TTS tra ve HTTP ' + res.status);
  }
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

async function synthesizeAudio(sentence, lang, d, options) {
  const engine = (options && options.voiceEngine) || 'edge';
  const viVoice = (options && options.edgeVoice) || 'vi-VN-HoaiMyNeural';
  const enVoice = (options && options.edgeVoiceEn) || 'en-US-EmmaMultilingualNeural';

  if (engine === 'edge' && d.edgeTTS) {
    const primaryVoice =
      hasVietnameseChars(sentence) || lang === 'vi' ? viVoice : enVoice;
    const fallbackVoice = primaryVoice === viVoice ? enVoice : viVoice;

    try {
      return await synthesizeEdge(d.edgeTTS, primaryVoice, sentence);
    } catch (err1) {
      console.warn('[voice] Edge TTS (' + primaryVoice + ') loi, thu giong du phong:', err1 && err1.message ? err1.message : err1);
      try {
        return await synthesizeEdge(d.edgeTTS, fallbackVoice, sentence);
      } catch (err2) {
        console.warn('[voice] Edge TTS du phong loi, chuyen sang Google TTS:', err2 && err2.message ? err2.message : err2);
      }
    }
  }

  if (d.googleTTS) {
    return synthesizeGoogle(d.googleTTS, sentence, lang);
  }

  throw new Error('Khong co bo TTS kha dung');
}

function countHumans(channel) {
  if (!channel || !channel.members) return 0;
  return channel.members.filter((m) => m && m.user && !m.user.bot).size;
}

/**
 * Roi khoi kenh voice trong server (dung khi khong con nguoi dung nao).
 */
function leaveGuild(guildId) {
  const d = loadDeps();
  if (!d || !guildId) return false;
  stayChannels.delete(guildId);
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

async function playOnce(channel, sentence, lang, d, options) {
  const { voice } = d;
  const keepConnected = Boolean(options && options.keepConnected) || stayChannels.has(channel.guild.id);

  // Neu khong bat truc 24/7 va phong khong con ai thi tu dong out, khong join vao phong trong
  if (!keepConnected && countHumans(channel) === 0) {
    leaveGuild(channel.guild.id);
    return false;
  }

  let connection;
  try {
    connection = connectToChannel(channel, d, keepConnected);
    if (connection.state.status !== voice.VoiceConnectionStatus.Ready) {
      await voice.entersState(connection, voice.VoiceConnectionStatus.Ready, 15_000);
    }
  } catch (err) {
    console.error('[voice] Khong vao duoc kenh voice:', err && err.message ? err.message : err);
    return false;
  }

  let audioBuffer;
  try {
    audioBuffer = await synthesizeAudio(sentence, lang, d, options);
  } catch (err) {
    console.error('[voice] Khong tao duoc audio TTS:', err && err.message ? err.message : err);
    return false;
  }

  return new Promise((resolve) => {
    let player;
    let finished = false;
    let safetyTimer = null;

    const cleanup = (ok) => {
      if (finished) return;
      finished = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      try {
        player && player.stop();
      } catch (_) {}
      if (!keepConnected) {
        try {
          setTimeout(() => {
            if (countHumans(channel) === 0) leaveGuild(channel.guild.id);
          }, 800);
        } catch (_) {}
      }
      resolve(ok);
    };

    try {
      player = voice.createAudioPlayer();
      connection.subscribe(player);

      const stream = Readable.from(audioBuffer);
      const resource = voice.createAudioResource(stream, {
        inputType: voice.StreamType ? voice.StreamType.Arbitrary : undefined
      });

      safetyTimer = setTimeout(() => cleanup(true), 15_000);
      player.on(voice.AudioPlayerStatus.Idle, () => cleanup(true));
      player.on('error', (err) => {
        console.error('[voice] Loi player:', err && err.message ? err.message : err);
        cleanup(false);
      });
      player.play(resource);
    } catch (err) {
      console.error('[voice] Loi phat audio:', err && err.message ? err.message : err);
      cleanup(false);
    }
  });
}

module.exports = { speak, joinAndStay, leaveGuild, countHumans, isAvailable, hasEdgeNeural, cleanSpeechText };
