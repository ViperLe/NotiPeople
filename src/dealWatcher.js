'use strict';

/**
 * Bot rieng "Deal soc moi ngay" — Tu dong dong bo tin nhan (hinh anh + text y het)
 * tu kenh Telegram cong khai (https://t.me/cuongtruewireless) vao kenh #💸│săn-sale-kèo-quỷ tren Discord!
 *
 * Chay song song ngay tren cung server Render 24/7 khi co bien moi truong DEAL_BOT_TOKEN.
 * Tu dong khong gui trung bai khi Render khoi dong lai nho doc lich su kenh Discord + file state local.
 */

const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  AttachmentBuilder,
  ActivityType,
  SlashCommandBuilder,
  MessageFlags
} = require('discord.js');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;

const TELEGRAM_CHANNEL = (process.env.TELEGRAM_DEAL_CHANNEL || 'cuongtruewireless').replace(/^@/, '').trim();
const TARGET_DISCORD_CHANNEL_ID = process.env.DEAL_DISCORD_CHANNEL_ID || '1577027757869768714'; // 💸│săn-sale-kèo-quỷ
const POLL_INTERVAL_MS = Math.max(20_000, Number(process.env.DEAL_POLL_INTERVAL_MS) || 45_000);
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_POSTS_PER_TICK = 5;

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'deal-watcher-state.json');

let dealClient = null;
let lastPostId = 0;
let pollTimer = null;
let isPolling = false;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function loadLocalState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && parsed.channel === TELEGRAM_CHANNEL && Number.isInteger(parsed.lastPostId)) {
        lastPostId = Math.max(lastPostId, parsed.lastPostId);
      }
    }
  } catch (_) {}
}

function saveLocalState() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify({ channel: TELEGRAM_CHANNEL, lastPostId, updatedAt: Date.now() }, null, 2),
      'utf8'
    );
  } catch (_) {}
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#036;/gi, '$')
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(Number(dec));
      } catch (_) {
        return _;
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch (_) {
        return _;
      }
    });
}

function wrapStyle(text, marker) {
  const lead = (text.match(/^\s*/) || [''])[0];
  const trail = (text.match(/\s*$/) || [''])[0];
  const core = text.trim();
  if (!core) return text;
  // Khong boc link bang ** de tranh vo auto-link Discord
  if (/^<?https?:\/\/\S+>?$/.test(core)) return lead + core + trail;
  return lead + marker + core + marker + trail;
}

/**
 * Chuyen HTML tin nhan Telegram sang Discord Markdown giu nguyen bo cuc, in dam, emoji va link!
 */
function telegramHtmlToDiscord(rawHtml) {
  if (!rawHtml) return '';
  let s = String(rawHtml);

  // 1. Giu nguyen Unicode emoji ben trong <tg-emoji> va <i class="emoji"><b>...</b></i>
  s = s.replace(/<\/?tg-emoji[^>]*>/gi, '');
  s = s.replace(/<i[^>]*class="[^"]*emoji[^"]*"[^>]*>\s*<b>([\s\S]*?)<\/b>\s*<\/i>/gi, '$1');
  s = s.replace(/<i[^>]*class="[^"]*emoji[^"]*"[^>]*>([\s\S]*?)<\/i>/gi, '$1');

  // 2. Xuong dong
  s = s.replace(/<br\s*\/?>/gi, '\n');

  // 3. The link <a href="...">label</a> -> giu tam bang placeholder de khong bi buoc strip HTML xoa mat <url>!
  const linkPlaceholders = [];
  s = s.replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, rawHref, rawLabel) => {
    const href = decodeHtmlEntities(rawHref).trim();
    const cleanLabel = decodeHtmlEntities(rawLabel.replace(/<[^>]+>/g, '')).trim();
    if (!href) return cleanLabel;
    const token = '@@TGLINK_' + linkPlaceholders.length + '@@';
    if (!cleanLabel || cleanLabel === href || /^https?:\/\//i.test(cleanLabel)) {
      linkPlaceholders.push('<' + href + '>');
    } else {
      linkPlaceholders.push('[' + cleanLabel + '](<' + href + '>)');
    }
    return token;
  });

  // 4. Dinh dang in dam, in nghieng, gach ngang, code
  s = s.replace(/<(?:b|strong)>([\s\S]*?)<\/(?:b|strong)>/gi, (_, inner) => wrapStyle(inner, '**'));
  s = s.replace(/<(?:i|em)>([\s\S]*?)<\/(?:i|em)>/gi, (_, inner) => wrapStyle(inner, '*'));
  s = s.replace(/<(?:s|del|strike)>([\s\S]*?)<\/(?:s|del|strike)>/gi, (_, inner) => wrapStyle(inner, '~~'));
  s = s.replace(/<code>([\s\S]*?)<\/code>/gi, (_, inner) => wrapStyle(inner, '`'));
  s = s.replace(/<pre>([\s\S]*?)<\/pre>/gi, (_, inner) => '\n```\n' + inner.trim() + '\n```\n');

  // 5. Bo tat ca the HTML con lai va giai ma entity
  s = s.replace(/<[^>]+>/g, '');
  s = decodeHtmlEntities(s);

  // 6. Khoi phuc lai toan bo link (an toan 100%)
  linkPlaceholders.forEach((val, idx) => {
    s = s.replace('@@TGLINK_' + idx + '@@', val);
  });

  // 7. Lam sach khoang trang thua nhung giu nguyen ngat dong goc
  s = s
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return s;
}

/**
 * Tai danh sach bai dang cong khai moi nhat tu https://t.me/s/<channel>
 */
async function fetchTelegramPosts(channelName = TELEGRAM_CHANNEL) {
  const url = 'https://t.me/s/' + encodeURIComponent(channelName);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  const res = await fetch(url, {
    signal: ctrl.signal,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8'
    }
  });
  clearTimeout(timer);
  if (!res.ok) {
    throw new Error('Telegram HTTP ' + res.status);
  }
  const html = await res.text();
  const blocks = html.split('<div class="tgme_widget_message_wrap').slice(1);
  const posts = [];

  for (const b of blocks) {
    const postMatch = b.match(/data-post="([^/"]+)\/(\d+)"/);
    if (!postMatch) continue;
    const postId = Number(postMatch[2]);
    if (!Number.isInteger(postId) || postId <= 0) continue;

    // Bo qua service message (VD: "Channel photo updated")
    if (b.includes('service_message')) continue;

    const textMatch = b.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/);
    const text = textMatch ? telegramHtmlToDiscord(textMatch[1]) : '';

    // Lay tat ca anh trong bai (ca anh don lan album nhieu anh)
    const photos = [];
    for (const m of b.matchAll(/tgme_widget_message_photo_wrap[\s\S]*?background-image:url\('([^']+)'\)/g)) {
      const u = decodeHtmlEntities(m[1]).trim();
      if (u && !photos.includes(u)) photos.push(u);
    }

    // Lay video (neu co)
    const videos = [];
    for (const m of b.matchAll(/<video[^>]+src="([^"]+)"/g)) {
      const u = decodeHtmlEntities(m[1]).trim();
      if (u && !videos.includes(u)) videos.push(u);
    }

    // Neu khong co video stream truc tiep, lay thumbnail video de van co hinh anh
    if (videos.length === 0 && photos.length === 0) {
      const thumb = b.match(/tgme_widget_message_video_thumb[\s\S]*?background-image:url\('([^']+)'\)/);
      if (thumb && thumb[1]) {
        photos.push(decodeHtmlEntities(thumb[1]).trim());
      }
    }

    if (!text && photos.length === 0 && videos.length === 0) continue;

    posts.push({
      id: postId,
      url: 'https://t.me/' + channelName + '/' + postId,
      text,
      photos,
      videos
    });
  }

  posts.sort((a, b) => a.id - b.id);
  return posts;
}

async function downloadMediaBuffer(url, fallbackExt = 'jpg') {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const cl = Number(res.headers.get('content-length') || 0);
    if (cl > MAX_MEDIA_BYTES) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength === 0 || arr.byteLength > MAX_MEDIA_BYTES) return null;

    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    let ext = fallbackExt;
    if (ct.includes('png')) ext = 'png';
    else if (ct.includes('webp')) ext = 'webp';
    else if (ct.includes('gif')) ext = 'gif';
    else if (ct.includes('mp4')) ext = 'mp4';
    else if (ct.includes('jpeg') || ct.includes('jpg')) ext = 'jpg';

    return { buffer: Buffer.from(arr), ext };
  } catch (_) {
    return null;
  }
}

/**
 * Dang 1 bai Telegram sang kenh Discord (hinh anh goc kem nguyen van text y het Telegram).
 */
async function sendPostToDiscord(channel, post) {
  const files = [];
  let idx = 1;

  for (const photoUrl of post.photos.slice(0, 8)) {
    const dl = await downloadMediaBuffer(photoUrl, 'jpg');
    if (dl) {
      files.push(new AttachmentBuilder(dl.buffer, { name: 'deal_' + post.id + '_' + idx + '.' + dl.ext }));
      idx++;
    }
  }

  for (const vidUrl of post.videos.slice(0, 2)) {
    const dl = await downloadMediaBuffer(vidUrl, 'mp4');
    if (dl) {
      files.push(new AttachmentBuilder(dl.buffer, { name: 'deal_' + post.id + '_' + idx + '.' + dl.ext }));
      idx++;
    }
  }

  const footer = '\n-# 📡 Telegram: <' + post.url + '>';
  const maxBody = 2000 - footer.length;
  let content = post.text ? post.text : '';
  if (content.length > maxBody) {
    content = content.slice(0, maxBody - 3) + '...';
  }
  content = (content + footer).trim();

  await channel.send({
    content,
    files,
    allowedMentions: { parse: [] }
  });
}

/**
 * Khoi phuc lastPostId tu lich su tin nhan gan nhat cua bot trong #💸│săn-sale-kèo-quỷ (chong gui trung sau restart).
 */
async function syncLastPostIdFromDiscord(channel) {
  try {
    const msgs = await channel.messages.fetch({ limit: 30 }).catch(() => null);
    if (!msgs) return 0;
    const re = new RegExp('t\\.me/' + TELEGRAM_CHANNEL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/(\\d+)', 'i');
    let maxId = 0;
    for (const m of msgs.values()) {
      if (dealClient && dealClient.user && m.author && m.author.id !== dealClient.user.id) continue;
      const match = String(m.content || '').match(re);
      if (match) {
        const id = Number(match[1]);
        if (id > maxId) maxId = id;
      }
    }
    if (maxId > lastPostId) {
      lastPostId = maxId;
      saveLocalState();
    }
    return maxId;
  } catch (_) {
    return 0;
  }
}

async function pollDealsOnce(isFirstBoot = false) {
  if (isPolling || !dealClient || !dealClient.isReady()) return { sent: 0 };
  isPolling = true;
  try {
    const channel = await dealClient.channels.fetch(TARGET_DISCORD_CHANNEL_ID).catch(() => null);
    if (!channel || typeof channel.send !== 'function') {
      console.warn('[dealBot] Khong tim thay kenh san sale ID: ' + TARGET_DISCORD_CHANNEL_ID);
      return { sent: 0 };
    }

    const posts = await fetchTelegramPosts(TELEGRAM_CHANNEL);
    if (!posts.length) return { sent: 0 };

    // Lan dau chay chua co lich su -> gui 2 keo moi nhat de anh em thay ngay, roi theo doi keo moi!
    let toSend = [];
    if (lastPostId === 0) {
      toSend = posts.slice(-2);
    } else {
      toSend = posts.filter((p) => p.id > lastPostId);
      // Neu bi gian doan lau co qua nhieu bai -> gui toi da MAX_POSTS_PER_TICK bai moi nhat de khong spam kenh
      if (toSend.length > MAX_POSTS_PER_TICK) {
        toSend = toSend.slice(-MAX_POSTS_PER_TICK);
      }
    }

    let sentCount = 0;
    for (const post of toSend) {
      try {
        await sendPostToDiscord(channel, post);
        lastPostId = Math.max(lastPostId, post.id);
        saveLocalState();
        sentCount++;
        console.log('[dealBot] Da dang keo Telegram #' + post.id + ' (' + post.photos.length + ' anh) -> #' + channel.name);
        if (toSend.length > 1) await sleep(1200);
      } catch (err) {
        console.error('[dealBot] Loi gui bai #' + post.id + ':', err && err.message ? err.message : err);
      }
    }

    // Cap nhat moc moi nhat neu chua gui gi
    if (isFirstBoot && lastPostId === 0 && posts.length > 0) {
      lastPostId = posts[posts.length - 1].id;
      saveLocalState();
    }

    return { sent: sentCount, latestId: lastPostId };
  } catch (err) {
    console.warn('[dealBot] Loi quet Telegram:', err && err.message ? err.message : err);
    return { sent: 0, error: err && err.message ? err.message : String(err) };
  } finally {
    isPolling = false;
  }
}

async function startDealWatcher() {
  const token = String(process.env.DEAL_BOT_TOKEN || '').trim();
  if (!token) {
    console.log('[dealBot] Chua cau hinh DEAL_BOT_TOKEN — bo qua khoi dong bot Deal soc moi ngay.');
    return null;
  }

  loadLocalState();

  dealClient = new Client({
    intents: [GatewayIntentBits.Guilds]
  });

  dealClient.once('clientReady', async () => {
    console.log('=================================================');
    console.log(' [dealBot] Bot online: ' + dealClient.user.tag);
    console.log(' [dealBot] Nguon Telegram: https://t.me/' + TELEGRAM_CHANNEL);
    console.log(' [dealBot] Kenh Discord dich: ' + TARGET_DISCORD_CHANNEL_ID);
    console.log(' [dealBot] Chu ky quet keo moi: ' + Math.round(POLL_INTERVAL_MS / 1000) + ' giay');
    console.log('=================================================');

    try {
      dealClient.user.setPresence({
        activities: [{ name: 'kèo thơm cuongtruewireless 🔥', type: ActivityType.Watching }],
        status: 'online'
      });
    } catch (_) {}

    // Tu dong gan Avatar Neon neu bot moi tao chua co avatar
    try {
      const avatarPath = path.join(__dirname, 'avatar-deal.jpg');
      if (!dealClient.user.avatar && fs.existsSync(avatarPath)) {
        await dealClient.user.setAvatar(avatarPath);
        console.log('[dealBot] Da tu dong cap nhat Avatar Neon cho bot Deal soc moi ngay!');
      }
    } catch (err) {
      console.warn('[dealBot] Khong doi duoc avatar tu dong:', err && err.message ? err.message : err);
    }

    // Dang ky lenh /dealcheck tren rieng bot Deal soc moi ngay
    const cmdPayload = [
      new SlashCommandBuilder()
        .setName('dealcheck')
        .setDescription('Quét ngay kèo mới nhất từ Telegram cuongtruewireless vào kênh săn sale!')
        .toJSON()
    ];
    for (const guild of dealClient.guilds.cache.values()) {
      await guild.commands.set(cmdPayload).catch(() => {});
    }

    const ch = await dealClient.channels.fetch(TARGET_DISCORD_CHANNEL_ID).catch(() => null);
    if (ch) {
      const recovered = await syncLastPostIdFromDiscord(ch);
      console.log('[dealBot] Moc bai gan nhat khoi phuc tu Discord: #' + recovered + ' (local: #' + lastPostId + ')');
    }

    await pollDealsOnce(true);

    if (!pollTimer) {
      pollTimer = setInterval(() => {
        pollDealsOnce(false).catch(() => {});
      }, POLL_INTERVAL_MS);
    }
  });

  dealClient.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName === 'dealcheck') {
      await interaction.deferReply({ flags: EPHEMERAL_FLAG });
      const res = await pollDealsOnce(false);
      if (res.error) {
        return interaction.editReply('⚠️ Chưa kết nối được Telegram lúc này: `' + res.error + '`');
      }
      if (res.sent > 0) {
        return interaction.editReply('🔥 Đã kéo ngay **' + res.sent + ' kèo mới** từ Telegram về <#' + TARGET_DISCORD_CHANNEL_ID + '>!');
      }
      return interaction.editReply('✅ Kênh <#' + TARGET_DISCORD_CHANNEL_ID + '> đã đồng bộ tới bài mới nhất (`#' + lastPostId + '`), chưa có kèo mới hơn!');
    }
  });

  dealClient.on('error', (err) => {
    console.error('[dealBot] Loi ket noi:', err && err.message ? err.message : err);
  });

  dealClient.login(token).catch((err) => {
    console.error('[dealBot] Khong dang nhap duoc DEAL_BOT_TOKEN:', err && err.message ? err.message : err);
  });

  return dealClient;
}

function getDealBotStatus() {
  return {
    configured: Boolean(process.env.DEAL_BOT_TOKEN),
    tag: dealClient && dealClient.user ? dealClient.user.tag : null,
    telegramChannel: TELEGRAM_CHANNEL,
    lastPostId
  };
}

module.exports = {
  startDealWatcher,
  getDealBotStatus,
  fetchTelegramPosts,
  telegramHtmlToDiscord
};
