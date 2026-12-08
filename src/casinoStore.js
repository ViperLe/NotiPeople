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

const RATE_MIN_PCT = 0.18;
const RATE_MAX_PCT = 0.88;
const RATE_MEAN_PCT = 0.48;
const RATE_CYCLE_MS = 2 * 60 * 60 * 1000;
const AUTO_COMPOUND_MS = 6 * 60 * 60 * 1000;
const SOFT_CAP_BANK = 500_000;
const MAX_DAILY_INTEREST_PER_USER = 12_000;

let state = {
  users: {},
  jackpots: {},
  bankMarkets: {}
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
        state.bankMarkets = parsed.bankMarkets || {};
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

const BACKUP_SCAN_PAGES = 15; // 15 x 100 = 1.500 tin gan nhat

function isBackupMessage(m, client) {
  return (
    m &&
    m.author &&
    client.user &&
    m.author.id === client.user.id &&
    typeof m.content === 'string' &&
    m.content.startsWith(BACKUP_MARKER)
  );
}

async function fetchPinnedMessages(logCh) {
  try {
    if (typeof logCh.messages.fetchPins === 'function') {
      const res = await logCh.messages.fetchPins();
      const items = (res && res.items) || [];
      return items.map((i) => i.message).filter(Boolean);
    }
    if (typeof logCh.messages.fetchPinned === 'function') {
      const col = await logCh.messages.fetchPinned();
      return col ? [...col.values()] : [];
    }
  } catch (_) {}
  return [];
}

/**
 * Tim TAT CA tin sao luu cua bot: uu tien tin da ghim, sau do quet lui toi 1.500 tin gan nhat.
 * (Ban cu chi doc 40 tin gan nhat -> tin sao luu bi nhat ky so du day troi -> mat xu khi restart.)
 */
async function findBackupMessages(logCh, client) {
  const found = new Map();
  for (const m of await fetchPinnedMessages(logCh)) {
    if (isBackupMessage(m, client)) found.set(m.id, m);
  }
  let before;
  for (let page = 0; page < BACKUP_SCAN_PAGES; page++) {
    const batch = await logCh.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch || batch.size === 0) break;
    for (const m of batch.values()) {
      if (isBackupMessage(m, client)) found.set(m.id, m);
    }
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return [...found.values()].sort((a, b) => b.createdTimestamp - a.createdTimestamp); // moi nhat truoc
}

function totalGames(snapshot) {
  return Object.values((snapshot && snapshot.users) || {}).reduce(
    (sum, u) => sum + (Number(u && u.gamesPlayed) || 0),
    0
  );
}

/**
 * Gop nhieu ban sao luu: moi nguoi choi lay ban ghi co gamesPlayed lon nhat
 * (so van da choi chi tang, bi reset ve 0 khi mat du lieu) -> ban ghi do la ban dung.
 * Hoa nhau thi giu ban moi hon. Hu Jackpot & lai suat lay tu ban co tong so van lon nhat.
 */
function mergeSnapshots(snapshots) {
  const merged = { users: {}, jackpots: {}, bankMarkets: {} };
  let best = null;
  for (const snap of snapshots) {
    if (!snap || typeof snap !== 'object') continue;
    for (const [key, u] of Object.entries(snap.users || {})) {
      const cur = merged.users[key];
      if (!cur || (Number(u.gamesPlayed) || 0) > (Number(cur.gamesPlayed) || 0)) merged.users[key] = u;
    }
    if (!best || totalGames(snap) > totalGames(best)) best = snap;
  }
  if (best) {
    merged.jackpots = best.jackpots || {};
    merged.bankMarkets = best.bankMarkets || {};
  }
  return merged;
}

/**
 * Khoi phuc du lieu tu cac tin nhan sao luu tai #📊│biến-động-số-dư (neu container vua redeploy).
 */
async function initStore(client) {
  discordClientRef = client;
  try {
    const logCh = await client.channels.fetch(BALANCE_LOG_CHANNEL_ID).catch(() => null);
    if (!logCh || typeof logCh.messages?.fetch !== 'function') return;

    const backups = await findBackupMessages(logCh, client);
    // Thu tu: ban moi nhat -> cu nhat, cuoi cung la du lieu hien co trong RAM/file local.
    const snapshots = [];
    for (const msg of backups) {
      const att = msg.attachments && msg.attachments.first();
      if (!att || !att.url) continue;
      try {
        const res = await fetch(att.url);
        if (res.ok) snapshots.push(await res.json());
      } catch (err) {
        console.warn('[casinoStore] Khong tai duoc sao luu ' + msg.id + ':', err && err.message ? err.message : err);
      }
    }
    snapshots.push({ users: state.users, jackpots: state.jackpots, bankMarkets: state.bankMarkets });

    if (backups.length > 0) {
      const merged = mergeSnapshots(snapshots);
      state.users = merged.users;
      state.jackpots = merged.jackpots;
      state.bankMarkets = merged.bankMarkets;
      console.log(
        '[casinoStore] Da khoi phuc ' +
          Object.keys(state.users).length +
          ' vi tu ' +
          backups.length +
          ' tin sao luu Discord!'
      );
      localDirty = true;
      discordDirty = true;
      saveLocalNow();

      // Dung tin sao luu moi nhat lam ban chinh va ghim lai de lan sau tim ngay.
      backupMessageId = backups[0].id;
      if (!backups[0].pinned && typeof backups[0].pin === 'function') {
        await backups[0].pin().catch((err) =>
          console.warn('[casinoStore] Khong ghim duoc tin sao luu (can quyen Quan ly tin nhan):', err && err.message ? err.message : err)
        );
      }
    } else {
      console.log('[casinoStore] Chua co tin sao luu nao tai #bien-dong-so-du.');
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
    await sent.pin().catch(() => {});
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
      vipItems: [],
      pendingInterest: 0,
      lastInterestAt: Date.now(),
      lastCompoundAt: Date.now(),
      totalInterestEarned: 0
    };
    state.users[key] = p;
    markDirty();
  } else if (displayName && p.name !== displayName) {
    p.name = displayName;
  }
  if (!Array.isArray(p.vipItems)) p.vipItems = [];
  if (typeof p.cash !== 'number' || !Number.isFinite(p.cash)) p.cash = 0;
  if (typeof p.bank !== 'number' || !Number.isFinite(p.bank)) p.bank = 0;
  if (typeof p.pendingInterest !== 'number' || !Number.isFinite(p.pendingInterest)) p.pendingInterest = 0;
  if (typeof p.lastInterestAt !== 'number' || !Number.isFinite(p.lastInterestAt)) p.lastInterestAt = Date.now();
  if (typeof p.lastCompoundAt !== 'number' || !Number.isFinite(p.lastCompoundAt)) p.lastCompoundAt = Date.now();
  if (typeof p.totalInterestEarned !== 'number' || !Number.isFinite(p.totalInterestEarned)) p.totalInterestEarned = 0;
  return p;
}

function describeRateMarket(ratePct) {
  if (ratePct >= 0.7) {
    return {
      mood: '🔥 Thị trường sôi động',
      news: 'Ngân hàng Hooti tăng nhẹ lãi suất hút dòng tiền tiết kiệm từ sòng bài!'
    };
  }
  if (ratePct >= 0.52) {
    return {
      mood: '📈 Khởi sắc nhẹ',
      news: 'Thanh khoản tốt, gửi tiền vào Bank giai đoạn này khá thơm.'
    };
  }
  if (ratePct >= 0.34) {
    return {
      mood: '⚖️ Bình ổn',
      news: 'Ngân hàng Trung ương Hooti duy trì mặt bằng lãi suất tiết kiệm vừa phải.'
    };
  }
  return {
    mood: '📉 Trầm lắng',
    news: 'Dòng tiền dồi dào, Bank hạ nhẹ lãi suất để khuyến khích anh em ra sòng giải trí.'
  };
}

function getEffectiveBankBalance(bank) {
  const b = Math.max(0, Number(bank) || 0);
  if (b <= SOFT_CAP_BANK) return b;
  return SOFT_CAP_BANK + (b - SOFT_CAP_BANK) * 0.4;
}

function estimateDailyInterest(bank, ratePct) {
  const eff = getEffectiveBankBalance(bank);
  const raw = eff * (ratePct / 100);
  return Math.min(MAX_DAILY_INTEREST_PER_USER, raw);
}

function getBankMarket(guildId) {
  const now = Date.now();
  let m = state.bankMarkets[guildId];
  if (!m || typeof m.ratePct !== 'number') {
    const initRate = Math.round((0.42 + Math.random() * 0.16) * 100) / 100;
    const desc = describeRateMarket(initRate);
    m = {
      ratePct: initRate,
      prevRatePct: initRate,
      updatedAt: now,
      nextUpdateAt: now + RATE_CYCLE_MS,
      mood: desc.mood,
      news: desc.news,
      history: [{ ratePct: initRate, at: now }]
    };
    state.bankMarkets[guildId] = m;
    markDirty();
  }
  return m;
}

function accrueUserInterest(guildId, profile, now = Date.now()) {
  if (!profile) return 0;
  const market = getBankMarket(guildId);
  const elapsedMs = Math.max(0, now - (profile.lastInterestAt || now));
  profile.lastInterestAt = now;

  if (profile.bank < 100 || elapsedMs < 5000) return 0;
  const elapsedDays = Math.min(elapsedMs / (24 * 60 * 60 * 1000), 7);
  const dailyEarn = estimateDailyInterest(profile.bank, market.ratePct);
  const earned = dailyEarn * elapsedDays;
  if (earned > 0) {
    profile.pendingInterest = (profile.pendingInterest || 0) + earned;
    markDirty();
  }
  return earned;
}

function claimBankInterest(guildId, profile, client, guild, user, silent = false) {
  accrueUserInterest(guildId, profile);
  const whole = Math.floor(profile.pendingInterest || 0);
  if (whole <= 0) {
    return { claimed: 0, pendingFrac: profile.pendingInterest || 0 };
  }
  profile.pendingInterest = Math.max(0, (profile.pendingInterest || 0) - whole);
  profile.bank += whole;
  profile.totalInterestEarned = (profile.totalInterestEarned || 0) + whole;
  profile.lastCompoundAt = Date.now();
  markDirty();

  const market = getBankMarket(guildId);
  if (!silent && client && guild && user && whole >= 10) {
    postBalanceLog(
      client,
      guild,
      user,
      0,
      whole,
      '📈 Lãi suất tiết kiệm Ngân hàng (' + market.ratePct.toFixed(2) + '%/ngày)',
      profile
    );
  }
  return { claimed: whole, pendingFrac: profile.pendingInterest };
}

function tickBankMarketAndCompounding(client) {
  const now = Date.now();
  const guildIds = new Set(Object.keys(state.bankMarkets));
  for (const u of Object.values(state.users)) {
    if (u && u.guildId) guildIds.add(u.guildId);
  }

  for (const gid of guildIds) {
    const m = getBankMarket(gid);

    if (now >= m.nextUpdateAt) {
      for (const u of Object.values(state.users)) {
        if (u && u.guildId === gid && u.bank >= 100) {
          accrueUserInterest(gid, u, now);
        }
      }

      const prev = m.ratePct;
      const pull = (RATE_MEAN_PCT - prev) * 0.3;
      const shock = (Math.random() - 0.5) * 0.28;
      let next = prev + pull + shock;
      next = Math.max(RATE_MIN_PCT, Math.min(RATE_MAX_PCT, next));
      next = Math.round(next * 100) / 100;
      if (next === prev) {
        next = Math.max(RATE_MIN_PCT, Math.min(RATE_MAX_PCT, Math.round((prev + (Math.random() < 0.5 ? 0.03 : -0.03)) * 100) / 100));
      }

      const desc = describeRateMarket(next);
      m.prevRatePct = prev;
      m.ratePct = next;
      m.updatedAt = now;
      m.nextUpdateAt = now + RATE_CYCLE_MS;
      m.mood = desc.mood;
      m.news = desc.news;
      if (!Array.isArray(m.history)) m.history = [];
      m.history.push({ ratePct: next, at: now });
      if (m.history.length > 8) m.history = m.history.slice(-8);
      markDirty();
      console.log('[bank] Lai suat tiet kiem guild ' + gid + ' bien dong: ' + prev.toFixed(2) + '% -> ' + next.toFixed(2) + '%/ngay');
    }

    const guild = client && client.guilds && client.guilds.cache.get(gid);
    for (const u of Object.values(state.users)) {
      if (!u || u.guildId !== gid || u.bank < 100) continue;
      if (now - (u.lastCompoundAt || 0) >= AUTO_COMPOUND_MS) {
        accrueUserInterest(gid, u, now);
        const whole = Math.floor(u.pendingInterest || 0);
        u.lastCompoundAt = now;
        if (whole >= 10) {
          u.pendingInterest = Math.max(0, u.pendingInterest - whole);
          u.bank += whole;
          u.totalInterestEarned = (u.totalInterestEarned || 0) + whole;
          markDirty();
          if (guild && whole >= 25) {
            postBalanceLog(
              client,
              guild,
              { id: u.userId, username: u.name || 'Thành viên' },
              0,
              whole,
              '🏦 Tự động nhập lãi tiết kiệm định kỳ (' + m.ratePct.toFixed(2) + '%/ngày)',
              u
            );
          }
        }
      }
    }
  }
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
  postBalanceLog,
  getBankMarket,
  estimateDailyInterest,
  accrueUserInterest,
  claimBankInterest,
  tickBankMarketAndCompounding
};
