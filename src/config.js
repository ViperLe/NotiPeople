'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config.json');

const DEFAULTS = {
  token: '',
  notifyChannelId: '',
  notifyChannelName: '',
  stayInVoiceChannelId: '',
  language: 'vi',
  ignoreBots: true,
  ignoreAfkChannel: true,
  notifyOnMove: true,
  mentionUser: false,
  useDiscordTts: false,
  voiceSpeak: false,
  voiceEngine: 'edge',
  edgeVoice: 'vi-VN-HoaiMyNeural',
  edgeVoiceEn: 'en-US-EmmaMultilingualNeural',
  voiceSpeakLang: 'vi',
  messages: {
    join: '🔊 **{user}** vừa vào kênh **{channel}**',
    leave: '🔇 **{user}** vừa rời kênh **{channel}**',
    move: '🔁 **{user}** chuyển từ **{from}** sang **{to}**'
  }
};

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function merge(base, override) {
  const out = { ...base };
  for (const key of Object.keys(override || {})) {
    const next = override[key];
    if (isPlainObject(next) && isPlainObject(base[key])) {
      out[key] = merge(base[key], next);
    } else if (next !== undefined) {
      out[key] = next;
    }
  }
  return out;
}

function loadConfig() {
  let raw = {};
  if (fs.existsSync(CONFIG_PATH)) {
    const text = fs.readFileSync(CONFIG_PATH, 'utf8');
    try {
      raw = JSON.parse(text);
    } catch (err) {
      throw new Error(
        'File config.json bi loi cu phap JSON (' + err.message + '). ' +
        'Thuong la thieu dau phay hoac thua dau ngoac. Mo lai file va sua, hoac xoa di de tao lai tu config.example.json'
      );
    }
  } else if (!process.env.DISCORD_TOKEN) {
    console.warn('[config] Khong tim thay config.json, dang dung cau hinh mac dinh (se khong chay duoc).');
  }

  const cfg = merge(DEFAULTS, raw);

  if (process.env.DISCORD_TOKEN) cfg.token = process.env.DISCORD_TOKEN;
  if (process.env.NOTIFY_CHANNEL_ID) cfg.notifyChannelId = process.env.NOTIFY_CHANNEL_ID;
  if (process.env.NOTIFY_CHANNEL_NAME) cfg.notifyChannelName = process.env.NOTIFY_CHANNEL_NAME;
  if (process.env.STAY_IN_VOICE_CHANNEL_ID) cfg.stayInVoiceChannelId = process.env.STAY_IN_VOICE_CHANNEL_ID;
  if (process.env.VOICE_SPEAK !== undefined) {
    cfg.voiceSpeak = /^(1|true|yes|on)$/i.test(String(process.env.VOICE_SPEAK).trim());
  }
  if (process.env.VOICE_ENGINE) cfg.voiceEngine = String(process.env.VOICE_ENGINE).trim();
  if (process.env.EDGE_VOICE) cfg.edgeVoice = String(process.env.EDGE_VOICE).trim();
  if (process.env.EDGE_VOICE_EN) cfg.edgeVoiceEn = String(process.env.EDGE_VOICE_EN).trim();

  cfg.token = String(cfg.token || '').trim();
  cfg.notifyChannelId = String(cfg.notifyChannelId || '').trim();
  cfg.notifyChannelName = String(cfg.notifyChannelName || '').trim();
  cfg.stayInVoiceChannelId = String(cfg.stayInVoiceChannelId || '').trim();

  return cfg;
}

module.exports = { loadConfig, CONFIG_PATH, ROOT };
