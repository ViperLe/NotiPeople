'use strict';

/**
 * He thong luu tru Kinh te Hooti Xu (💶) + Hu Jackpot Chung + Nhat ky bien dong so du (#📊│biến-động-số-dư).
 * Tu dong sao luu len 1 tin nhan dinh kem JSON tai #📊│biến-động-số-dư de KHONG MAT XU khi Render restart!
 */

const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const CASINO_LOBBY_CHANNEL_ID = process.env.CASINO_LOBBY_CHANNEL_ID || '1579802987327525025'; // 🎰│sảnh-sòng-bạc
const CASINO_GRIND_CHANNEL_ID = process.env.CASINO_GRIND_CHANNEL_ID || '1579802989101715458'; // 💵│cày-tiền-và-cướp
const BALANCE_LOG_CHANNEL_ID = process.env.BALANCE_LOG_CHANNEL_ID || '1579802991064653874'; // 📊│biến-động-số-dư

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'casino-state.json');

const STARTING_CASH = 10_000;
const BASE_JACKPOT = 100_000;
const CURRENCY_ICON = '💶';
const CURRENCY_NAME = 'Hooti Xu';
const BACKUP_MARKER = '💾 **[HỆ THỐNG]** Sao lưu tự động dữ liệu Ngân Hàng Hooti Fruitti';

let state = {
  users: {}, // `${guildId}:${userId}` -> profile
  jackpots: {} // guildId -> number
};

let localDirty = false;
let discordDirty = false;
let backupMessageId = null;
let discordClientRef = null;
let syncTimer = null;

function ensureDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (_) {}
}

function loadLocal() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        state.users = parsed.users || {};
        state.jackpots = parsed.jackpots || {};
      }
    }
  } catch (err) {
    console.warn('[casinoStore] Khong doc duoc file local:', err && err.message ? err.message : err);
  }
}

loadLocal();

function saveLocalNow() {
  if (!localDirty) return;
  localDirty = false;
  try {
    ensureDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (_) {}
}

function markDirty() {
  localDirty = true;
  discordDirty = true;
  setTimeout(saveLocalNow, 1500);
}

/**
 * Khoi phuc du lieu tu tin nhan sao luu gan nhat tai #📊│biến-động-số-dư (neu container vua redeploy).
 */
async function initStore(client) {
  discordClientRef = client;
  try {
    const logCh = await client.channels.fetch(BALANCE_LOG_CHANNEL_ID).catch(() => null);
    if (!logCh || typeof logCh.messages?.fetch !== 'function') return;

    const recent = await logCh.messages.fetch({ limit: 40 }).catch(() => null);
    if (recent) {
      const backupMsg = recent.find(
        (m) =>
          m.author &&
          client.user &&
          m.author.id === client.user.id &&
          typeof m.content === 'string' &&
          m.content.startsWith(BACKUP_MARKER)
      );
      if (backupMsg) {
        backupMessageId = backupMsg.id;
        const att = backupMsg.attachments && backupMsg.attachments.first();
        if (att && att.url && Object.keys(state.users).length === 0) {
          const res = await fetch(att.url);
          if (res.ok) {
            const remote = await res.json();
            if (remote && typeof remote === 'object') {
              state.users = remote.users || {};
              state.jackpots = remote.jackpots || {};
              console.log(
                '[casinoStore] Da khoi phuc du lieu ' +
                  Object.keys(state.users).length +
                  ' nguoi choi tu sao luu Discord!'
              );
              localDirty = true;
              saveLocalNow();
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[casinoStore] Loi khoi phuc sao luu Discord:', err && err.message ? err.message : err);
  }

  if (!syncTimer) {
    syncTimer = setInterval(() => {
      syncBackupToDiscord().catch(() => {});
    }, 25_000);
  }
}

async function syncBackupToDiscord() {
  if (!discordDirty || !discordClientRef) return;
  discordDirty = false;
  try {
    const logCh = await discordClientRef.channels.fetch(BALANCE_LOG_CHANNEL_ID).catch(() => null);
    if (!logCh) return;

    const buf = Buffer.from(JSON.stringify(state), 'utf8');
    const file = new AttachmentBuilder(buf, { name: 'hooti-bank-db.json' });
    const count = Object.keys(state.users).length;
    const content =
      BACKUP_MARKER +
      ' • `' +
      count +
      ' ví` • Cập nhật <t:' +
      Math.floor(Date.now() / 1000) +
      ':R>';

    if (backupMessageId) {
      const msg = await logCh.messages.fetch(backupMessageId).catch(() => null);
      if (msg) {
        await msg.edit({ content, files: [file] });
        return;
      }
    }
    const sent = await logCh.send({ content, files: [file] });
    backupMessageId = sent.id;
  } catch (err) {
    discordDirty = true;
    console.warn('[casinoStore] Loi sao luu len Discord:', err && err.message ? err.message : err);
  }
}

function getProfile(guildId, userId, displayName) {
  const key = guildId + ':' + userId;
  let p = state.users[key];
  if (!p) {
    p = {
      guildId,
      userId,
      name: displayName || 'Thành viên',
      cash: STARTING_CASH,
      bank: 0,
      dailyStreak: 0,
      lastDaily: 0,
      lastWork: 0,
      lastCrime: 0,
      lastHustle: 0,
      lastRob: 0,
      lastBailout: 0,
      totalWon: 0,
      totalLost: 0,
      gamesPlayed: 0,
      vipItems: []
    };
    state.users[key] = p;
    markDirty();
  } else if (displayName && p.name !== displayName) {
    p.name = displayName;
  }
  if (!Array.isArray(p.vipItems)) p.vipItems = [];
  if (typeof p.cash !== 'number' || !Number.isFinite(p.cash)) p.cash = 0;
  if (typeof p.bank !== 'number' || !Number.isFinite(p.bank)) p.bank = 0;
  return p;
}

function getJackpot(guildId) {
  const val = state.jackpots[guildId];
  if (typeof val !== 'number' || !Number.isFinite(val) || val < BASE_JACKPOT) {
    state.jackpots[guildId] = BASE_JACKPOT;
    markDirty();
  }
  return Math.floor(state.jackpots[guildId]);
}

function addJackpot(guildId, amount) {
  const cur = getJackpot(guildId);
  const add = Math.max(0, Math.floor(amount));
  state.jackpots[guildId] = cur + add;
  markDirty();
  return state.jackpots[guildId];
}

function claimJackpot(guildId) {
  const won = getJackpot(guildId);
  state.jackpots[guildId] = BASE_JACKPOT;
  markDirty();
  return won;
}

function formatMoney(n) {
  const v = Math.floor(Number(n) || 0);
  return v.toLocaleString('en-US') + ' ' + CURRENCY_ICON;
}

function parseBet(raw, availableCash) {
  const cash = Math.max(0, Math.floor(Number(availableCash) || 0));
  if (raw === null || raw === undefined) return { error: '❌ Hãy nhập số xu muốn cược!' };
  const s = String(raw).trim().toLowerCase().replace(/[,_.\s]+/g, (m) => (m === '.' ? '.' : ''));

  if (!s) return { error: '❌ Hãy nhập số xu muốn cược!' };
  if (s === 'all' || s === 'allin' || s === 'tat' || s === 'max') {
    if (cash < 100) return { error: '❌ Ví tiền mặt của bạn còn dưới **100 ' + CURRENCY_ICON + '** — gõ `/kiemtien` hoặc rút Bank trước nhé!' };
    return { amount: cash };
  }
  if (s === 'half' || s === '50%' || s === 'nua') {
    const amt = Math.floor(cash / 2);
    if (amt < 100) return { error: '❌ Một nửa ví hiện chưa đủ mức cược tối thiểu **100 ' + CURRENCY_ICON + '**!' };
    return { amount: amt };
  }

  let mult = 1;
  let numStr = s;
  if (numStr.endsWith('k')) {
    mult = 1_000;
    numStr = numStr.slice(0, -1);
  } else if (numStr.endsWith('m')) {
    mult = 1_000_000;
    numStr = numStr.slice(0, -1);
  }

  const parsed = Number(numStr);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { error: '❌ Số tiền không hợp lệ! Ví dụ hợp lệ: `500`, `5k`, `50%`, `all`.' };
  }
  const amount = Math.floor(parsed * mult);
  if (amount < 100) {
    return { error: '❌ Mức cược tối thiểu là **100 ' + CURRENCY_ICON + '** nhé!' };
  }
  if (amount > cash) {
    return {
      error:
        '💸 Ví tiền mặt bạn chỉ còn **' +
        formatMoney(cash) +
        '** (không đủ đặt **' +
        formatMoney(amount) +
        '**). Rút thêm từ Bank bằng `/bank rut` hoặc cày thêm với `/kiemtien` nhé!'
    };
  }
  return { amount };
}

function getLeaderboard(guildId, limit = 10) {
  const list = Object.values(state.users)
    .filter((u) => u && u.guildId === guildId)
    .map((u) => ({
      ...u,
      total: Math.floor((u.cash || 0) + (u.bank || 0))
    }))
    .sort((a, b) => b.total - a.total);
  return {
    all: list,
    top: list.slice(0, limit)
  };
}

function getRankOf(guildId, userId) {
  const { all } = getLeaderboard(guildId, 999);
  const idx = all.findIndex((u) => u.userId === userId);
  return idx >= 0 ? idx + 1 : all.length + 1;
}

/**
 * Dang nhat ky bien dong so du Xanh/Do giong #biến-động-số-dư cua delulu club.
 */
function postBalanceLog(client, guild, user, deltaCash, deltaBank, reason, profile) {
  if (!client || !guild || !user) return;
  const net = Math.floor(deltaCash || 0) + Math.floor(deltaBank || 0);
  const isPositive = net >= 0;

  const sign = (v) => (v > 0 ? '+' + v.toLocaleString('en-US') : v.toLocaleString('en-US'));
  const parts = [];
  if (deltaCash) parts.push('Ví: `' + sign(Math.floor(deltaCash)) + '` ' + CURRENCY_ICON);
  if (deltaBank) parts.push('Bank: `' + sign(Math.floor(deltaBank)) + '` 🏦');

  const embed = new EmbedBuilder()
    .setColor(isPositive ? 0x57f287 : 0xed4245)
    .setAuthor({
      name: (isPositive ? '📈 Biến động số dư (+)' : '📉 Biến động số dư (-)') + ' • ' + (user.username || 'Thành viên'),
      iconURL: typeof user.displayAvatarURL === 'function' ? user.displayAvatarURL({ size: 64 }) : undefined
    })
    .setDescription(
      '👤 **Người chơi:** <@' +
        user.id +
        '>\n' +
        '💱 **Biến động:** ' +
        (parts.join(' • ') || '`0`') +
        '\n' +
        '📝 **Lý do:** ' +
        reason +
        (profile
          ? '\n💼 **Số dư mới:** Ví `' +
            Math.floor(profile.cash).toLocaleString('en-US') +
            '` ' +
            CURRENCY_ICON +
            ' • Bank `' +
            Math.floor(profile.bank).toLocaleString('en-US') +
            '` 🏦'
          : '')
    )
    .setTimestamp();

  client.channels
    .fetch(BALANCE_LOG_CHANNEL_ID)
    .then((ch) => {
      if (!ch || typeof ch.send !== 'function') return;
      return ch.send({ embeds: [embed], allowedMentions: { parse: [] } });
    })
    .catch(() => {});
}

module.exports = {
  CASINO_LOBBY_CHANNEL_ID,
  CASINO_GRIND_CHANNEL_ID,
  BALANCE_LOG_CHANNEL_ID,
  CURRENCY_ICON,
  CURRENCY_NAME,
  STARTING_CASH,
  BASE_JACKPOT,
  initStore,
  markDirty,
  getProfile,
  getJackpot,
  addJackpot,
  claimJackpot,
  formatMoney,
  parseBet,
  getLeaderboard,
  getRankOf,
  postBalanceLog
};
