'use strict';

/**
 * HOOTI CITY — GTA 6 EDITION (/gta)
 *  - Dung Hooti Xu (💶) mua:
 *      1) 🚗 Showroom Xe (tang chi so Dua xe PvP + tang ty le tron cong an khi cuop/heist)
 *      2) 🏠 Bat Dong San (de tien thu dong moi gio, bam Thu hoach co su kien x1.5 doanh thu)
 *      3) 🔫 Cho Den (Mat na, Bo be khoa, Bom khoi, Khoa chong trom, Cho Becgie giu nha + Voice khia, Ve si)
 *      4) 👑 Do Flex & Danh hieu VIP (hien thi tren Ho so /danhbac vi & /gta tuido)
 *  - 🏎️ /gta duaxe <doi_thu> <cuoc> : Dua xe 1v1 PvP bang chinh xe trong Gara
 *  - 🏦 /gta heist [quy_mo]         : Cuop Ngan Hang Co-Op 2-4 nguoi + Truy na ⭐ / Di tu
 *  - 🚨 /gta vuotnguc [nguoi]       : Bao lanh hoac giai cuu dong doi vuot nguc!
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags
} = require('discord.js');
const store = require('./casinoStore');
const { spokenNameOf } = require('./voiceLogic');
const gtaKaraoke = require('./gtaKaraoke');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;
const GTA_CHANNEL_ID = process.env.GTA_CHANNEL_ID || '1580176833972936834'; // 🌆│hooti-city-gta
const GTA_LOBBY_TITLE = '🌆 HOOTI CITY — GTA 6 EDITION';

// ============================================================================
// DANH MUC CUA HANG (4 KHU VUC)
// ============================================================================

const VEHICLES = [
  { id: 'wave', name: '🛵 Wave Tàu 110cc', price: 15_000, speed: 35, escapeBonus: 0.05, desc: 'Xe nhập môn bền bỉ, bốc đầu hẻm nhỏ cực mượt' },
  { id: 'sh', name: '🏍️ SH 350i Đen Nhám', price: 55_000, speed: 52, escapeBonus: 0.1, desc: 'Dân chơi phố thị, luồn lách trốn chốt cực nhanh' },
  { id: 'civic', name: '🚘 Civic Độ Pô Nổ', price: 160_000, speed: 68, escapeBonus: 0.15, desc: 'Pô nổ rầm trời, lắp sẵn bình Nitro đua đêm' },
  { id: 'porsche', name: '🏎️ Porsche 911 Neon', price: 450_000, speed: 84, escapeBonus: 0.22, desc: 'Siêu xe chạy đêm Vice City, bứt tốc xé gió' },
  { id: 'lambo', name: '🏎️ Lamborghini Hooti V12', price: 1_200_000, speed: 96, escapeBonus: 0.3, desc: 'Quái vật đường phố, gần như vô đối khi đua xe' },
  { id: 'heli', name: '🚁 Trực Thăng CEO Vice City', price: 3_500_000, speed: 108, escapeBonus: 0.4, desc: 'Bay thẳng khỏi vòng vây cảnh sát & trùm Heist!' }
];

const PROPERTIES = [
  { id: 'trasua', name: '🧋 Xe Trà Sữa Vỉa Hè', price: 60_000, perHour: 220, desc: 'Bán trà sữa full topping cho anh em cày đêm (+220 💶/giờ)' },
  { id: 'netco', name: '🎮 Quán Net Cỏ 20 Máy', price: 200_000, perHour: 780, desc: 'Full máy combo mì trứng bò húc (+780 💶/giờ)' },
  { id: 'barneon', name: '🍸 Bar Neon Vice City', price: 650_000, perHour: 2_600, desc: 'Hộp đêm sầm uất nhất Hooti City (+2,600 💶/giờ)' },
  { id: 'penthouse', name: '🏢 Penthouse Hooti Tower', price: 2_000_000, perHour: 8_200, desc: 'Đỉnh cao tỷ phú, dòng tiền khủng mỗi giờ (+8,200 💶/giờ)' }
];

const BLACK_MARKET = [
  { id: 'mask', name: '🎭 Mặt Nạ Trùm Đầu', price: 10_000, consumable: true, desc: 'Dùng 1 lần khi /danhbac cuop: +15% tỷ lệ cướp thành công' },
  { id: 'lockpick', name: '🔓 Bộ Bẻ Khóa Điện Tử', price: 35_000, consumable: true, desc: 'Dùng 1 lần: +25% tỷ lệ cướp & móc thêm +10% tiền nạn nhân' },
  { id: 'smoke', name: '💣 Bom Khói Tẩu Thoát', price: 25_000, consumable: true, desc: 'Tự kích hoạt khi cướp xịt: miễn 100% tiền đền!' },
  { id: 'lock', name: '🔒 Khóa Chống Trộm', price: 18_000, consumable: true, desc: 'Tự động chặn đứng 1 pha bị người khác /danhbac cuop' },
  { id: 'dog', name: '🐕 Chó Becgie Giữ Nhà (24h)', price: 65_000, durationMs: 24 * 3600 * 1000, desc: 'Bảo vệ ví 24h, cắn tên trộm phạt 2,500 💶 + đọc voice bêu tên!' },
  { id: 'guard', name: '🛡️ Vệ Sĩ Riêng (72h)', price: 180_000, durationMs: 72 * 3600 * 1000, desc: 'Khiên chống cướp tuyệt đối trong 72 giờ liên tục' }
];

const FLEX_ITEMS = [
  { id: 'title_racer', name: '🏁 Danh hiệu "Vua Tốc Độ"', price: 100_000, title: '🏁 Vua Tốc Độ', desc: 'Gắn danh hiệu chất chơi lên hồ sơ /danhbac vi & /gta tuido' },
  { id: 'title_shark', name: '🦈 Danh hiệu "Cá Mập Hooti"', price: 120_000, title: '🦈 Cá Mập Hooti', desc: 'Khẳng định đẳng cấp săn kèo toàn server' },
  { id: 'title_boss', name: '👑 Danh hiệu "Trùm Vice City"', price: 150_000, title: '👑 Trùm Vice City', desc: 'Danh hiệu ông trùm quyền lực nhất Hooti City' },
  { id: 'title_karaoke', name: '🎤 Danh hiệu "Ông Trùm Karaoke"', price: 180_000, title: '🎤 Ông Trùm Karaoke', desc: 'Khẳng định đẳng cấp chủ chuỗi Karaoke Tay Vịn khét tiếng nhất Vice City' },
  { id: 'ring_vip', name: '💍 Nhẫn Kim Cương GTA', price: 250_000, vipBadge: '💍 Nhẫn Kim Cương GTA', desc: 'Trang sức sưu tầm đẳng cấp tỷ phú' }
];

const HEIST_TIERS = {
  gold: {
    key: 'gold',
    label: '🥉 Tiệm Vàng Phố Cổ',
    entryCost: 2_000,
    minLoot: 35_000,
    maxLoot: 70_000,
    baseWin: 0.56,
    jailMins: 8
  },
  branch: {
    key: 'branch',
    label: '🥈 Chi Nhánh Hooti Bank',
    entryCost: 5_000,
    minLoot: 90_000,
    maxLoot: 180_000,
    baseWin: 0.48,
    jailMins: 10
  },
  central: {
    key: 'central',
    label: '🥇 Ngân Hàng Trung Ương Vice City',
    entryCost: 12_000,
    minLoot: 220_000,
    maxLoot: 450_000,
    baseWin: 0.4,
    jailMins: 12
  }
};

const HEIST_ROLES = [
  { id: 'hacker', label: '💻 Hacker', emoji: '💻' },
  { id: 'driver', label: '🚗 Tài Xế', emoji: '🚗' },
  { id: 'gunner', label: '🔫 Xạ Thủ', emoji: '🔫' },
  { id: 'safe', label: '💣 Phá Két', emoji: '💣' }
];

const raceChallenges = new Map();
const heistLobbies = new Map();
const MAX_ACTIVE = 120;

function trimMap(m) {
  while (m.size > MAX_ACTIVE) m.delete(m.keys().next().value);
}

function makeId(prefix) {
  return prefix + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getGta(profile) {
  if (!profile.gta || typeof profile.gta !== 'object') {
    profile.gta = {};
  }
  const g = profile.gta;
  if (!Array.isArray(g.vehicles)) g.vehicles = [];
  if (!Array.isArray(g.properties)) g.properties = [];
  if (!Array.isArray(g.titles)) g.titles = [];
  if (!g.items || typeof g.items !== 'object') g.items = {};
  if (typeof g.lastHarvestAt !== 'number') g.lastHarvestAt = Date.now();
  if (typeof g.guardUntil !== 'number') g.guardUntil = 0;
  if (typeof g.dogUntil !== 'number') g.dogUntil = 0;
  if (typeof g.jailUntil !== 'number') g.jailUntil = 0;
  if (typeof g.wantedStars !== 'number') g.wantedStars = 0;
  return g;
}

function getActiveVehicle(profile) {
  const g = getGta(profile);
  if (g.activeVehicle) {
    const found = VEHICLES.find((v) => v.id === g.activeVehicle && g.vehicles.includes(v.id));
    if (found) return found;
  }
  // Tu dong chon xe xin nhat dang so huu
  for (let i = VEHICLES.length - 1; i >= 0; i--) {
    if (g.vehicles.includes(VEHICLES[i].id)) {
      g.activeVehicle = VEHICLES[i].id;
      return VEHICLES[i];
    }
  }
  return null;
}

function getHourlyPropertyIncome(profile) {
  const g = getGta(profile);
  let total = 0;
  for (const pid of g.properties) {
    const prop = PROPERTIES.find((x) => x.id === pid);
    if (prop) total += prop.perHour;
  }
  return total;
}

function calcPendingHarvest(profile, now = Date.now()) {
  const g = getGta(profile);
  const perHour = getHourlyPropertyIncome(profile);
  if (perHour <= 0) return { amount: 0, hours: 0, perHour: 0 };
  const elapsedMs = Math.max(0, now - (g.lastHarvestAt || now));
  const hours = Math.min(elapsedMs / 3_600_000, 24); // Tich luy toi da 24h moi lan gom
  return {
    amount: Math.floor(perHour * hours),
    hours,
    perHour
  };
}

function isJailed(profile) {
  const g = getGta(profile);
  const now = Date.now();
  if (g.jailUntil > now) {
    return { jailed: true, releaseAtSec: Math.ceil(g.jailUntil / 1000), stars: Math.max(1, g.wantedStars || 3) };
  }
  if (g.jailUntil > 0 && g.jailUntil <= now) {
    g.jailUntil = 0;
    g.wantedStars = 0;
  }
  return { jailed: false };
}

function maybeVoiceAnnounce(guild, text, ctx) {
  if (!guild || !ctx || !ctx.voiceSpeak || !ctx.config || !ctx.config.voiceSpeak) return;
  try {
    let targetVc = null;
    for (const ch of guild.channels.cache.values()) {
      if (!ch || typeof ch.isVoiceBased !== 'function' || !ch.isVoiceBased()) continue;
      if (guild.afkChannelId && ch.id === guild.afkChannelId) continue;
      const humans = ch.members ? ch.members.filter((m) => m && m.user && !m.user.bot).size : 0;
      if (humans > 0) {
        targetVc = ch;
        break;
      }
    }
    if (targetVc) {
      ctx.voiceSpeak.speak(targetVc, text, 'vi', {
        keepConnected: Boolean(ctx.config.stayInVoiceChannelId),
        voiceEngine: 'edge'
      });
    }
  } catch (_) {}
}

// ============================================================================
// SLASH COMMAND BUILDER: /gta (1 MASTER COMMAND -> 6 SUBCOMMANDS)
// ============================================================================

function buildGtaCommands() {
  return [
    new SlashCommandBuilder()
      .setName('gta')
      .setDescription('🌆 HOOTI CITY (GTA 6 Mode): Mua Xe, Bất Động Sản, Chợ Đen, Đua Xe & Cướp Ngân Hàng!')
      .addSubcommand((sc) =>
        sc
          .setName('shop')
          .setDescription('🛒 Mở Cửa Hàng Hooti City (Xe cộ, Bất động sản, Chợ đen, Đồ Flex)')
          .addStringOption((o) =>
            o
              .setName('danh_muc')
              .setDescription('Chọn gian hàng muốn xem trước')
              .setRequired(false)
              .addChoices(
                { name: '🚗 Showroom Siêu Xe', value: 'vehicles' },
                { name: '🏠 Bất Động Sản Sinh Tiền', value: 'properties' },
                { name: '🔫 Chợ Đen (Đồ Cướp & Phòng Thủ)', value: 'blackmarket' },
                { name: '👑 Đồ Flex & Danh Hiệu VIP', value: 'flex' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('tuido')
          .setDescription('🎒 Xem Gara xe, Bất động sản, Kho Chợ Đen & Mức Truy Nã ⭐')
          .addUserOption((o) =>
            o.setName('thanh_vien').setDescription('Xem hồ sơ dân chơi của người khác (bỏ trống = của bạn)').setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc.setName('thuhoach').setDescription('💰 Thu hoạch toàn bộ doanh thu thụ động từ các quán & Penthouse!')
      )
      .addSubcommand((sc) =>
        sc
          .setName('duaxe')
          .setDescription('🏎️ Thách đấu Đua Xe 1v1 PvP ăn tiền bằng xe trong Gara!')
          .addUserOption((o) => o.setName('doi_thu').setDescription('Tay đua bạn muốn thách đấu').setRequired(true))
          .addStringOption((o) => o.setName('cuoc').setDescription('Tiền cược mỗi bên (VD: 5000, 20k, all)').setRequired(true))
      )
      .addSubcommand((sc) =>
        sc
          .setName('heist')
          .setDescription('🏦 Mở phi vụ Cướp Ngân Hàng Co-Op (2–4 người) cực cháy!')
          .addStringOption((o) =>
            o
              .setName('quy_mo')
              .setDescription('Chọn mục tiêu phi vụ (mặc định: Chi Nhánh Hooti Bank)')
              .setRequired(false)
              .addChoices(
                { name: '🥉 Tiệm Vàng Phố Cổ (Phí 2k • Thưởng 35k–70k)', value: 'gold' },
                { name: '🥈 Chi Nhánh Hooti Bank (Phí 5k • Thưởng 90k–180k)', value: 'branch' },
                { name: '🥇 Ngân Hàng Trung Ương Vice City (Phí 12k • Thưởng 220k–450k)', value: 'central' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('vuotnguc')
          .setDescription('🚨 Đóng tiền bảo lãnh (5k) hoặc liều mình giải cứu đồng đội đang đi tù!')
          .addUserOption((o) =>
            o.setName('nguoi_bi_bat').setDescription('Chọn đồng đội muốn giải cứu (bỏ trống = tự bảo lãnh bản thân)').setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('karaoke')
          .setDescription('🎤 Quán Karaoke Tay Vịn (Vice City): Mở quán, tuyển đào PR, nâng cấp VIP, mở tiệc & ghé quán!')
          .addStringOption((o) =>
            o
              .setName('hanh_dong')
              .setDescription('Chọn thao tác (mặc định: Quản lý quán của bạn)')
              .setRequired(false)
              .addChoices(
                { name: '🎤 Quản lý Quán Karaoke của tôi', value: 'quanly' },
                { name: '🍻 Ghé quán bạn bè (Đặt phòng VIP & Bo đào)', value: 'ghe' },
                { name: '🏆 Bảng xếp hạng Ông Trùm Karaoke', value: 'top' }
              )
          )
          .addUserOption((o) =>
            o
              .setName('chu_quan')
              .setDescription('Chọn chủ quán bạn muốn ghé thăm / đặt phòng VIP')
              .setRequired(false)
          )
      )
  ];
}

// ============================================================================
// LOBBY PANEL (#🌆│hooti-city-gta)
// ============================================================================

function buildGtaLobbyPayload() {
  const embed = new EmbedBuilder()
    .setColor(0xff3e8a)
    .setTitle(GTA_LOBBY_TITLE)
    .setImage('https://raw.githubusercontent.com/ViperLe/NotiPeople/main/src/banner-economy.jpg')
    .setDescription(
      'Chào mừng tới **HOOTI CITY** — tiêu **Hooti Xu (`💶`)** kiếm được từ Sòng Bạc để sắm siêu xe, mở quán đẻ tiền, mua đồ Chợ Đen đi cướp và lập băng Cướp Ngân Hàng!\n\n' +
        '• 🛒 **`/gta shop`** — Mua **🚗 Siêu xe**, **🏠 Bất động sản sinh tiền/giờ**, **🔫 Đồ Chợ Đen**, **👑 Danh hiệu VIP**\n' +
        '• 🎤 **`/gta karaoke`** — Mở **Quán Karaoke Tay Vịn (Vice City)**: tuyển đào PR & Má Mì, nâng cấp VIP, mở tiệc đêm & ghé quán bạn bè!\n' +
        '• 🎒 **`/gta tuido`** — Xem Gara xe, quán đang vận hành, kho đồ cướp/phòng thủ & Sao Truy Nã `⭐`\n' +
        '• 💰 **`/gta thuhoach`** — Gom toàn bộ doanh thu thụ động từ Bất động sản & Két Karaoke\n' +
        '• 🏎️ **`/gta duaxe @tên <cược>`** — Kéo xe trong Gara ra đua 1v1 PvP ăn tiền\n' +
        '• 🏦 **`/gta heist`** — Lập băng **2–4 người** Cướp Ngân Hàng Co-Op *(thua đi tù, cứu bằng `/gta vuotnguc`!)*'
    )
    .setFooter({ text: 'Hooti City GTA Vice Edition • Dùng chung ví Hooti Xu với /danhbac' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gta:lobby:shop:vehicles').setLabel('Mở Shop').setEmoji('🛒').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('gta:lobby:tuido').setLabel('Túi Đồ & Gara').setEmoji('🎒').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('gta:lobby:thuhoach').setLabel('Thu Hoạch Quán').setEmoji('💰').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('gta:lobby:heist').setLabel('Mở Kèo Heist').setEmoji('🏦').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('gta:lobby:bail').setLabel('Bảo Lãnh Tù').setEmoji('🚨').setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gta:lobby:karaoke').setLabel('Quán Karaoke Vice City').setEmoji('🎤').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('gta:lobby:karaoketop').setLabel('Top Trùm Karaoke').setEmoji('🏆').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row, row2] };
}

async function ensureGtaLobby(client, channelId = GTA_CHANNEL_ID) {
  try {
    const ch = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || typeof ch.send !== 'function') return null;

    const payload = buildGtaLobbyPayload();
    const recent = await ch.messages.fetch({ limit: 15 }).catch(() => null);
    if (recent) {
      const existing = recent.find(
        (m) =>
          m.author &&
          client.user &&
          m.author.id === client.user.id &&
          m.embeds &&
          m.embeds.some((e) => e.title === GTA_LOBBY_TITLE)
      );
      if (existing) {
        await existing.edit(payload).catch(() => {});
        console.log('[gta] Da cap nhat Sanh HOOTI CITY tai #' + ch.name);
        return existing;
      }
    }
    const sent = await ch.send(payload);
    console.log('[gta] Da dang Sanh HOOTI CITY moi tai #' + ch.name + ' (msg ' + sent.id + ')');
    return sent;
  } catch (err) {
    console.error('[gta] Loi dang Sanh HOOTI CITY:', err && err.message ? err.message : err);
    return null;
  }
}

// ============================================================================
// SHOP UI (4 TABS + SELECT MENU MUA 1 CLICK)
// ============================================================================

function buildShopPayload(guild, user, category = 'vehicles') {
  const p = store.getProfile(guild.id, user.id, user.username);
  const g = getGta(p);

  const meta = {
    vehicles: { title: '🚗 SHOWROOM SIÊU XE — HOOTI CITY', color: 0xff3e8a, list: VEHICLES },
    properties: { title: '🏠 BẤT ĐỘNG SẢN SINH TIỀN — HOOTI CITY', color: 0x00f5d4, list: PROPERTIES },
    blackmarket: { title: '🔫 CHỢ ĐEN — ĐỒ CƯỚP & PHÒNG THỦ', color: 0xed4245, list: BLACK_MARKET },
    flex: { title: '👑 ĐỒ FLEX & DANH HIỆU VIP', color: 0xffb800, list: FLEX_ITEMS }
  };
  const cfg = meta[category] || meta.vehicles;

  const lines = cfg.list.map((it) => {
    let ownedTag = '';
    if (category === 'vehicles' && g.vehicles.includes(it.id)) ownedTag = ' ✅ *(Đã có)*';
    else if (category === 'properties' && g.properties.includes(it.id)) ownedTag = ' ✅ *(Đang sở hữu)*';
    else if (category === 'blackmarket' && it.consumable && (g.items[it.id] || 0) > 0) {
      ownedTag = ' 🎒 *(Đang có: x' + g.items[it.id] + ')*';
    } else if (category === 'flex') {
      if ((it.title && g.titles.includes(it.title)) || (it.vipBadge && p.vipItems.includes(it.vipBadge))) {
        ownedTag = ' ✅ *(Đã có)*';
      }
    }

    const extra =
      category === 'vehicles'
        ? ' • ⚡ Tốc độ `' + it.speed + '` • 🚔 Trốn chốt `+' + Math.round(it.escapeBonus * 100) + '%`'
        : category === 'properties'
          ? ' • 💵 `+' + it.perHour.toLocaleString('en-US') + ' 💶/giờ`'
          : '';

    return '**' + it.name + '** — `' + store.formatMoney(it.price) + '`' + ownedTag + extra + '\n↳ *' + it.desc + '*';
  });

  const embed = new EmbedBuilder()
    .setColor(cfg.color)
    .setTitle(cfg.title)
    .setDescription(
      '💶 **Ví tiền mặt của bạn:** `' +
        store.formatMoney(p.cash) +
        '` *(rút thêm Bank bằng `/danhbac bank` nếu cần)*\n\n' +
        lines.join('\n\n')
    )
    .setFooter({ text: 'Chọn món ở thanh chọn bên dưới để mua ngay lập tức!' });

  const tabRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gta:shop:tab:vehicles')
      .setLabel('Xe cộ')
      .setEmoji('🚗')
      .setStyle(category === 'vehicles' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('gta:shop:tab:properties')
      .setLabel('Bất động sản')
      .setEmoji('🏠')
      .setStyle(category === 'properties' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('gta:shop:tab:blackmarket')
      .setLabel('Chợ đen')
      .setEmoji('🔫')
      .setStyle(category === 'blackmarket' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('gta:shop:tab:flex')
      .setLabel('Đồ Flex')
      .setEmoji('👑')
      .setStyle(category === 'flex' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId('gta:shop:buy:' + category)
    .setPlaceholder('🛒 Chọn món muốn mua trong mục này...')
    .addOptions(
      cfg.list.map((it) => ({
        label: it.name.slice(0, 95),
        description: store.formatMoney(it.price) + ' — ' + it.desc.slice(0, 70),
        value: it.id
      }))
    );

  return { embeds: [embed], components: [tabRow, new ActionRowBuilder().addComponents(select)] };
}

// ============================================================================
// TUI DO & GARA (/gta tuido)
// ============================================================================

function buildInventoryPayload(guild, targetUser, isSelf) {
  const p = store.getProfile(guild.id, targetUser.id, targetUser.username);
  const g = getGta(p);
  const activeVeh = getActiveVehicle(p);
  const harvest = calcPendingHarvest(p);
  const krSummary = gtaKaraoke.getKaraokeSummaryLine(p);
  const krObj = gtaKaraoke.getKaraoke(p);
  const krVault = krObj.owned ? Math.floor(krObj.vault || 0) : 0;
  const totalHarvestBtn = harvest.amount + krVault;
  const jail = isJailed(p);
  const now = Date.now();

  const vehList =
    g.vehicles.length > 0
      ? g.vehicles
          .map((id) => {
            const v = VEHICLES.find((x) => x.id === id);
            if (!v) return null;
            return v.name + (activeVeh && activeVeh.id === v.id ? ' **(Đang lái)**' : '');
          })
          .filter(Boolean)
          .join('\n• ')
      : '*(Chưa có xe — vào `/gta shop` tậu ngay 1 chiếc!)*';

  const propList =
    g.properties.length > 0
      ? g.properties
          .map((id) => {
            const pr = PROPERTIES.find((x) => x.id === id);
            return pr ? pr.name + ' (`+' + pr.perHour.toLocaleString('en-US') + ' 💶/h`)' : null;
          })
          .filter(Boolean)
          .join('\n• ')
      : '*(Chưa có quán/nhà nào — mua Bất động sản để tự đẻ tiền mỗi giờ!)*';

  const bmParts = [];
  for (const it of BLACK_MARKET) {
    if (it.consumable && (g.items[it.id] || 0) > 0) {
      bmParts.push(it.name + ' `x' + g.items[it.id] + '`');
    }
  }
  if (g.dogUntil > now) bmParts.push('🐕 Chó Becgie *(còn tới <t:' + Math.floor(g.dogUntil / 1000) + ':R>)*');
  if (g.guardUntil > now) bmParts.push('🛡️ Vệ Sĩ Riêng *(còn tới <t:' + Math.floor(g.guardUntil / 1000) + ':R>)*');

  const statusLine = jail.jailed
    ? '🚨 **ĐANG TRONG TÙ (' + '⭐'.repeat(jail.stars) + ')** — Ra tù <t:' + jail.releaseAtSec + ':R> *(dùng `/gta vuotnguc`!)*'
    : '🟢 **Tự do** • ' + (g.activeTitle ? '**' + g.activeTitle + '**' : 'Dân chơi Hooti City');

  const embed = new EmbedBuilder()
    .setColor(jail.jailed ? 0xed4245 : 0x00f5d4)
    .setAuthor({
      name: '🌆 Hồ Sơ Dân Chơi Hooti City — ' + targetUser.username,
      iconURL: typeof targetUser.displayAvatarURL === 'function' ? targetUser.displayAvatarURL({ size: 128 }) : undefined
    })
    .setDescription(
      statusLine +
        '\n💶 **Ví tiền mặt:** `' +
        store.formatMoney(p.cash) +
        '` • 🏦 **Bank:** `' +
        store.formatMoney(p.bank) +
        '`\n━━━━━━━━━━━━━━━━━━\n' +
        '**🚗 Gara Xe (' +
        g.vehicles.length +
        '/' +
        VEHICLES.length +
        ')' +
        (activeVeh ? ' — ⚡ Tốc độ `' + activeVeh.speed + '` • 🚔 Trốn chốt `+' + Math.round(activeVeh.escapeBonus * 100) + '%`' : '') +
        ':**\n• ' +
        vehList +
        '\n\n**🏠 Bất Động Sản (' +
        g.properties.length +
        '/' +
        PROPERTIES.length +
        ' — `+' +
        harvest.perHour.toLocaleString('en-US') +
        ' 💶/giờ`):**\n• ' +
        propList +
        (harvest.perHour > 0 ? '\n↳ 💰 **Đang chờ thu hoạch:** **`' + store.formatMoney(harvest.amount) + '`**' : '') +
        '\n\n**🎤 Mô Hình Karaoke Tay Vịn (Vice City):**\n' +
        (krSummary || '*(Chưa mở quán — gõ `/gta karaoke` để khai trương quán Karaoke đẻ tiền cực khủng!)*') +
        '\n\n**🔫 Kho Chợ Đen & Phòng Thủ:**\n' +
        (bmParts.length > 0 ? bmParts.join(' • ') : '*(Trống — mua đồ phòng thủ hoặc đi cướp tại `/gta shop`!)*')
    );

  const components = [];
  if (isSelf) {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('gta:lobby:thuhoach')
          .setLabel('Thu hoạch (' + totalHarvestBtn.toLocaleString('en-US') + ')')
          .setEmoji('💰')
          .setStyle(ButtonStyle.Success)
          .setDisabled(totalHarvestBtn < 10),
        new ButtonBuilder().setCustomId('gta:lobby:karaoke').setLabel('Quán Karaoke').setEmoji('🎤').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('gta:lobby:shop:vehicles').setLabel('Mở Shop').setEmoji('🛒').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('gta:lobby:heist').setLabel('Mở Heist').setEmoji('🏦').setStyle(ButtonStyle.Danger)
      )
    );
  }

  return { embeds: [embed], components };
}

// ============================================================================
// THU HOACH TIEN BAT DONG SAN
// ============================================================================

async function runHarvest(interaction, ephemeral = false) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const g = getGta(p);
  const info = calcPendingHarvest(p);
  const k = gtaKaraoke.getKaraoke(p);
  const krInfo = k.owned ? gtaKaraoke.accrueKaraokeVault(p) : { vault: 0, perHour: 0 };

  if (info.perHour <= 0 && !k.owned) {
    return interaction.reply({
      content: '🏠 Bạn chưa sở hữu bất động sản hay quán Karaoke nào! Mở **`/gta shop`** hoặc **`/gta karaoke`** để bắt đầu đẻ tiền mỗi giờ nhé.',
      flags: EPHEMERAL_FLAG
    });
  }

  const propReady = info.amount >= 10;
  const krReady = k.owned && krInfo.vault >= 50;
  if (!propReady && !krReady) {
    return interaction.reply({
      content:
        '⏳ Doanh thu mới tích được ít quá (BĐS: `' +
        info.amount +
        ' 💶`' +
        (k.owned ? ' • Két Karaoke: `' + krInfo.vault + ' 💶`' : '') +
        '), đợi thêm lát nữa rồi gom một thể nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  let totalGain = 0;
  const detailLines = [];
  let anyLucky = false;

  if (propReady) {
    // Su kien ngau nhien: 20% dong khach x1.5 doanh thu!
    const lucky = Math.random() < 0.2;
    if (lucky) anyLucky = true;
    const propAmt = lucky ? Math.floor(info.amount * 1.5) : info.amount;
    g.lastHarvestAt = Date.now();
    totalGain += propAmt;
    detailLines.push(
      '🏠 **Bất động sản (' +
        g.properties.length +
        ' cơ sở • `' +
        info.perHour.toLocaleString('en-US') +
        ' 💶/h`):** **`+' +
        store.formatMoney(propAmt) +
        '`**' +
        (lucky ? ' 🔥 *(Đông khách x1.5!)*' : '')
    );
  }

  if (krReady) {
    const clubTitle = k.name || gtaKaraoke.getVenue(k.level).name;
    let krAmt = krInfo.vault;
    let krNote = '';
    if (k.heat >= 75 && Math.random() < 0.25) {
      const cut = Math.floor(krAmt * 0.15);
      krAmt -= cut;
      k.heat = Math.max(25, k.heat - 30);
      krNote = ' *(⚠️ Heat cao bị trích phạt ' + store.formatMoney(cut) + ')*';
    }
    k.vault = 0;
    k.totalEarned += krAmt;
    totalGain += krAmt;
    detailLines.push(
      '🎤 **Két Karaoke "' +
        clubTitle +
        '" (`' +
        krInfo.perHour.toLocaleString('en-US') +
        ' 💶/h`):** **`+' +
        store.formatMoney(krAmt) +
        '`**' +
        krNote
    );
  }

  p.cash += totalGain;
  store.markDirty();
  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    totalGain,
    0,
    '💰 Thu hoạch doanh thu Hooti City' + (anyLucky ? ' (🔥 x1.5!)' : ''),
    p
  );

  return interaction.reply({
    embeds: [
      new EmbedBuilder()
        .setColor(anyLucky ? 0xffb800 : 0x57f287)
        .setTitle('💰 THU HOẠCH DOANH THU HOOTI CITY')
        .setDescription(
          '<@' +
            user.id +
            '> vừa đi gom tiền từ hệ thống kinh doanh:\n\n' +
            detailLines.join('\n') +
            '\n\n💵 **Tổng thu về:** **`+' +
            store.formatMoney(totalGain) +
            '`**\n' +
            '💶 **Ví tiền mặt hiện tại:** `' +
            store.formatMoney(p.cash) +
            '`'
        )
    ],
    flags: ephemeral ? EPHEMERAL_FLAG : undefined
  });
}

// ============================================================================
// DUA XE 1v1 PVP (/gta duaxe)
// ============================================================================

async function startRace(interaction, opponent, rawBet) {
  const guild = interaction.guild;
  const user = interaction.user;
  if (!opponent || opponent.bot || opponent.id === user.id) {
    return interaction.reply({ content: '❌ Hãy chọn 1 thành viên thật khác trong server để rủ đua xe!', flags: EPHEMERAL_FLAG });
  }

  const p1 = store.getProfile(guild.id, user.id, user.username);
  const p2 = store.getProfile(guild.id, opponent.id, opponent.username);
  const jail1 = isJailed(p1);
  if (jail1.jailed) {
    return interaction.reply({
      content: '🚨 Bạn đang ngồi tù tới <t:' + jail1.releaseAtSec + ':R>, dùng `/gta vuotnguc` để ra tù trước khi đi đua xe nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  const parsed = store.parseBet(rawBet, p1.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });
  const bet = parsed.amount;
  if (p2.cash < bet) {
    return interaction.reply({
      content: '😅 Đối thủ <@' + opponent.id + '> hiện chỉ có `' + store.formatMoney(p2.cash) + '` tiền mặt — không đủ nhận kèo đua `' + store.formatMoney(bet) + '`!',
      flags: EPHEMERAL_FLAG
    });
  }

  const v1 = getActiveVehicle(p1) || { name: '🚲 Xe đạp mượn', speed: 20 };
  const v2 = getActiveVehicle(p2) || { name: '🚲 Xe đạp mượn', speed: 20 };

  const race = {
    id: makeId('rc'),
    guildId: guild.id,
    p1Id: user.id,
    p1Name: user.username,
    p2Id: opponent.id,
    p2Name: opponent.username,
    bet,
    finished: false,
    expiresAt: Date.now() + 3 * 60 * 1000
  };
  trimMap(raceChallenges);
  raceChallenges.set(race.id, race);

  const embed = new EmbedBuilder()
    .setColor(0xff3e8a)
    .setTitle('🏎️ KÈO ĐUA XE ĐÊM HOOTI CITY (1v1 PvP)')
    .setDescription(
      '🔥 <@' +
        user.id +
        '> (`' +
        v1.name +
        '` • ⚡' +
        v1.speed +
        ') thách đấu <@' +
        opponent.id +
        '> (`' +
        v2.name +
        '` • ⚡' +
        v2.speed +
        ')!\n\n' +
        '💰 **Tiền độ mỗi bên:** `' +
        store.formatMoney(bet) +
        '`\n' +
        '⏳ Hết hạn <t:' +
        Math.floor(race.expiresAt / 1000) +
        ':R>'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gta:race:accept:' + race.id).setLabel('Nhận kèo & Vít ga!').setEmoji('🏁').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('gta:race:decline:' + race.id).setLabel('Quay xe').setEmoji('🛑').setStyle(ButtonStyle.Secondary)
  );

  return interaction.reply({ content: '<@' + opponent.id + '>', embeds: [embed], components: [row] });
}

// ============================================================================
// CUOP NGAN HANG CO-OP (/gta heist)
// ============================================================================

function renderHeistLobby(heist) {
  const tier = HEIST_TIERS[heist.tierKey];
  const memberLines = HEIST_ROLES.map((r) => {
    const uid = heist.roles[r.id];
    return r.label + ': ' + (uid ? '<@' + uid + '>' : '*(Đang trống — bấm nút nhận vai!)*');
  });
  const count = Object.values(heist.roles).filter(Boolean).length;

  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setTitle('🏦 PHI VỤ CƯỚP NGÂN HÀNG CO-OP — ' + tier.label)
    .setDescription(
      '👤 **Chủ mưu:** <@' +
        heist.leaderId +
        '> • **Phí chuẩn bị:** `' +
        store.formatMoney(tier.entryCost) +
        '/người`\n' +
        '💰 **Chiến lợi phẩm dự kiến:** `' +
        store.formatMoney(tier.minLoot) +
        ' – ' +
        store.formatMoney(tier.maxLoot) +
        '` *(chia đều team)*\n' +
        '🚗 *Tài Xế có siêu xe & thành viên có đồ Chợ Đen sẽ tự cộng % thành công cho cả đội!*\n\n' +
        '**Đội hình hiện tại (' +
        count +
        '/4 — cần tối thiểu 2 người):**\n' +
        memberLines.join('\n')
    )
    .setFooter({ text: 'Chủ mưu bấm "🚀 Bắt đầu phi vụ" khi đã đủ từ 2 người trở lên!' });

  const roleRow = new ActionRowBuilder().addComponents(
    HEIST_ROLES.map((r) =>
      new ButtonBuilder()
        .setCustomId('gta:heist:join:' + heist.id + ':' + r.id)
        .setLabel(r.label.replace(/^[^\s]+\s/, ''))
        .setEmoji(r.emoji)
        .setStyle(heist.roles[r.id] ? ButtonStyle.Success : ButtonStyle.Secondary)
    )
  );

  const ctrlRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gta:heist:start:' + heist.id)
      .setLabel('Bắt đầu phi vụ! (' + count + '/4)')
      .setEmoji('🚀')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(count < 2),
    new ButtonBuilder().setCustomId('gta:heist:cancel:' + heist.id).setLabel('Hủy phi vụ').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [roleRow, ctrlRow] };
}

async function openHeist(interaction, tierKey = 'branch') {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const jail = isJailed(p);
  if (jail.jailed) {
    return interaction.reply({
      content: '🚨 Bạn đang ngồi tù tới <t:' + jail.releaseAtSec + ':R> nên chưa mở phi vụ Heist được! Dùng `/gta vuotnguc` nhé.',
      flags: EPHEMERAL_FLAG
    });
  }

  const tier = HEIST_TIERS[tierKey] || HEIST_TIERS.branch;
  if (p.cash < tier.entryCost) {
    return interaction.reply({
      content: '💸 Cần `' + store.formatMoney(tier.entryCost) + '` tiền mặt để mở phi vụ **' + tier.label + '**!',
      flags: EPHEMERAL_FLAG
    });
  }

  const heist = {
    id: makeId('hs'),
    guildId: guild.id,
    leaderId: user.id,
    tierKey: tier.key,
    roles: { hacker: user.id, driver: null, gunner: null, safe: null },
    finished: false,
    expiresAt: Date.now() + 5 * 60 * 1000
  };
  trimMap(heistLobbies);
  heistLobbies.set(heist.id, heist);

  return interaction.reply(renderHeistLobby(heist));
}

// ============================================================================
// VUOT NGUC & BAO LANH (/gta vuotnguc)
// ============================================================================

async function runPrisonBreak(interaction, targetUser, ephemeral = false) {
  const guild = interaction.guild;
  const user = interaction.user;
  const actor = store.getProfile(guild.id, user.id, user.username);
  const target = targetUser || user;
  const tp = store.getProfile(guild.id, target.id, target.username);
  const jail = isJailed(tp);

  if (!jail.jailed) {
    return interaction.reply({
      content: '😎 ' + (target.id === user.id ? 'Bạn' : '<@' + target.id + '>') + ' hiện đang tự do, không bị ngồi tù nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  // Tu bao lanh ban than: 5,000 xu
  if (target.id === user.id) {
    const BAIL = 5_000;
    if (actor.cash < BAIL) {
      return interaction.reply({
        content: '💸 Cần `' + store.formatMoney(BAIL) + '` tiền mặt để tự đóng bảo lãnh ra tù (hoặc nhờ bạn bè dùng `/gta vuotnguc @' + user.username + '` giải cứu miễn phí)!',
        flags: EPHEMERAL_FLAG
      });
    }
    actor.cash -= BAIL;
    const g = getGta(actor);
    g.jailUntil = 0;
    g.wantedStars = 0;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, -BAIL, 0, '🚨 Đóng tiền bảo lãnh ra tù', actor);
    return interaction.reply({
      content: '🕊️ <@' + user.id + '> đã chi **`' + store.formatMoney(BAIL) + '`** đóng tiền bảo lãnh và được thả tự do ngay lập tức!',
      flags: ephemeral ? EPHEMERAL_FLAG : undefined
    });
  }

  // Giai cuu dong doi vuot nguc!
  const actorJail = isJailed(actor);
  if (actorJail.jailed) {
    return interaction.reply({
      content: '😂 Bạn cũng đang ngồi chung xà lim tới <t:' + actorJail.releaseAtSec + ':R>, tự bảo lãnh trước đi bro!',
      flags: EPHEMERAL_FLAG
    });
  }

  const veh = getActiveVehicle(actor);
  const chance = 0.55 + (veh ? veh.escapeBonus * 0.5 : 0);
  const ok = Math.random() < chance;
  if (ok) {
    const tg = getGta(tp);
    tg.jailUntil = 0;
    tg.wantedStars = 0;
    store.markDirty();
    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle('🚁 GIẢI CỨU VƯỢT NGỤC THÀNH CÔNG!')
          .setDescription(
            '<@' +
              user.id +
              '>' +
              (veh ? ' lái **' + veh.name + '**' : '') +
              ' tông thẳng cổng trại giam cứu <@' +
              target.id +
              '> tẩu thoát ngoạn mục!!'
          )
      ]
    });
  } else {
    const ag = getGta(actor);
    ag.jailUntil = Date.now() + 6 * 60 * 1000;
    ag.wantedStars = 3;
    store.markDirty();
    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xed4245)
          .setTitle('🚔 GIẢI CỨU BẤT THÀNH — VÀO NGỒI CHUNG XÀ LIM!')
          .setDescription(
            '<@' +
              user.id +
              '> chưa kịp phá khóa cho <@' +
              target.id +
              '> thì bị còi hú vây kín — cả hai cùng ngồi tâm sự thêm **6 phút**!'
          )
      ]
    });
  }
}

// ============================================================================
// ROUTER FOR /gta & gta:* INTERACTIONS
// ============================================================================

function isGtaInteraction(interaction) {
  return Boolean(interaction && typeof interaction.customId === 'string' && interaction.customId.startsWith('gta:'));
}

async function handleGtaSlash(interaction, ctx) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: '❌ Chỉ dùng trong server!', flags: EPHEMERAL_FLAG });

  const sub = interaction.options.getSubcommand();
  if (sub === 'shop') {
    const cat = interaction.options.getString('danh_muc') || 'vehicles';
    return interaction.reply(buildShopPayload(guild, interaction.user, cat));
  }
  if (sub === 'tuido') {
    const target = interaction.options.getUser('thanh_vien') || interaction.user;
    return interaction.reply(buildInventoryPayload(guild, target, target.id === interaction.user.id));
  }
  if (sub === 'thuhoach') {
    return runHarvest(interaction, false);
  }
  if (sub === 'duaxe') {
    return startRace(interaction, interaction.options.getUser('doi_thu', true), interaction.options.getString('cuoc', true));
  }
  if (sub === 'heist') {
    return openHeist(interaction, interaction.options.getString('quy_mo') || 'branch');
  }
  if (sub === 'vuotnguc') {
    return runPrisonBreak(interaction, interaction.options.getUser('nguoi_bi_bat'), false);
  }
  if (sub === 'karaoke') {
    return gtaKaraoke.handleKaraokeSlash(interaction, ctx, { isJailed, maybeVoiceAnnounce });
  }
}

async function handleInteraction(interaction, ctx) {
  const cid = interaction.customId;
  const guild = interaction.guild;
  const user = interaction.user;

  try {
    // 0. KARAOKE TAY VIN (VICE CITY) INTERACTIONS
    if (cid.startsWith('gta:kr:')) {
      return gtaKaraoke.handleKaraokeInteraction(interaction, ctx, { isJailed, maybeVoiceAnnounce });
    }

    // 1. LOBBY SHORTCUT BUTTONS
    if (interaction.isButton() && cid.startsWith('gta:lobby:')) {
      const rest = cid.slice('gta:lobby:'.length);
      if (rest.startsWith('shop:')) {
        const cat = rest.split(':')[1] || 'vehicles';
        return interaction.reply({ ...buildShopPayload(guild, user, cat), flags: EPHEMERAL_FLAG });
      }
      if (rest === 'tuido') {
        return interaction.reply({ ...buildInventoryPayload(guild, user, true), flags: EPHEMERAL_FLAG });
      }
      if (rest === 'thuhoach') {
        return runHarvest(interaction, true);
      }
      if (rest === 'heist') {
        return openHeist(interaction, 'branch');
      }
      if (rest === 'bail') {
        return runPrisonBreak(interaction, user, true);
      }
      if (rest === 'karaoke') {
        return interaction.reply({ ...gtaKaraoke.buildDashboardPayload(guild, user, true), flags: EPHEMERAL_FLAG });
      }
      if (rest === 'karaoketop') {
        return interaction.reply({ ...gtaKaraoke.buildTopClubsPayload(guild), flags: EPHEMERAL_FLAG });
      }
      return;
    }

    // 2. SHOP CATEGORY TABS
    if (interaction.isButton() && cid.startsWith('gta:shop:tab:')) {
      const cat = cid.slice('gta:shop:tab:'.length);
      return interaction.update(buildShopPayload(guild, user, cat));
    }

    // 3. SHOP BUY SELECT MENU
    if (interaction.isStringSelectMenu() && cid.startsWith('gta:shop:buy:')) {
      const cat = cid.slice('gta:shop:buy:'.length);
      const itemId = interaction.values && interaction.values[0];
      const p = store.getProfile(guild.id, user.id, user.username);
      const g = getGta(p);

      const lists = { vehicles: VEHICLES, properties: PROPERTIES, blackmarket: BLACK_MARKET, flex: FLEX_ITEMS };
      const item = (lists[cat] || []).find((x) => x.id === itemId);
      if (!item) return interaction.reply({ content: '❌ Không tìm thấy món hàng này!', flags: EPHEMERAL_FLAG });

      // Kiem tra da so huu chua (tru do tieu hao)
      if (cat === 'vehicles' && g.vehicles.includes(item.id)) {
        g.activeVehicle = item.id;
        store.markDirty();
        return interaction.reply({
          content: '🚘 Bạn đã sở hữu **' + item.name + '** sẵn rồi — đã đổi sang lái chiếc này làm xe chính!',
          flags: EPHEMERAL_FLAG
        });
      }
      if (cat === 'properties' && g.properties.includes(item.id)) {
        return interaction.reply({ content: '🏠 Bạn đã sở hữu **' + item.name + '** rồi!', flags: EPHEMERAL_FLAG });
      }
      if (cat === 'flex') {
        if (item.title && g.titles.includes(item.title)) {
          g.activeTitle = item.title;
          store.markDirty();
          return interaction.reply({ content: '👑 Đã trang bị lại danh hiệu **' + item.title + '**!', flags: EPHEMERAL_FLAG });
        }
        if (item.vipBadge && p.vipItems.includes(item.vipBadge)) {
          return interaction.reply({ content: '💍 Bạn đã có **' + item.vipBadge + '** trong bộ sưu tập rồi!', flags: EPHEMERAL_FLAG });
        }
      }

      if (p.cash < item.price) {
        return interaction.reply({
          content:
            '💸 Ví tiền mặt bạn còn `' +
            store.formatMoney(p.cash) +
            '`, cần `' +
            store.formatMoney(item.price) +
            '` để mua **' +
            item.name +
            '**! *(Dùng `/danhbac bank rut` nếu tiền đang trong Bank)*',
          flags: EPHEMERAL_FLAG
        });
      }

      p.cash -= item.price;
      let extraMsg = '';
      if (cat === 'vehicles') {
        g.vehicles.push(item.id);
        g.activeVehicle = item.id;
        extraMsg = ' *(Đã đậu vào Gara và chọn làm xe chính!)*';
      } else if (cat === 'properties') {
        if (g.properties.length === 0) g.lastHarvestAt = Date.now();
        g.properties.push(item.id);
        extraMsg = ' *(Đã khai trương, bắt đầu sinh `+' + item.perHour.toLocaleString('en-US') + ' 💶/giờ`!)*';
      } else if (cat === 'blackmarket') {
        if (item.consumable) {
          g.items[item.id] = (g.items[item.id] || 0) + 1;
          extraMsg = ' *(Đang có `x' + g.items[item.id] + '` trong Kho Chợ Đen)*';
        } else if (item.id === 'dog') {
          g.dogUntil = Math.max(Date.now(), g.dogUntil) + item.durationMs;
          extraMsg = ' *(Chó Becgie sẽ canh ví cho bạn tới <t:' + Math.floor(g.dogUntil / 1000) + ':R>!)*';
        } else if (item.id === 'guard') {
          g.guardUntil = Math.max(Date.now(), g.guardUntil) + item.durationMs;
          extraMsg = ' *(Vệ Sĩ bảo vệ tuyệt đối tới <t:' + Math.floor(g.guardUntil / 1000) + ':R>!)*';
        }
      } else if (cat === 'flex') {
        if (item.title) {
          g.titles.push(item.title);
          g.activeTitle = item.title;
        }
        if (item.vipBadge && !p.vipItems.includes(item.vipBadge)) {
          p.vipItems.push(item.vipBadge);
        }
        extraMsg = ' *(Đã gắn lên hồ sơ của bạn!)*';
      }

      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -item.price, 0, '🛒 Mua ' + item.name + ' tại Hooti City Shop', p);

      await interaction.update(buildShopPayload(guild, user, cat)).catch(() => {});
      return interaction.followUp({
        content: '🎉 Mua thành công **' + item.name + '** với giá `' + store.formatMoney(item.price) + '`!' + extraMsg + '\n💶 Ví còn lại: `' + store.formatMoney(p.cash) + '`',
        flags: EPHEMERAL_FLAG
      });
    }

    // 4. RACE 1v1 BUTTONS
    if (interaction.isButton() && cid.startsWith('gta:race:')) {
      const [, , act, rId] = cid.split(':');
      const race = raceChallenges.get(rId);
      if (!race || race.finished) return interaction.reply({ content: '⏳ Kèo đua xe này đã kết thúc!', flags: EPHEMERAL_FLAG });
      if (Date.now() > race.expiresAt) {
        race.finished = true;
        raceChallenges.delete(rId);
        return interaction.update({ content: '⌛ Kèo đua xe đã hết hạn!', components: [] });
      }
      if (user.id !== race.p2Id) {
        return interaction.reply({ content: '🚫 Chỉ đối thủ <@' + race.p2Id + '> mới bấm được nút này!', flags: EPHEMERAL_FLAG });
      }
      race.finished = true;
      raceChallenges.delete(rId);

      if (act === 'decline') {
        return interaction.update({
          embeds: [new EmbedBuilder().setColor(0x95a5a6).setDescription('🛑 <@' + race.p2Id + '> đã quay xe từ chối kèo đua!')],
          components: []
        });
      }

      const p1 = store.getProfile(guild.id, race.p1Id, race.p1Name);
      const p2 = store.getProfile(guild.id, race.p2Id, race.p2Name);
      if (p1.cash < race.bet || p2.cash < race.bet) {
        return interaction.update({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription('❌ Một trong hai tay đua không còn đủ `' + store.formatMoney(race.bet) + '` tiền mặt!')],
          components: []
        });
      }

      const v1 = getActiveVehicle(p1) || { name: '🚲 Xe đạp mượn', speed: 20 };
      const v2 = getActiveVehicle(p2) || { name: '🚲 Xe đạp mượn', speed: 20 };

      const events = [
        { text: '⚡ Bật Nitro phun lửa', delta: 18 },
        { text: '🔥 Bốc đầu qua cua cực ngọt', delta: 12 },
        { text: '💨 Núp gió vượt mặt', delta: 8 },
        { text: '🚧 Dính ổ gà loạng choạng', delta: -10 },
        { text: '🚔 Né chốt thổi nồng độ cồn hú hồn', delta: -14 },
        { text: '🔧 Tuột xích mất đà', delta: -8 }
      ];
      const e1 = events[randInt(0, events.length - 1)];
      const e2 = events[randInt(0, events.length - 1)];
      const s1 = v1.speed + e1.delta + randInt(1, 25);
      const s2 = v2.speed + e2.delta + randInt(1, 25);

      let resText = '';
      let color = 0x95a5a6;
      if (s1 > s2) {
        p1.cash += race.bet;
        p2.cash -= race.bet;
        color = 0x57f287;
        resText = '🏆 **<@' + race.p1Id + '> VỀ ĐÍCH ĐẦU TIÊN!** Ăn gọn **`+' + store.formatMoney(race.bet) + '`**!';
        store.postBalanceLog(interaction.client, guild, { id: race.p1Id, username: race.p1Name }, race.bet, 0, '🏎️ Thắng đua xe 1v1 trước ' + race.p2Name, p1);
        store.postBalanceLog(interaction.client, guild, user, -race.bet, 0, '🏎️ Thua đua xe 1v1 trước ' + race.p1Name, p2);
      } else if (s2 > s1) {
        p2.cash += race.bet;
        p1.cash -= race.bet;
        color = 0x57f287;
        resText = '🏆 **<@' + race.p2Id + '> BỨT TỐC LẬT KÈO!** Ăn gọn **`+' + store.formatMoney(race.bet) + '`**!';
        store.postBalanceLog(interaction.client, guild, user, race.bet, 0, '🏎️ Thắng đua xe 1v1 trước ' + race.p1Name, p2);
        store.postBalanceLog(interaction.client, guild, { id: race.p1Id, username: race.p1Name }, -race.bet, 0, '🏎️ Thua đua xe 1v1 trước ' + race.p2Name, p1);
      } else {
        resText = '🤝 **CÁN ĐÍCH CÙNG LÚC!** Hòa tiền, không ai mất xu nào!';
      }
      store.markDirty();

      return interaction.update({
        embeds: [
          new EmbedBuilder()
            .setColor(color)
            .setTitle('🏁 KẾT QUẢ ĐUA XE HOOTI CITY')
            .setDescription(
              '🏎️ <@' +
                race.p1Id +
                '> (`' +
                v1.name +
                '`) — ' +
                e1.text +
                ' → **`' +
                s1 +
                ' điểm`**\n' +
                '🏎️ <@' +
                race.p2Id +
                '> (`' +
                v2.name +
                '`) — ' +
                e2.text +
                ' → **`' +
                s2 +
                ' điểm`**\n\n' +
                resText
            )
        ],
        components: []
      });
    }

    // 5. CO-OP HEIST BUTTONS
    if (interaction.isButton() && cid.startsWith('gta:heist:')) {
      const parts = cid.split(':');
      const act = parts[2];
      const hId = parts[3];
      const heist = heistLobbies.get(hId);
      if (!heist || heist.finished) return interaction.reply({ content: '⏳ Phi vụ Heist này đã kết thúc!', flags: EPHEMERAL_FLAG });

      const tier = HEIST_TIERS[heist.tierKey];

      if (act === 'cancel') {
        if (user.id !== heist.leaderId) {
          return interaction.reply({ content: '🚫 Chỉ chủ mưu <@' + heist.leaderId + '> mới hủy được phi vụ!', flags: EPHEMERAL_FLAG });
        }
        heist.finished = true;
        heistLobbies.delete(hId);
        return interaction.update({
          embeds: [new EmbedBuilder().setColor(0x95a5a6).setDescription('🛑 Chủ mưu đã hủy phi vụ **' + tier.label + '**.')],
          components: []
        });
      }

      if (act === 'join') {
        const roleId = parts[4];
        const p = store.getProfile(guild.id, user.id, user.username);
        const jail = isJailed(p);
        if (jail.jailed) {
          return interaction.reply({ content: '🚨 Bạn đang ngồi tù tới <t:' + jail.releaseAtSec + ':R>, không tham gia Heist được!', flags: EPHEMERAL_FLAG });
        }
        if (p.cash < tier.entryCost) {
          return interaction.reply({ content: '💸 Cần `' + store.formatMoney(tier.entryCost) + '` tiền mặt để vào đội hình!', flags: EPHEMERAL_FLAG });
        }
        if (heist.roles[roleId] && heist.roles[roleId] !== user.id) {
          return interaction.reply({ content: '❌ Vai trò này đã có <@' + heist.roles[roleId] + '> nhận rồi — chọn vai khác nhé!', flags: EPHEMERAL_FLAG });
        }
        // Bo vai cu neu user chuyen sang vai khac
        for (const k of Object.keys(heist.roles)) {
          if (heist.roles[k] === user.id) heist.roles[k] = null;
        }
        heist.roles[roleId] = user.id;
        return interaction.update(renderHeistLobby(heist));
      }

      if (act === 'start') {
        if (user.id !== heist.leaderId) {
          return interaction.reply({ content: '🚫 Chỉ chủ mưu <@' + heist.leaderId + '> mới bấm bắt đầu được!', flags: EPHEMERAL_FLAG });
        }
        const teamIds = [...new Set(Object.values(heist.roles).filter(Boolean))];
        if (teamIds.length < 2) {
          return interaction.reply({ content: '❌ Cần ít nhất **2 người** để thực hiện phi vụ Cướp Ngân Hàng!', flags: EPHEMERAL_FLAG });
        }

        // Kiem tra du phi chuan bi
        const teamProfiles = [];
        for (const uid of teamIds) {
          const prof = store.getProfile(guild.id, uid);
          if (prof.cash < tier.entryCost) {
            return interaction.reply({
              content: '❌ <@' + uid + '> không còn đủ `' + store.formatMoney(tier.entryCost) + '` phí chuẩn bị!',
              flags: EPHEMERAL_FLAG
            });
          }
          teamProfiles.push({ uid, prof });
        }

        heist.finished = true;
        heistLobbies.delete(hId);

        // Tinh ty le thanh cong thuc te tu Xe + Do Cho Den + So thanh vien!
        let bonusChance = (teamIds.length - 2) * 0.06; // 3 nguoi +6%, 4 nguoi +12%
        const bonusNotes = [];

        if (heist.roles.driver) {
          const dp = store.getProfile(guild.id, heist.roles.driver);
          const dv = getActiveVehicle(dp);
          if (dv) {
            const add = Math.min(0.2, dv.escapeBonus * 0.55);
            bonusChance += add;
            bonusNotes.push('🚗 Tài xế mang **' + dv.name + '** (`+' + Math.round(add * 100) + '%`)');
          }
        }
        for (const { uid, prof } of teamProfiles) {
          const gg = getGta(prof);
          if ((gg.items.lockpick || 0) > 0) {
            gg.items.lockpick -= 1;
            bonusChance += 0.1;
            bonusNotes.push('🔓 <@' + uid + '> dùng **Bộ Bẻ Khóa** (`+10%`)');
            break;
          } else if ((gg.items.mask || 0) > 0) {
            gg.items.mask -= 1;
            bonusChance += 0.06;
            bonusNotes.push('🎭 <@' + uid + '> dùng **Mặt Nạ** (`+6%`)');
            break;
          }
        }

        const finalChance = Math.min(0.86, tier.baseWin + bonusChance);
        const success = Math.random() < finalChance;

        for (const { prof } of teamProfiles) {
          prof.cash -= tier.entryCost;
        }

        if (success) {
          const totalLoot = randInt(tier.minLoot, tier.maxLoot);
          const share = Math.floor(totalLoot / teamProfiles.length);
          for (const { uid, prof } of teamProfiles) {
            prof.cash += share;
            prof.totalWon = (prof.totalWon || 0) + (share - tier.entryCost);
            store.postBalanceLog(
              interaction.client,
              guild,
              { id: uid, username: prof.name || 'Thành viên' },
              share - tier.entryCost,
              0,
              '🏦 Phi vụ ' + tier.label + ' thành công!',
              prof
            );
          }
          store.markDirty();
          maybeVoiceAnnounce(
            guild,
            'Báo động đỏ! Băng đảng Hooti vừa cướp trót lọt ' + tier.label.replace(/^[^\s]+\s/, '') + ' hốt trọn ' + totalLoot + ' Hooti Xu!',
            ctx
          );

          return interaction.update({
            embeds: [
              new EmbedBuilder()
                .setColor(0x57f287)
                .setTitle('💰 PHI VỤ THÀNH CÔNG RỰC RỠ — ' + tier.label)
                .setDescription(
                  '🔥 Cả băng phá két thần tốc và tẩu thoát êm ru!\n' +
                    (bonusNotes.length ? bonusNotes.join('\n') + '\n\n' : '\n') +
                    '💎 **Tổng chiến lợi phẩm:** **`' +
                    store.formatMoney(totalLoot) +
                    '`**\n' +
                    '💵 **Mỗi thành viên nhận:** **`+' +
                    store.formatMoney(share) +
                    '`**\n' +
                    '👥 **Băng đảng:** ' +
                    teamIds.map((id) => '<@' + id + '>').join(', ')
                )
            ],
            components: []
          });
        } else {
          const releaseAt = Date.now() + tier.jailMins * 60 * 1000;
          for (const { uid, prof } of teamProfiles) {
            const gg = getGta(prof);
            gg.jailUntil = releaseAt;
            gg.wantedStars = tier.key === 'central' ? 5 : tier.key === 'branch' ? 4 : 3;
            store.postBalanceLog(
              interaction.client,
              guild,
              { id: uid, username: prof.name || 'Thành viên' },
              -tier.entryCost,
              0,
              '🚔 Phi vụ ' + tier.label + ' thất bại (Đi tù ' + tier.jailMins + ' phút)',
              prof
            );
          }
          store.markDirty();

          return interaction.update({
            embeds: [
              new EmbedBuilder()
                .setColor(0xed4245)
                .setTitle('🚔 PHI VỤ THẤT BẠI — CẢ BĂNG LÊN XE BÍT BÙNG!')
                .setDescription(
                  '🚨 Chuông báo động hú ầm ĩ, cảnh sát Vice City bao vây tứ phía!\n' +
                    (bonusNotes.length ? bonusNotes.join('\n') + '\n\n' : '\n') +
                    '⛓️ **Cả đội bị bắt giam:** ' +
                    teamIds.map((id) => '<@' + id + '>').join(', ') +
                    '\n⏳ **Ra tù:** <t:' +
                    Math.floor(releaseAt / 1000) +
                    ':R> *(dùng `/gta vuotnguc` để tự bảo lãnh 5k hoặc nhờ bạn cứu!)*'
                )
            ],
            components: []
          });
        }
      }
    }
  } catch (err) {
    console.error('[gta] Loi xu ly tuong tac:', err && err.message ? err.message : err);
    try {
      const msg = '⚠️ Có lỗi nhỏ tại Hooti City, thử bấm lại nhé!';
      if (interaction.replied || interaction.deferred) await interaction.followUp({ content: msg, flags: EPHEMERAL_FLAG });
      else await interaction.reply({ content: msg, flags: EPHEMERAL_FLAG });
    } catch (_) {}
  }
}

module.exports = {
  GTA_CHANNEL_ID,
  VEHICLES,
  PROPERTIES,
  BLACK_MARKET,
  FLEX_ITEMS,
  getGta,
  getActiveVehicle,
  getKaraokeSummaryLine: gtaKaraoke.getKaraokeSummaryLine,
  isJailed,
  buildGtaCommands,
  buildGtaLobbyPayload,
  ensureGtaLobby,
  isGtaInteraction,
  handleGtaSlash,
  handleInteraction
};
