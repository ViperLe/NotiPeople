'use strict';

const { stripMarkdown } = require('./voiceLogic');

function normalizeChannelName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function resolveNotifyChannel(guild, config) {
  if (!guild || !guild.channels) return null;

  if (config.notifyChannelId) {
    // Uu tien lay tu cache de khong ton thoi gian goi REST
    const cached =
      guild.channels.cache && typeof guild.channels.cache.get === 'function'
        ? guild.channels.cache.get(config.notifyChannelId)
        : null;
    if (cached && typeof cached.isTextBased === 'function' && cached.isTextBased()) {
      return cached;
    }

    try {
      const ch =
        typeof guild.channels.fetch === 'function'
          ? await guild.channels.fetch(config.notifyChannelId).catch(() => null)
          : null;
      if (ch && typeof ch.isTextBased === 'function' && ch.isTextBased()) {
        return ch;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  if (config.notifyChannelName) {
    const target = normalizeChannelName(config.notifyChannelName);
    const findIn = (col) =>
      col && typeof col.find === 'function'
        ? col.find(
            (c) =>
              c &&
              typeof c.isTextBased === 'function' &&
              c.isTextBased() &&
              !c.isVoiceBased?.() &&
              normalizeChannelName(c.name) === target
          )
        : null;

    const fromCache = findIn(guild.channels.cache);
    if (fromCache) return fromCache;

    try {
      const collection =
        typeof guild.channels.fetch === 'function'
          ? await guild.channels.fetch().catch(() => null)
          : null;
      return findIn(collection);
    } catch (_) {
      return null;
    }
  }

  return null;
}

/**
 * Gui thong bao ra kenh chu + doc thanh tieng SONG SONG trong kenh voice de giam do tre toi da.
 * Khong bao gio throw: tra ve { sent, reason } de bot khong chet vi 1 su kien loi.
 */
async function sendVoiceNotify(options) {
  const { guild, member, result, config, speak, leave } = options;

  if (!guild || !result || !result.text) return { sent: false, reason: 'no-input' };

  // Khoi chay giong noi NGAY LAP TUC (khong cho gui xong tin nhan chu)
  const triggerSpeak = async () => {
    if (!config.voiceSpeak) return;

    let vc = result.channelObject;
    if (config.stayInVoiceChannelId && guild && guild.channels) {
      const cachedVc =
        guild.channels.cache && typeof guild.channels.cache.get === 'function'
          ? guild.channels.cache.get(config.stayInVoiceChannelId)
          : null;
      if (cachedVc) {
        vc = cachedVc;
      } else if (typeof guild.channels.fetch === 'function') {
        const stayVc = await guild.channels.fetch(config.stayInVoiceChannelId).catch(() => null);
        if (stayVc) vc = stayVc;
      }
    }

    // Neu khong bat truc 24/7 va nguoi cuoi cung vua roi phong -> out ngay, khong doc cho phong trong
    if (!config.stayInVoiceChannelId && result.kind === 'leave' && vc && vc.members) {
      const humans = vc.members.filter((m) => m && m.user && !m.user.bot).size;
      if (humans === 0) {
        if (typeof leave === 'function') leave(guild.id);
        return;
      }
    }

    if (vc && typeof speak === 'function') {
      const spokenLine = result.speechText ? stripMarkdown(result.speechText) : stripMarkdown(result.text);
      try {
        speak(vc, spokenLine, config.voiceSpeakLang, {
          keepConnected: Boolean(config.stayInVoiceChannelId),
          voiceEngine: config.voiceEngine,
          edgeVoice: config.edgeVoice,
          edgeVoiceEn: config.edgeVoiceEn,
          language: config.language
        });
      } catch (_) {
        /* doc tieng loi thi bo qua */
      }
    }
  };

  // Kich hoat voice song song ngay tu dau
  const speakPromise = triggerSpeak();

  const channel = await resolveNotifyChannel(guild, config);

  if (!channel || typeof channel.isTextBased !== 'function' || !channel.isTextBased()) {
    if (config.notifyChannelId) {
      console.warn(
        '[bot] Khong tim thay kenh chu co ID ' +
          config.notifyChannelId +
          '. Kiem tra lai notifyChannelId va quyen "View Channel / Send Messages" cua bot.'
      );
    } else if (config.notifyChannelName) {
      console.warn(
        '[bot] Chua tim thay kenh chu #' +
          config.notifyChannelName +
          '. Hay tao kenh nay trong Discord de bot gui thong bao chu (van dang doc giong noi binh thuong).'
      );
    }
    await speakPromise;
    return { sent: false, reason: 'channel-not-found' };
  }

  let content = result.text;
  if (config.mentionUser && member && member.id) content = '<@' + member.id + '> ' + result.text;

  const payload = {
    content,
    allowedMentions: { parse: config.mentionUser ? ['users'] : [] }
  };
  if (config.useDiscordTts) payload.tts = true;

  try {
    await channel.send(payload);
  } catch (err) {
    console.error('[bot] Khong gui duoc tin nhan:', err && err.message ? err.message : err);
    await speakPromise;
    return { sent: false, reason: 'send-failed' };
  }

  await speakPromise;
  return { sent: true };
}

module.exports = { sendVoiceNotify, resolveNotifyChannel, normalizeChannelName };
