'use strict';

/**
 * KARAOKE TAY VIN — VICE CITY EDITION (Module cua /gta karaoke)
 *  - Mo hinh kinh doanh tai san theo phong cach GTA Vice City (Malibu Club / Pole Position):
 *      + 5 cap mat bang (tu Quan Hem Nho -> De Che Karaoke Ocean View)
 *      + 4 hang nhan su (Dao Hoc Viec, Tiep Vien PR Xin, Hotgirl Top Bang, Quan Ly / Ma Mi)
 *      + 3 nhanh nang cap CSVC (Dan Loa & Neon, Quay Ruou Ngoai, Bao Ke & Bao Dong)
 *      + Ket tien tu dong tich luy doanh thu thu dong + Do Nong (Heat 0-100%)
 *      + Chay ca Mo Tiec Dem (8 su kien ngau nhien: Dai Gia No Bill, Gio Vang x1.5, Doan Kiem Tra Lien Nganh...)
 *      + Ghe Quan Ban Be (Dat phong hat & Bo dao) + Bang Xep Hang Ong Trum Karaoke
 */

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags
} = require('discord.js');
const store = require('./casinoStore');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;
const KARAOKE_BANNER_URL = 'https://raw.githubusercontent.com/ViperLe/NotiPeople/main/src/banner-karaoke.jpg';

const PARTY_COOLDOWN_MS = 20 * 60 * 1000; // 20 phut moi ca Mo Tiec Dem
const VISIT_COOLDOWN_MS = 15 * 60 * 1000; // 15 phut moi luot Ghe Quan ban be
const RUSH_DURATION_MS = 60 * 60 * 1000; // Buff Gio Vang x1.5 keo dai 60 phut

// ============================================================================
// CAU HINH 5 CAP MAT BANG KARAOKE VICE CITY
// ============================================================================

const VENUES = [
  {
    level: 1,
    name: '🎤 Karaoke Hẻm Nhỏ',
    cost: 120_000,
    rooms: 3,
    maxStaff: 4,
    maxManagers: 1,
    basePerHour: 650,
    vaultCap: 25_000,
    vibe: '3 phòng thường • Biển đèn nhấp nháy đầu ngõ, khởi nghiệp từ hai bàn tay trắng'
  },
  {
    level: 2,
    name: '🪩 Karaoke Neon Phố Đêm',
    cost: 280_000,
    rooms: 6,
    maxStaff: 8,
    maxManagers: 1,
    basePerHour: 1_550,
    vaultCap: 65_000,
    vibe: '6 phòng (2 VIP) • Đèn hồng tím rực góc phố, dân chơi Hooti bắt đầu kéo tới'
  },
  {
    level: 3,
    name: '🌴 Vice Beach Karaoke Lounge',
    cost: 650_000,
    rooms: 10,
    maxStaff: 14,
    maxManagers: 2,
    basePerHour: 3_400,
    vaultCap: 160_000,
    vibe: '10 phòng VIP • View biển Vice City, dàn xe sang xếp hàng dài trước sảnh'
  },
  {
    level: 4,
    name: '🥂 Malibu Karaoke Club',
    cost: 1_450_000,
    rooms: 16,
    maxStaff: 22,
    maxManagers: 2,
    basePerHour: 6_800,
    vaultCap: 360_000,
    vibe: '16 phòng Super VIP • Thánh địa ăn chơi khét tiếng nhất thành phố đêm'
  },
  {
    level: 5,
    name: '👑 Đế Chế Karaoke Ocean View',
    cost: 3_000_000,
    rooms: 25,
    maxStaff: 32,
    maxManagers: 3,
    basePerHour: 13_500,
    vaultCap: 800_000,
    vibe: '25 phòng Tổng Thống • Biểu tượng quyền lực giới giải trí đêm Vice City!'
  }
];

// ============================================================================
// DOI NGU NHAN SU ("TAY VIN" & QUAN LY)
// ============================================================================

const STAFF_TYPES = [
  {
    id: 'trainee',
    name: '💃 Đào Học Việc',
    price: 15_000,
    perHour: 110,
    isManager: false,
    desc: 'Nhiệt tình rót bia bấm bài, hát bè hơi lệch tông nhưng khách vẫn vui (+110 💶/h)'
  },
  {
    id: 'pr',
    name: '🌟 Tiếp Viên PR Xịn',
    price: 45_000,
    perHour: 340,
    isManager: false,
    desc: 'Ăn nói có duyên, chiều khách hết nấc, giữ bàn ngồi tới sáng (+340 💶/h)'
  },
  {
    id: 'hotgirl',
    name: '🔥 Hotgirl Top Bảng',
    price: 130_000,
    perHour: 1_020,
    isManager: false,
    desc: 'Gương mặt vàng Vice City — đại gia book lịch trước cả tuần! (+1,020 💶/h)'
  },
  {
    id: 'manager',
    name: '👔 Má Mì / Quản Lý Khét Tiếng',
    price: 180_000,
    perHour: 0,
    isManager: true,
    desc: 'Điều đào siêu mượt: +15% tổng doanh thu/người & -10% rủi ro kiểm tra!'
  }
];

// ============================================================================
// 3 NHANH NANG CAP CO SO VAT CHAT (Lv.0 -> Lv.5)
// ============================================================================

const UPGRADES = {
  soundLv: {
    key: 'soundLv',
    name: '🔊 Dàn Loa & Đèn Neon',
    maxLv: 5,
    costs: [35_000, 75_000, 150_000, 300_000, 600_000],
    desc: 'Mỗi cấp +12% doanh thu/giờ & tăng tiền bo khi Mở Tiệc Đêm'
  },
  barLv: {
    key: 'barLv',
    name: '🍾 Quầy Rượu Ngoại & Trái Cây',
    maxLv: 5,
    costs: [40_000, 85_000, 170_000, 340_000, 680_000],
    desc: 'Mỗi cấp +14% doanh thu/giờ & +15% sức chứa Két Quán'
  },
  securityLv: {
    key: 'securityLv',
    name: '🛡️ Bảo Kê & Hệ Thống Báo Động',
    maxLv: 5,
    costs: [45_000, 95_000, 190_000, 380_000, 750_000],
    desc: 'Giảm tốc độ tăng Độ Nóng (Heat) & đỡ phạt nặng khi Đoàn Kiểm Tra ghé'
  }
};

// ============================================================================
// CAC GOI DAT PHONG KHI GHE QUAN BAN BE (NET SINK CHONG FARM TIEN AO)
// ============================================================================

const VISIT_PACKAGES = [
  {
    id: 'std',
    label: 'Phòng Thường (3k)',
    emoji: '🍺',
    cost: 3_000,
    ownerCut: 2_400,
    rushBonusMs: 0,
    stories: [
      'làm 2 két bia mát lạnh, cầm mic gào *"Cắt Đôi Nỗi Sầu"* vang cả dãy hành lang!',
      'ngồi gọt đĩa trái cây cùng mấy em PR, hát song ca Bolero cực mùi mẫn!',
      'mở bài remix 80s Vice City quẩy tới nóc, không khí phòng nóng hừng hực!'
    ]
  },
  {
    id: 'vip',
    label: 'Phòng VIP (12k)',
    emoji: '🍾',
    cost: 12_000,
    ownerCut: 9_600,
    rushBonusMs: 15 * 60 * 1000,
    stories: [
      'khui liền 2 chai Chivas 18, dàn đào VIP vây quanh rót rượu vỗ tay rần rần!',
      'bao trọn phòng VIP đèn neon hồng, hát tới khàn giọng vẫn chưa muốn về!',
      'làm màn trình diễn DJ + karaoke cực cháy khiến khách phòng bên sang xin chụp ảnh!'
    ]
  },
  {
    id: 'king',
    label: 'Phòng Tổng Thống (35k)',
    emoji: '👑',
    cost: 35_000,
    ownerCut: 28_000,
    rushBonusMs: 35 * 60 * 1000,
    stories: [
      'bao trọn tầng Tổng Thống, nổ sâm panh tháp 5 tầng khiến cả phố Vice City ngoái nhìn!',
      'bật chế độ Đại Gia Hooti: bo thẳng tay dàn Hotgirl Top Bảng, kích hoạt Giờ Vàng cho quán!'
    ]
  }
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeBar(current, max, len = 10) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, current / max)) : 0;
  const filled = Math.round(ratio * len);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, len - filled)) + ' ' + Math.round(ratio * 100) + '%';
}

// ============================================================================
// TRANG THAI & TINH TOAN KINH DOANH
// ============================================================================

function getKaraoke(profile) {
  if (!profile.gta || typeof profile.gta !== 'object') profile.gta = {};
  if (!profile.gta.karaoke || typeof profile.gta.karaoke !== 'object') {
    profile.gta.karaoke = {
      owned: false,
      name: '',
      level: 0,
      staff: { trainee: 0, pr: 0, hotgirl: 0, manager: 0 },
      soundLv: 0,
      barLv: 0,
      securityLv: 0,
      vault: 0,
      heat: 0,
      lastAccrueAt: Date.now(),
      lastPartyAt: 0,
      rushUntil: 0,
      totalEarned: 0,
      totalParties: 0,
      totalVisits: 0
    };
  }
  const k = profile.gta.karaoke;
  if (typeof k.owned !== 'boolean') k.owned = false;
  if (typeof k.name !== 'string') k.name = '';
  if (typeof k.level !== 'number' || !Number.isFinite(k.level)) k.level = k.owned ? 1 : 0;
  if (!k.staff || typeof k.staff !== 'object') k.staff = {};
  for (const st of STAFF_TYPES) {
    if (typeof k.staff[st.id] !== 'number' || !Number.isFinite(k.staff[st.id]) || k.staff[st.id] < 0) {
      k.staff[st.id] = 0;
    }
  }
  if (typeof k.soundLv !== 'number' || !Number.isFinite(k.soundLv)) k.soundLv = 0;
  if (typeof k.barLv !== 'number' || !Number.isFinite(k.barLv)) k.barLv = 0;
  if (typeof k.securityLv !== 'number' || !Number.isFinite(k.securityLv)) k.securityLv = 0;
  if (typeof k.vault !== 'number' || !Number.isFinite(k.vault) || k.vault < 0) k.vault = 0;
  if (typeof k.heat !== 'number' || !Number.isFinite(k.heat)) k.heat = 0;
  k.heat = Math.max(0, Math.min(100, k.heat));
  if (typeof k.lastAccrueAt !== 'number' || !Number.isFinite(k.lastAccrueAt)) k.lastAccrueAt = Date.now();
  if (typeof k.lastPartyAt !== 'number' || !Number.isFinite(k.lastPartyAt)) k.lastPartyAt = 0;
  if (typeof k.rushUntil !== 'number' || !Number.isFinite(k.rushUntil)) k.rushUntil = 0;
  if (typeof k.totalEarned !== 'number' || !Number.isFinite(k.totalEarned)) k.totalEarned = 0;
  if (typeof k.totalParties !== 'number' || !Number.isFinite(k.totalParties)) k.totalParties = 0;
  if (typeof k.totalVisits !== 'number' || !Number.isFinite(k.totalVisits)) k.totalVisits = 0;
  return k;
}

function getVenue(level) {
  return VENUES.find((v) => v.level === level) || VENUES[0];
}

function getStaffCounts(k) {
  const hostesses = (k.staff.trainee || 0) + (k.staff.pr || 0) + (k.staff.hotgirl || 0);
  const managers = k.staff.manager || 0;
  return { hostesses, managers, total: hostesses + managers };
}

function getVaultCap(k) {
  if (!k.owned) return 0;
  const venue = getVenue(k.level);
  return Math.floor(venue.vaultCap * (1 + k.barLv * 0.15));
}

function calcHourlyRate(k, now = Date.now()) {
  if (!k.owned) {
    return { perHour: 0, base: 0, staffBase: 0, mult: 1, rushActive: false, heatPenalty: false };
  }
  const venue = getVenue(k.level);
  const staffBase =
    (k.staff.trainee || 0) * 110 +
    (k.staff.pr || 0) * 340 +
    (k.staff.hotgirl || 0) * 1_020;

  const mult =
    1 +
    (k.staff.manager || 0) * 0.15 +
    k.soundLv * 0.12 +
    k.barLv * 0.14;

  const rushActive = k.rushUntil > now;
  const rushMult = rushActive ? 1.5 : 1;
  const heatPenalty = k.heat >= 85;
  const heatMult = heatPenalty ? 0.75 : 1;

  const perHour = Math.floor((venue.basePerHour + staffBase) * mult * rushMult * heatMult);
  return { perHour, base: venue.basePerHour, staffBase, mult, rushActive, heatPenalty };
}

/**
 * Cap nhat doanh thu thu dong vao Ket Quan va Do Nong (Heat) theo thoi gian troi qua.
 */
function accrueKaraokeVault(profile, now = Date.now()) {
  const k = getKaraoke(profile);
  if (!k.owned) return { added: 0, vault: 0, cap: 0, perHour: 0 };

  const elapsedMs = Math.max(0, now - (k.lastAccrueAt || now));
  const cap = getVaultCap(k);
  const rate = calcHourlyRate(k, now);

  if (elapsedMs < 15_000) {
    return { added: 0, vault: Math.floor(k.vault), cap, perHour: rate.perHour };
  }

  const hours = Math.min(elapsedMs / 3_600_000, 24);
  const rawEarn = rate.perHour * hours;
  const before = k.vault;
  k.vault = Math.min(cap, before + rawEarn);
  const added = Math.max(0, k.vault - before);

  // Heat tang nhe theo gio van hanh, giam nho Bao Ke & Ma Mi
  const heatFactor = Math.max(0.25, 1 - k.securityLv * 0.12 - (k.staff.manager || 0) * 0.08);
  k.heat = Math.min(100, k.heat + hours * 1.4 * heatFactor);
  k.lastAccrueAt = now;
  if (added >= 1) store.markDirty();

  return { added: Math.floor(added), vault: Math.floor(k.vault), cap, perHour: rate.perHour };
}

function calcCoolDownCost(k) {
  if (!k.owned || k.heat <= 0) return 0;
  const rate = calcHourlyRate(k);
  const base = Math.floor(rate.perHour * 0.06 * (k.heat / 10));
  return Math.max(2_500, Math.min(80_000, base));
}

function getHeatBadge(heat) {
  const h = Math.round(heat);
  if (h >= 75) return '🔴 `' + h + '%` *(Báo động Đoàn Kiểm Tra!)*';
  if (h >= 45) return '🟡 `' + h + '%` *(Khu phố bắt đầu để ý)*';
  return '🟢 `' + h + '%` *(Êm ru)*';
}

function getKaraokeSummaryLine(profile) {
  const k = getKaraoke(profile);
  if (!k.owned) return null;
  accrueKaraokeVault(profile);
  const venue = getVenue(k.level);
  const rate = calcHourlyRate(k);
  const title = k.name || venue.name;
  return (
    '🎤 **Quán Karaoke:** **' +
    title +
    '** *(Lv.' +
    k.level +
    '/5 • `+' +
    rate.perHour.toLocaleString('en-US') +
    ' 💶/h` • Két `' +
    store.formatMoney(k.vault) +
    '`)*'
  );
}

// ============================================================================
// UI BUILDERS (ONBOARDING / DASHBOARD / STAFF / UPGRADES / VISIT / TOP)
// ============================================================================

function buildOnboardingPayload(guild, user) {
  const p = store.getProfile(guild.id, user.id, user.username);
  const v1 = VENUES[0];

  const embed = new EmbedBuilder()
    .setColor(0xff3e8a)
    .setTitle('🎤 KARAOKE TAY VỊN — VICE CITY EDITION')
    .setImage(KARAOKE_BANNER_URL)
    .setDescription(
      'Biến **Hooti Xu (`💶`)** thành đế chế giải trí đêm đậm chất **GTA Vice City**!\n\n' +
        '• 🏠 **5 Cấp Mặt Bằng:** Từ *Karaoke Hẻm Nhỏ* lên *Malibu Club* & *Đế Chế Ocean View* (`+13,500 💶/giờ` gốc)\n' +
        '• 💃 **Tuyển Đội Ngũ Tay Vịn & Má Mì:** Đào Học Việc, PR Xịn, Hotgirl Top Bảng, Quản Lý nhân `%` doanh thu\n' +
        '• 🛠️ **Nâng Cấp Cơ Sở:** Dàn Loa & Đèn Neon, Quầy Rượu Ngoại, Bảo Kê chống Đoàn Kiểm Tra\n' +
        '• 🎉 **Mở Tiệc Đêm & Sự Kiện GTA:** Đại gia nổ bill, Giờ Vàng `x1.5`, khách quậy, Đoàn Kiểm Tra Liên Ngành\n' +
        '• 🍻 **Ghé Quán Bạn Bè:** Đặt phòng VIP & bo đào qua `/gta karaoke ghe @tên`!\n\n' +
        '━━━━━━━━━━━━━━━━━━\n' +
        '💶 **Ví tiền mặt của bạn:** `' +
        store.formatMoney(p.cash) +
        '`\n' +
        '🏷️ **Vốn mở quán khởi điểm (' +
        v1.name +
        '):** **`' +
        store.formatMoney(v1.cost) +
        '`** *(+' +
        v1.basePerHour.toLocaleString('en-US') +
        ' 💶/giờ • Két ' +
        store.formatMoney(v1.vaultCap) +
        ')*'
    )
    .setFooter({ text: 'Hooti City Vice Edition • Bấm nút bên dưới để khai trương ngay!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gta:kr:buyclub:' + user.id)
      .setLabel('Khai Trương Quán (' + v1.cost.toLocaleString('en-US') + ')')
      .setEmoji('🎤')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('gta:kr:top').setLabel('Top Trùm Karaoke').setEmoji('🏆').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

function buildDashboardPayload(guild, ownerUser, isSelf) {
  const p = store.getProfile(guild.id, ownerUser.id, ownerUser.username);
  const k = getKaraoke(p);
  if (!k.owned) {
    if (isSelf) return buildOnboardingPayload(guild, ownerUser);
    return {
      embeds: [
        new EmbedBuilder()
          .setColor(0x95a5a6)
          .setTitle('🎤 KARAOKE VICE CITY')
          .setDescription('<@' + ownerUser.id + '> hiện chưa mở quán Karaoke nào tại Hooti City!')
      ],
      components: []
    };
  }

  const now = Date.now();
  accrueKaraokeVault(p, now);
  const venue = getVenue(k.level);
  const cap = getVaultCap(k);
  const rate = calcHourlyRate(k, now);
  const counts = getStaffCounts(k);
  const clubTitle = k.name || venue.name;
  const partyReadyIn = k.lastPartyAt + PARTY_COOLDOWN_MS - now;
  const coolCost = calcCoolDownCost(k);

  const rushLine = rate.rushActive
    ? '\n🔥 **GIỜ VÀNG ĐẮT KHÁCH (`x1.5`):** Còn tới <t:' + Math.floor(k.rushUntil / 1000) + ':R>'
    : '';
  const heatWarn = rate.heatPenalty ? ' *(⚠️ Quá nóng -25% doanh thu!)*' : '';

  const embed = new EmbedBuilder()
    .setColor(k.heat >= 75 ? 0xed4245 : rate.rushActive ? 0xffb800 : 0xff3e8a)
    .setAuthor({
      name: '🎤 ' + clubTitle + ' — Chủ quán: ' + ownerUser.username,
      iconURL: typeof ownerUser.displayAvatarURL === 'function' ? ownerUser.displayAvatarURL({ size: 128 }) : undefined
    })
    .setImage(KARAOKE_BANNER_URL)
    .setDescription(
      '**' +
        venue.name +
        '** `(Lv.' +
        k.level +
        '/5 • ' +
        venue.rooms +
        ' phòng)`\n*' +
        venue.vibe +
        '*\n━━━━━━━━━━━━━━━━━━\n' +
        '💵 **Doanh thu hiện tại:** **`+' +
        rate.perHour.toLocaleString('en-US') +
        ' 💶/giờ`** *(Hệ số `x' +
        rate.mult.toFixed(2) +
        '`)*' +
        heatWarn +
        rushLine +
        '\n💰 **Két tiền quán:** **`' +
        store.formatMoney(k.vault) +
        '`** / `' +
        store.formatMoney(cap) +
        '`\n`[' +
        makeBar(k.vault, cap, 12) +
        ']`\n' +
        '🌡️ **Độ Nóng (Heat):** ' +
        getHeatBadge(k.heat) +
        '\n\n' +
        '**💃 Đội ngũ Tay Vịn (' +
        counts.hostesses +
        '/' +
        venue.maxStaff +
        ') & Quản Lý (' +
        counts.managers +
        '/' +
        venue.maxManagers +
        '):**\n' +
        '• 💃 Học việc: `' +
        k.staff.trainee +
        '` • 🌟 PR Xịn: `' +
        k.staff.pr +
        '` • 🔥 Hotgirl: `' +
        k.staff.hotgirl +
        '` • 👔 Má Mì: `' +
        k.staff.manager +
        '`\n\n' +
        '**🛠️ Cơ Sở Vật Chất:**\n' +
        '• 🔊 Loa & Neon: `Lv.' +
        k.soundLv +
        '/5` • 🍾 Quầy Rượu: `Lv.' +
        k.barLv +
        '/5` • 🛡️ Bảo Kê: `Lv.' +
        k.securityLv +
        '/5`\n\n' +
        '📊 **Thống kê:** Tổng thu `' +
        store.formatMoney(k.totalEarned) +
        '` • `' +
        k.totalParties +
        '` đêm tiệc • `' +
        k.totalVisits +
        '` lượt bạn bè ghé' +
        (isSelf ? '\n💶 **Ví tiền mặt của bạn:** `' + store.formatMoney(p.cash) + '`' : '')
    )
    .setFooter({
      text: isSelf
        ? 'Mẹo: Giữ Heat dưới 70% để tránh Đoàn Kiểm Tra Liên Ngành cắt tiền két!'
        : 'Chọn gói đặt phòng bên dưới để vào quẩy & bo đào ủng hộ quán!'
    });

  if (!isSelf) {
    const visitRow = new ActionRowBuilder().addComponents(
      VISIT_PACKAGES.map((pkg) =>
        new ButtonBuilder()
          .setCustomId('gta:kr:visit:' + ownerUser.id + ':' + pkg.id)
          .setLabel(pkg.label)
          .setEmoji(pkg.emoji)
          .setStyle(pkg.id === 'king' ? ButtonStyle.Danger : pkg.id === 'vip' ? ButtonStyle.Primary : ButtonStyle.Success)
      )
    );
    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('gta:kr:top').setLabel('Top Trùm Karaoke').setEmoji('🏆').setStyle(ButtonStyle.Secondary)
    );
    return { embeds: [embed], components: [visitRow, navRow] };
  }

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gta:kr:collect:' + ownerUser.id)
      .setLabel('Rút Két (' + Math.floor(k.vault).toLocaleString('en-US') + ')')
      .setEmoji('💰')
      .setStyle(ButtonStyle.Success)
      .setDisabled(Math.floor(k.vault) < 50),
    new ButtonBuilder()
      .setCustomId('gta:kr:party:' + ownerUser.id)
      .setLabel(partyReadyIn > 0 ? 'Tiệc (' + Math.ceil(partyReadyIn / 60_000) + 'p)' : 'Mở Tiệc Đêm')
      .setEmoji('🎉')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(partyReadyIn > 0),
    new ButtonBuilder()
      .setCustomId('gta:kr:cool:' + ownerUser.id)
      .setLabel(k.heat >= 5 ? 'Hạ Nhiệt (' + coolCost.toLocaleString('en-US') + ')' : 'Hạ Nhiệt')
      .setEmoji('🧹')
      .setStyle(k.heat >= 60 ? ButtonStyle.Danger : ButtonStyle.Secondary)
      .setDisabled(k.heat < 5),
    new ButtonBuilder().setCustomId('gta:kr:rename:' + ownerUser.id).setLabel('Đổi Tên').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('gta:kr:top').setLabel('Top Quán').setEmoji('🏆').setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gta:kr:tab:staff:' + ownerUser.id).setLabel('Tuyển Tay Vịn').setEmoji('💃').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('gta:kr:tab:upgrade:' + ownerUser.id).setLabel('Nâng Cấp Quán').setEmoji('🛠️').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('gta:kr:refresh:' + ownerUser.id).setLabel('Làm Mới').setEmoji('🔄').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row1, row2] };
}

function buildStaffPayload(guild, user) {
  const p = store.getProfile(guild.id, user.id, user.username);
  const k = getKaraoke(p);
  if (!k.owned) return buildOnboardingPayload(guild, user);

  accrueKaraokeVault(p);
  const venue = getVenue(k.level);
  const counts = getStaffCounts(k);

  const lines = STAFF_TYPES.map((st) => {
    const owned = k.staff[st.id] || 0;
    const capText = st.isManager
      ? '(`' + counts.managers + '/' + venue.maxManagers + '` slot Quản Lý)'
      : '(Đang có: `' + owned + '` • Tổng đào `' + counts.hostesses + '/' + venue.maxStaff + '`)';
    return '**' + st.name + '** — `' + store.formatMoney(st.price) + '` ' + capText + '\n↳ *' + st.desc + '*';
  });

  const embed = new EmbedBuilder()
    .setColor(0xff3e8a)
    .setTitle('💃 TUYỂN ĐỘI NGŨ TAY VỊN & MÁ MÌ — ' + (k.name || venue.name))
    .setDescription(
      '💶 **Ví tiền mặt:** `' +
        store.formatMoney(p.cash) +
        '` • 🏠 **Sức chứa:** `' +
        counts.hostesses +
        '/' +
        venue.maxStaff +
        '` Đào PR • `' +
        counts.managers +
        '/' +
        venue.maxManagers +
        '` Má Mì\n\n' +
        lines.join('\n\n')
    )
    .setFooter({ text: 'Nâng cấp mặt bằng quán để mở thêm nhiều phòng & slot tuyển nhân sự!' });

  const select = new StringSelectMenuBuilder()
    .setCustomId('gta:kr:hire:' + user.id)
    .setPlaceholder('💃 Chọn nhân sự muốn tuyển ngay...')
    .addOptions(
      STAFF_TYPES.map((st) => ({
        label: st.name.slice(0, 95),
        description: (store.formatMoney(st.price) + ' — ' + st.desc).slice(0, 98),
        value: st.id
      }))
    );

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('gta:kr:refresh:' + user.id).setLabel('Về Quán').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('gta:kr:tab:upgrade:' + user.id).setLabel('Nâng Cấp Quán').setEmoji('🛠️').setStyle(ButtonStyle.Primary)
  );

  return { embeds: [embed], components: [new ActionRowBuilder().addComponents(select), navRow] };
}

function buildUpgradePayload(guild, user) {
  const p = store.getProfile(guild.id, user.id, user.username);
  const k = getKaraoke(p);
  if (!k.owned) return buildOnboardingPayload(guild, user);

  accrueKaraokeVault(p);
  const venue = getVenue(k.level);
  const nextVenue = VENUES.find((v) => v.level === k.level + 1) || null;
  const options = [];
  const lines = [];

  if (nextVenue) {
    lines.push(
      '🏢 **Nâng Cấp Mặt Bằng → ' +
        nextVenue.name +
        ' (Lv.' +
        nextVenue.level +
        ')** — `' +
        store.formatMoney(nextVenue.cost) +
        '`\n↳ *' +
        nextVenue.rooms +
        ' phòng • Tối đa ' +
        nextVenue.maxStaff +
        ' đào PR & ' +
        nextVenue.maxManagers +
        ' Má Mì • Gốc `+' +
        nextVenue.basePerHour.toLocaleString('en-US') +
        ' 💶/h` • Két `' +
        store.formatMoney(nextVenue.vaultCap) +
        '`*'
    );
    options.push({
      label: ('🏢 Lên ' + nextVenue.name.replace(/^[^\s]+\s/, '') + ' (Lv.' + nextVenue.level + ')').slice(0, 95),
      description: (store.formatMoney(nextVenue.cost) + ' — +' + nextVenue.basePerHour.toLocaleString('en-US') + ' xu/h, ' + nextVenue.rooms + ' phòng').slice(0, 98),
      value: 'venue'
    });
  } else {
    lines.push('👑 **Mặt Bằng:** Đã đạt cấp tối đa (**' + venue.name + ' Lv.5/5**)!');
  }

  for (const upg of Object.values(UPGRADES)) {
    const lv = k[upg.key] || 0;
    if (lv >= upg.maxLv) {
      lines.push('**' + upg.name + '** — ✅ **ĐÃ MAX (`Lv.5/5`)**\n↳ *' + upg.desc + '*');
    } else {
      const nextCost = upg.costs[lv];
      lines.push(
        '**' +
          upg.name +
          '** (`Lv.' +
          lv +
          ' → Lv.' +
          (lv + 1) +
          '`) — `' +
          store.formatMoney(nextCost) +
          '`\n↳ *' +
          upg.desc +
          '*'
      );
      options.push({
        label: (upg.name + ' (Lên Lv.' + (lv + 1) + ')').slice(0, 95),
        description: (store.formatMoney(nextCost) + ' — ' + upg.desc).slice(0, 98),
        value: upg.key
      });
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0x00f5d4)
    .setTitle('🛠️ NÂNG CẤP QUÁN & CƠ SỞ VẬT CHẤT — ' + (k.name || venue.name))
    .setDescription(
      '💶 **Ví tiền mặt:** `' + store.formatMoney(p.cash) + '`\n\n' + lines.join('\n\n')
    )
    .setFooter({ text: 'Đầu tư dàn loa & quầy rượu để nhân mạnh tổng doanh thu của toàn bộ nhân sự!' });

  const components = [];
  if (options.length > 0) {
    components.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('gta:kr:upgrade:' + user.id)
          .setPlaceholder('🛠️ Chọn hạng mục muốn nâng cấp...')
          .addOptions(options)
      )
    );
  }
  components.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('gta:kr:refresh:' + user.id).setLabel('Về Quán').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('gta:kr:tab:staff:' + user.id).setLabel('Tuyển Tay Vịn').setEmoji('💃').setStyle(ButtonStyle.Primary)
    )
  );

  return { embeds: [embed], components };
}

function buildTopClubsPayload(guild) {
  const { all } = store.getLeaderboard(guild.id, 999);
  const now = Date.now();
  const clubs = [];

  for (const u of all) {
    if (!u || !u.gta || !u.gta.karaoke || !u.gta.karaoke.owned) continue;
    const k = u.gta.karaoke;
    const venue = getVenue(k.level || 1);
    const rate = calcHourlyRate(k, now);
    const counts = getStaffCounts(k);
    clubs.push({
      userId: u.userId,
      ownerName: u.name || 'Chủ quán',
      clubName: k.name || venue.name,
      level: k.level || 1,
      perHour: rate.perHour,
      totalEarned: Math.floor(k.totalEarned || 0),
      staffTotal: counts.total,
      visits: k.totalVisits || 0
    });
  }

  clubs.sort((a, b) => b.perHour - a.perHour || b.totalEarned - a.totalEarned);
  const medals = ['🥇', '🥈', '🥉'];

  const desc =
    clubs.length > 0
      ? clubs
          .slice(0, 10)
          .map(
            (c, i) =>
              (medals[i] || '`' + (i + 1) + '.`') +
              ' **' +
              c.clubName +
              '** *(Lv.' +
              c.level +
              ')* — <@' +
              c.userId +
              '>\n' +
              '   ↳ 💵 `+' +
              c.perHour.toLocaleString('en-US') +
              ' 💶/h` • 💃 `' +
              c.staffTotal +
              ' nhân sự` • 🍻 `' +
              c.visits +
              ' lượt khách` • 💎 Tổng thu `' +
              store.formatMoney(c.totalEarned) +
              '`'
          )
          .join('\n\n')
      : '*(Chưa có ai mở quán Karaoke tại Hooti City — hãy là Ông Trùm đầu tiên bằng `/gta karaoke`!)*';

  const embed = new EmbedBuilder()
    .setColor(0xffb800)
    .setTitle('🏆 BẢNG XẾP HẠNG ÔNG TRÙM KARAOKE — VICE CITY')
    .setDescription(desc)
    .setFooter({ text: 'Dùng /gta karaoke ghe @chủ_quán để tới đặt phòng VIP ủng hộ anh em!' });

  return { embeds: [embed], components: [] };
}

// ============================================================================
// SU KIEN "MO TIEC DEM" (CHAY CA TIEP KHACH — 8 KICH BAN GTA VICE CITY)
// ============================================================================

async function runNightParty(interaction, ctx, helpers) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);

  if (helpers && helpers.isJailed) {
    const jail = helpers.isJailed(p);
    if (jail.jailed) {
      return interaction.reply({
        content: '🚨 Bạn đang ngồi tù tới <t:' + jail.releaseAtSec + ':R> nên chưa về quán điều đào được! Dùng `/gta vuotnguc` trước nhé.',
        flags: EPHEMERAL_FLAG
      });
    }
  }

  const k = getKaraoke(p);
  if (!k.owned) return interaction.reply({ ...buildOnboardingPayload(guild, user), flags: EPHEMERAL_FLAG });

  const now = Date.now();
  const waitMs = k.lastPartyAt + PARTY_COOLDOWN_MS - now;
  if (waitMs > 0) {
    return interaction.reply({
      content: '⏳ Dàn nhân viên đang nghỉ lấy hơi sau ca vừa rồi — quay lại Mở Tiệc Đêm <t:' + Math.floor((k.lastPartyAt + PARTY_COOLDOWN_MS) / 1000) + ':R> nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  accrueKaraokeVault(p, now);
  const venue = getVenue(k.level);
  const rate = calcHourlyRate(k, now);
  const cap = getVaultCap(k);
  const clubTitle = k.name || venue.name;

  k.lastPartyAt = now;
  k.totalParties += 1;

  // Tinh xac suat Doan Kiem Tra Lien Nganh dua tren Do Nong (Heat), Bao Ke & Ma Mi
  const inspectionProtection = k.securityLv * 0.04 + (k.staff.manager || 0) * 0.06;
  const raidChance = k.heat >= 55 ? Math.max(0.08, Math.min(0.45, (k.heat - 35) / 150 - inspectionProtection)) : 0.03;

  const roll = Math.random();
  let title = '';
  let story = '';
  let color = 0x57f287;
  let cashDelta = 0;
  let vaultDelta = 0;
  let heatDelta = randInt(7, 13);
  const baseUnit = Math.max(2_000, rate.perHour);
  const soundBonus = 1 + k.soundLv * 0.1;

  if (roll < raidChance) {
    // 1. DOAN KIEM TRA LIEN NGANH DOT KICH!
    const defended = k.securityLv >= 3 || (k.staff.manager || 0) >= 2;
    if (defended && Math.random() < 0.6) {
      const coffeeFee = Math.min(p.cash, Math.max(1_500, Math.floor(baseUnit * 0.25)));
      cashDelta = -coffeeFee;
      heatDelta = -Math.min(k.heat, 35);
      color = 0xffb800;
      title = '🚔 ĐOÀN KIỂM TRA GHÉ THĂM — BẢO KÊ XỬ LÝ GỌN!';
      story =
        'Đèn báo động nháy sớm 3 phút! **Má Mì & Bảo Kê** lập tức tắt nhạc sàn, chuyển hết sang hát nhạc cách mạng và rót nước lọc mời đoàn.\n' +
        '☕ Chi phí "bồi dưỡng khu phố": **`-' +
        store.formatMoney(coffeeFee) +
        '`** • Độ Nóng giảm mạnh!';
    } else {
      const fineVault = Math.floor(k.vault * (0.14 - Math.min(0.06, k.securityLv * 0.012)));
      const fineCash = fineVault < 1_500 ? Math.min(p.cash, Math.max(1_500, Math.floor(baseUnit * 0.45))) : 0;
      vaultDelta = -fineVault;
      cashDelta = -fineCash;
      heatDelta = -Math.max(20, Math.floor(k.heat * 0.6));
      color = 0xed4245;
      title = '🚨 ĐOÀN KIỂM TRA LIÊN NGANH LẬP BIÊN BẢN!';
      story =
        'Quán mở nhạc quá cháy làm hàng xóm bấm 113! Đoàn liên ngành ập vào kiểm tra giấy phép âm thanh & phòng cháy.\n' +
        (fineVault > 0 ? '💸 Bị phạt trích két: **`-' + store.formatMoney(fineVault) + '`**\n' : '') +
        (fineCash > 0 ? '💸 Bị phạt tiền mặt: **`-' + store.formatMoney(fineCash) + '`**\n' : '') +
        '❄️ Sau biên bản, Độ Nóng quán hạ sâu *(nâng cấp 🛡️ Bảo Kê hoặc bấm 🧹 Hạ Nhiệt sớm để né nhé!)*';

      if (helpers && helpers.maybeVoiceAnnounce) {
        helpers.maybeVoiceAnnounce(
          guild,
          'Thông báo nóng! Quán karaoke ' + clubTitle + ' vừa bị đoàn kiểm tra liên ngành ghé thăm uống trà!',
          ctx
        );
      }
    }
  } else if (roll < raidChance + 0.16) {
    // 2. DAI GIA VICE CITY NO BILL!
    const win = Math.floor(baseUnit * (1.8 + Math.random() * 1.4) * soundBonus);
    cashDelta = win;
    heatDelta = randInt(10, 16);
    color = 0xffb800;
    title = '🍾 ĐẠI GIA VICE CITY NỔ BILL KHỦNG!';
    story =
      'Một vị khách đi **Porsche 911 Neon** bước vào bao trọn phòng VIP, mở liền 3 chai rượu ngoại và bo đậm tay cho dàn đào!\n' +
      '💵 **Lợi nhuận bỏ túi ngay:** **`+' +
      store.formatMoney(win) +
      '`**';
  } else if (roll < raidChance + 0.31) {
    // 3. GIO VANG DAT KHACH (BUFF x1.5 TRONG 60 PHUT!)
    const win = Math.floor(baseUnit * (0.9 + Math.random() * 0.5) * soundBonus);
    cashDelta = win;
    k.rushUntil = Math.max(now, k.rushUntil) + RUSH_DURATION_MS;
    color = 0xff3e8a;
    title = '⚡ KÍCH HOẠT GIỜ VÀNG VICE CITY (`x1.5` DOANH THU)!';
    story =
      'Hội anh em Hooti kéo nhau đi tăng 2 kín sạch **' +
      venue.rooms +
      ' phòng**, đèn neon rực sáng cả con phố!\n' +
      '💵 **Thu ngay:** **`+' +
      store.formatMoney(win) +
      '`**\n🔥 **Buff Doanh Thu `x1.5`:** Kéo dài tới <t:' +
      Math.floor(k.rushUntil / 1000) +
      ':R>!';
  } else if (roll < raidChance + 0.48) {
    // 4. DEM NHAC SONG BUNG NO
    const win = Math.floor(baseUnit * (1.1 + Math.random() * 0.7) * soundBonus);
    cashDelta = win;
    color = 0x57f287;
    title = '🎤 ĐÊM NHẠC SỐNG CHÁY HẾT NẤC!';
    story =
      'Dàn đào PR khuấy động cực khéo, khách gọi thêm 6 tháp bia lạnh & hát xuyên đêm không nghỉ.\n' +
      '💵 **Thu về:** **`+' +
      store.formatMoney(win) +
      '`**';
  } else if (roll < raidChance + 0.64) {
    // 5. KHACH QUEN BO THANG VAO KET
    const tip = Math.floor(baseUnit * (1.0 + Math.random() * 0.8));
    vaultDelta = tip;
    color = 0x00f5d4;
    title = '🌟 KHÁCH VIP BOOK PHÒNG CẢ TUẦN!';
    story =
      'Nhóm đại gia cực ưng phong cách phục vụ ở **' +
      clubTitle +
      '**, cọc trước tiền phòng VIP bỏ thẳng vào két quán!\n' +
      '💰 **Cộng vào Két Quán:** **`+' +
      store.formatMoney(tip) +
      '`**';
  } else if (roll < raidChance + 0.78) {
    // 6. KHACH SAY QUAY PHA -> TEST BAO KE
    if (k.securityLv >= 2) {
      const comp = Math.floor(baseUnit * 0.75);
      cashDelta = comp;
      heatDelta = 4;
      color = 0x57f287;
      title = '🛡️ KHÁCH SAY QUẬY — BẢO KÊ DỌN ĐẸP & THU ĐỀN BÙ!';
      story =
        'Có thanh niên uống lố đòi đập micro, nhưng đội **Bảo Kê Lv.' +
        k.securityLv +
        '** ra nói chuyện phải trái nhẹ nhàng — khách ngoan ngoãn đền tiền rồi về!\n' +
        '💵 **Tiền đền bù:** **`+' +
        store.formatMoney(comp) +
        '`**';
    } else {
      const repair = Math.min(p.cash, Math.max(1_000, Math.floor(baseUnit * 0.3)));
      cashDelta = -repair;
      heatDelta = 12;
      color = 0xe67e22;
      title = '🥊 KHÁCH SAY LÀM VỠ BÀN KÍNH!';
      story =
        'Phòng số 2 có ông khách nhảy lên bàn hát làm nứt mặt kính mà quán chưa đủ Bảo Kê ngăn kịp.\n' +
        '🔧 **Chi phí thay bàn:** **`-' +
        store.formatMoney(repair) +
        '`** *(Nâng 🛡️ Bảo Kê lên Lv.2+ sẽ tự thu tiền đền bù!)*';
    }
  } else if (roll < raidChance + 0.90) {
    // 7. GIONG CA THAM HOA BOLERO
    const win = Math.floor(baseUnit * 0.65);
    cashDelta = win;
    heatDelta = 5;
    color = 0x3498db;
    title = '🎶 GIỌNG CA THẢM HỌA THỬ THÁCH MÀNG NHĨ!';
    story =
      'Có ông khách hát *"Duyên Phận"* lệch 4 tông khiến loa ré nhẹ, dàn đào cố nhịn cười vỗ tay nhiệt tình tới hết giờ.\n' +
      '💵 **Vẫn thu trọn tiền giờ:** **`+' +
      store.formatMoney(win) +
      '`**';
  } else {
    // 8. TUYEN DUOC DAO NGOI SAO / KHACH TANG RUOU HIEM
    const bonus = Math.floor(baseUnit * 1.45 * soundBonus);
    cashDelta = bonus;
    heatDelta = -10;
    color = 0x9b59b6;
    title = '💎 ĐÊM TIỆC SANG CHẢNH — UY TÍN TĂNG VỌT!';
    story =
      'Một vị khách bí ẩn cực hài lòng với **' +
      clubTitle +
      '**, tặng lại chai rượu sưu tầm bán đấu giá tại chỗ và khen ngợi quán lên báo Vice City!\n' +
      '💵 **Tiền mặt nhận ngay:** **`+' +
      store.formatMoney(bonus) +
      '`** • ❄️ **Độ Nóng giảm `-10%`**!';
  }

  p.cash = Math.max(0, p.cash + cashDelta);
  k.vault = Math.max(0, Math.min(cap, k.vault + vaultDelta));
  const heatScale = heatDelta > 0 ? Math.max(0.45, 1 - k.securityLv * 0.1) : 1;
  k.heat = Math.max(0, Math.min(100, k.heat + heatDelta * heatScale));
  if (cashDelta > 0) k.totalEarned += cashDelta;
  if (vaultDelta > 0) k.totalEarned += vaultDelta;
  store.markDirty();

  if (cashDelta !== 0) {
    store.postBalanceLog(
      interaction.client,
      guild,
      user,
      cashDelta,
      0,
      '🎤 Mở Tiệc Đêm tại ' + clubTitle + ' — ' + title,
      p
    );
  }

  // Cap nhat lai bang quan ly phia sau va gui thong bao ket qua su kien!
  await interaction.update(buildDashboardPayload(guild, user, true)).catch(() => {});
  return interaction.followUp({
    embeds: [
      new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(
          story +
            '\n\n🌡️ **Độ Nóng hiện tại:** ' +
            getHeatBadge(k.heat) +
            ' • 💶 **Ví tiền mặt:** `' +
            store.formatMoney(p.cash) +
            '`'
        )
    ],
    flags: EPHEMERAL_FLAG
  });
}

// ============================================================================
// RUT KET QUAN & THU HOACH GOP
// ============================================================================

async function runCollectVault(interaction, ctx, helpers, fromUpdate = true) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const k = getKaraoke(p);

  if (!k.owned) {
    return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke nào! Gõ `/gta karaoke` để khai trương nhé.', flags: EPHEMERAL_FLAG });
  }

  accrueKaraokeVault(p);
  const raw = Math.floor(k.vault);
  if (raw < 50) {
    return interaction.reply({
      content: '⏳ Két quán hiện mới có `' + store.formatMoney(raw) + '`, đợi khách hát thêm lát nữa rồi rút nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  const clubTitle = k.name || getVenue(k.level).name;
  let finalAmt = raw;
  let note = '';

  // Neu Heat >= 75%, co 25% bi Kiem Tra Dot Xuat cat 15% tien rut ket
  if (k.heat >= 75 && Math.random() < 0.25) {
    const cut = Math.floor(raw * 0.15);
    finalAmt = raw - cut;
    k.heat = Math.max(25, k.heat - 30);
    note = '\n⚠️ **Quán đang quá nóng (`Heat ≥ 75%`)!** Bị trích phạt nhanh `' + store.formatMoney(cut) + '` *(nhớ bấm 🧹 Hạ Nhiệt trước khi gom két lớn nhé!)*';
  }

  k.vault = 0;
  p.cash += finalAmt;
  k.totalEarned += finalAmt;
  store.markDirty();

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    finalAmt,
    0,
    '🎤 Rút két quán Karaoke "' + clubTitle + '"',
    p
  );

  if (fromUpdate) {
    await interaction.update(buildDashboardPayload(guild, user, true)).catch(() => {});
    return interaction.followUp({
      content:
        '💰 Đã rút sạch két quán **' +
        clubTitle +
        '**: **`+' +
        store.formatMoney(finalAmt) +
        '`**!' +
        note +
        '\n💶 Ví tiền mặt hiện tại: `' +
        store.formatMoney(p.cash) +
        '`',
      flags: EPHEMERAL_FLAG
    });
  }

  return interaction.reply({
    content:
      '💰 <@' +
      user.id +
      '> vừa rút két quán **' +
      clubTitle +
      '**: **`+' +
      store.formatMoney(finalAmt) +
      '`**!' +
      note,
    flags: EPHEMERAL_FLAG
  });
}

// ============================================================================
// SLASH HANDLER (/gta karaoke) & INTERACTION ROUTER (gta:kr:*)
// ============================================================================

async function handleKaraokeSlash(interaction, ctx, helpers) {
  const guild = interaction.guild;
  const user = interaction.user;
  const action = interaction.options.getString('hanh_dong') || 'quanly';
  const targetOwner = interaction.options.getUser('chu_quan');

  if (action === 'top') {
    return interaction.reply(buildTopClubsPayload(guild));
  }

  if (action === 'ghe' || (targetOwner && targetOwner.id !== user.id)) {
    if (!targetOwner || targetOwner.bot) {
      return interaction.reply({
        content: '🍻 Hãy chọn `@chủ_quán` là 1 thành viên trong server để ghé quán Karaoke đặt phòng nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    if (targetOwner.id === user.id) {
      return interaction.reply(buildDashboardPayload(guild, user, true));
    }
    return interaction.reply(buildDashboardPayload(guild, targetOwner, false));
  }

  return interaction.reply(buildDashboardPayload(guild, user, true));
}

async function handleKaraokeInteraction(interaction, ctx, helpers) {
  const cid = interaction.customId;
  const guild = interaction.guild;
  const user = interaction.user;
  const parts = cid.split(':');
  const action = parts[2];

  // Chan nguoi khac bam nut quan ly tren bang cong khai cua chu quan
  const ownerLockedActions = new Set(['buyclub', 'refresh', 'collect', 'party', 'cool', 'rename', 'hire', 'upgrade']);
  if (ownerLockedActions.has(action) && parts[3] && parts[3] !== user.id) {
    return interaction.reply({
      content: '🚫 Đây là bảng quản lý quán của <@' + parts[3] + '> — hãy gõ **`/gta karaoke`** để mở quán của riêng bạn nhé!',
      flags: EPHEMERAL_FLAG
    });
  }
  if (action === 'tab' && parts[4] && parts[4] !== user.id) {
    return interaction.reply({
      content: '🚫 Đây là bảng quản lý quán của <@' + parts[4] + '> — hãy gõ **`/gta karaoke`** để mở quán của riêng bạn nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  // 1. MO MODAL DOI TEN QUAN
  if (interaction.isButton() && action === 'rename') {
    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (!k.owned) return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke!', flags: EPHEMERAL_FLAG });

    const modal = new ModalBuilder().setCustomId('gta:kr:modal:rename').setTitle('✏️ Đổi Tên Quán Karaoke Vice City');
    const input = new TextInputBuilder()
      .setCustomId('club_name_input')
      .setLabel('Tên quán mới (tối đa 45 ký tự)')
      .setPlaceholder('VD: Karaoke Bướm Đêm 88, Malibu Tay Vịn...')
      .setValue(String(k.name || getVenue(k.level).name).slice(0, 45))
      .setMinLength(2)
      .setMaxLength(45)
      .setStyle(TextInputStyle.Short)
      .setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  // 2. SUBMIT MODAL DOI TEN QUAN
  if (interaction.isModalSubmit() && cid === 'gta:kr:modal:rename') {
    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (!k.owned) return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke!', flags: EPHEMERAL_FLAG });

    const rawName = String(interaction.fields.getTextInputValue('club_name_input') || '')
      .replace(/[@`<>]/g, '')
      .trim()
      .slice(0, 45);
    if (rawName.length < 2) {
      return interaction.reply({ content: '❌ Tên quán phải dài ít nhất 2 ký tự!', flags: EPHEMERAL_FLAG });
    }
    k.name = rawName;
    store.markDirty();
    return interaction.reply({
      content: '✨ Đã đổi bảng hiệu đèn Neon thành **`' + rawName + '`**!',
      ...buildDashboardPayload(guild, user, true),
      flags: EPHEMERAL_FLAG
    });
  }

  // 3. KHAI TRUONG QUAN MOI
  if (interaction.isButton() && action === 'buyclub') {
    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (k.owned) {
      return interaction.update(buildDashboardPayload(guild, user, true));
    }
    const v1 = VENUES[0];
    if (p.cash < v1.cost) {
      return interaction.reply({
        content:
          '💸 Cần **`' +
          store.formatMoney(v1.cost) +
          '`** tiền mặt để mở **' +
          v1.name +
          '** (ví bạn đang có `' +
          store.formatMoney(p.cash) +
          '`). Rút Bank bằng `/danhbac bank` hoặc cày thêm xu nhé!',
        flags: EPHEMERAL_FLAG
      });
    }

    p.cash -= v1.cost;
    k.owned = true;
    k.level = 1;
    k.name = 'Karaoke ' + user.username;
    k.vault = 0;
    k.heat = 0;
    k.lastAccrueAt = Date.now();
    store.markDirty();

    store.postBalanceLog(interaction.client, guild, user, -v1.cost, 0, '🎤 Khai trương ' + v1.name + ' (Vice City)', p);

    if (helpers && helpers.maybeVoiceAnnounce) {
      helpers.maybeVoiceAnnounce(
        guild,
        'Chúc mừng ông trùm ' + user.username + ' vừa cắt băng khai trương quán karaoke tay vịn tại Hooti City!',
        ctx
      );
    }

    await interaction.update(buildDashboardPayload(guild, user, true)).catch(() => {});
    return interaction.followUp({
      content:
        '🎉 **KHAI TRƯƠNG HỒNG PHÁT!** Bạn đã chính thức làm chủ **' +
        v1.name +
        '** (`+' +
        v1.basePerHour.toLocaleString('en-US') +
        ' 💶/giờ`)!\n👉 Bấm **💃 Tuyển Tay Vịn** và **🎉 Mở Tiệc Đêm** để đẩy doanh thu lên nóc ngay nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  // 4. DIEU HUONG TAB & LAM MOI & TOP QUAN
  if (interaction.isButton() && action === 'refresh') {
    return interaction.update(buildDashboardPayload(guild, user, true));
  }
  if (interaction.isButton() && action === 'tab' && parts[3] === 'staff') {
    return interaction.update(buildStaffPayload(guild, user));
  }
  if (interaction.isButton() && action === 'tab' && parts[3] === 'upgrade') {
    return interaction.update(buildUpgradePayload(guild, user));
  }
  if (interaction.isButton() && action === 'top') {
    return interaction.reply({ ...buildTopClubsPayload(guild), flags: EPHEMERAL_FLAG });
  }

  // 5. RUT KET QUAN
  if (interaction.isButton() && action === 'collect') {
    return runCollectVault(interaction, ctx, helpers, true);
  }

  // 6. MO TIEC DEM
  if (interaction.isButton() && action === 'party') {
    return runNightParty(interaction, ctx, helpers);
  }

  // 7. HA NHIET (GIAM HEAT VE 0%)
  if (interaction.isButton() && action === 'cool') {
    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (!k.owned) return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke!', flags: EPHEMERAL_FLAG });
    accrueKaraokeVault(p);
    if (k.heat < 5) {
      return interaction.reply({ content: '❄️ Quán đang cực kỳ yên ắng rồi, chưa cần Hạ Nhiệt đâu!', flags: EPHEMERAL_FLAG });
    }
    const cost = calcCoolDownCost(k);
    if (p.cash < cost) {
      return interaction.reply({
        content: '💸 Cần `' + store.formatMoney(cost) + '` tiền mặt để làm đẹp sổ sách & hạ Độ Nóng về `0%`!',
        flags: EPHEMERAL_FLAG
      });
    }
    p.cash -= cost;
    k.heat = 0;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, -cost, 0, '🧹 Hạ Nhiệt & đóng thuế sạch quán Karaoke', p);

    await interaction.update(buildDashboardPayload(guild, user, true)).catch(() => {});
    return interaction.followUp({
      content: '❄️ Đã chi **`' + store.formatMoney(cost) + '`** làm đẹp sổ sách — Độ Nóng quán Karaoke đã về **`0%`** êm ru!',
      flags: EPHEMERAL_FLAG
    });
  }

  // 8. TUYEN NHAN SU (SELECT MENU)
  if (interaction.isStringSelectMenu() && action === 'hire') {
    const stId = interaction.values && interaction.values[0];
    const st = STAFF_TYPES.find((x) => x.id === stId);
    if (!st) return interaction.reply({ content: '❌ Không tìm thấy nhân sự này!', flags: EPHEMERAL_FLAG });

    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (!k.owned) return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke!', flags: EPHEMERAL_FLAG });

    accrueKaraokeVault(p);
    const venue = getVenue(k.level);
    const counts = getStaffCounts(k);

    if (st.isManager && counts.managers >= venue.maxManagers) {
      return interaction.reply({
        content: '👔 Quán Lv.' + k.level + ' chỉ chứa tối đa **' + venue.maxManagers + ' Quản Lý / Má Mì**! Nâng cấp mặt bằng quán để tuyển thêm nhé.',
        flags: EPHEMERAL_FLAG
      });
    }
    if (!st.isManager && counts.hostesses >= venue.maxStaff) {
      return interaction.reply({
        content: '💃 Đã đầy **' + counts.hostesses + '/' + venue.maxStaff + ' slot Tay Vịn**! Vào **🛠️ Nâng Cấp Quán** mở rộng mặt bằng để tuyển thêm nhé.',
        flags: EPHEMERAL_FLAG
      });
    }
    if (p.cash < st.price) {
      return interaction.reply({
        content: '💸 Ví bạn còn `' + store.formatMoney(p.cash) + '`, cần `' + store.formatMoney(st.price) + '` để tuyển **' + st.name + '**!',
        flags: EPHEMERAL_FLAG
      });
    }

    p.cash -= st.price;
    k.staff[st.id] = (k.staff[st.id] || 0) + 1;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, -st.price, 0, '💃 Tuyển ' + st.name + ' cho quán Karaoke', p);

    const newRate = calcHourlyRate(k);
    await interaction.update(buildStaffPayload(guild, user)).catch(() => {});
    return interaction.followUp({
      content:
        '🎉 Đã tuyển thành công **' +
        st.name +
        '** với giá `' +
        store.formatMoney(st.price) +
        '`!\n💵 Doanh thu quán hiện tại: **`+' +
        newRate.perHour.toLocaleString('en-US') +
        ' 💶/giờ`**!',
      flags: EPHEMERAL_FLAG
    });
  }

  // 9. NANG CAP QUAN & CO SO VAT CHAT (SELECT MENU)
  if (interaction.isStringSelectMenu() && action === 'upgrade') {
    const choice = interaction.values && interaction.values[0];
    const p = store.getProfile(guild.id, user.id, user.username);
    const k = getKaraoke(p);
    if (!k.owned) return interaction.reply({ content: '🎤 Bạn chưa mở quán Karaoke!', flags: EPHEMERAL_FLAG });

    accrueKaraokeVault(p);

    if (choice === 'venue') {
      const nextVenue = VENUES.find((v) => v.level === k.level + 1);
      if (!nextVenue) {
        return interaction.reply({ content: '👑 Mặt bằng quán bạn đã đạt cấp tối đa (Lv.5)!', flags: EPHEMERAL_FLAG });
      }
      if (p.cash < nextVenue.cost) {
        return interaction.reply({
          content: '💸 Cần `' + store.formatMoney(nextVenue.cost) + '` để nâng cấp lên **' + nextVenue.name + '** (ví còn `' + store.formatMoney(p.cash) + '`)!',
          flags: EPHEMERAL_FLAG
        });
      }
      p.cash -= nextVenue.cost;
      k.level = nextVenue.level;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -nextVenue.cost, 0, '🏢 Nâng cấp quán Karaoke lên ' + nextVenue.name, p);

      const newRate = calcHourlyRate(k);
      await interaction.update(buildUpgradePayload(guild, user)).catch(() => {});
      return interaction.followUp({
        content:
          '🏆 **NÂNG CẤP THÀNH CÔNG!** Quán bạn đã lên đời **' +
          nextVenue.name +
          ' (Lv.' +
          nextVenue.level +
          ')** — `' +
          nextVenue.rooms +
          ' phòng`, tối đa `' +
          nextVenue.maxStaff +
          ' đào PR`!\n💵 Doanh thu mới: **`+' +
          newRate.perHour.toLocaleString('en-US') +
          ' 💶/giờ`**!',
        flags: EPHEMERAL_FLAG
      });
    }

    const upg = UPGRADES[choice];
    if (!upg) return interaction.reply({ content: '❌ Hạng mục nâng cấp không hợp lệ!', flags: EPHEMERAL_FLAG });
    const curLv = k[upg.key] || 0;
    if (curLv >= upg.maxLv) {
      return interaction.reply({ content: '✅ **' + upg.name + '** đã đạt cấp tối đa (`Lv.5/5`)!', flags: EPHEMERAL_FLAG });
    }
    const cost = upg.costs[curLv];
    if (p.cash < cost) {
      return interaction.reply({
        content: '💸 Cần `' + store.formatMoney(cost) + '` để nâng **' + upg.name + '** lên `Lv.' + (curLv + 1) + '`!',
        flags: EPHEMERAL_FLAG
      });
    }

    p.cash -= cost;
    k[upg.key] = curLv + 1;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, -cost, 0, '🛠️ Nâng cấp ' + upg.name + ' lên Lv.' + (curLv + 1), p);

    const newRate = calcHourlyRate(k);
    await interaction.update(buildUpgradePayload(guild, user)).catch(() => {});
    return interaction.followUp({
      content:
        '🛠️ Đã nâng **' +
        upg.name +
        '** lên **`Lv.' +
        (curLv + 1) +
        '/5`**!\n💵 Doanh thu quán hiện tại: **`+' +
        newRate.perHour.toLocaleString('en-US') +
        ' 💶/giờ`** • Két tối đa: `' +
        store.formatMoney(getVaultCap(k)) +
        '`',
      flags: EPHEMERAL_FLAG
    });
  }

  // 10. GHE QUAN BAN BE (DAT PHONG VIP & BO DAO)
  if (interaction.isButton() && action === 'visit') {
    const ownerId = parts[3];
    const pkgId = parts[4];
    const pkg = VISIT_PACKAGES.find((x) => x.id === pkgId);
    if (!pkg) return interaction.reply({ content: '❌ Gói phòng không hợp lệ!', flags: EPHEMERAL_FLAG });

    if (ownerId === user.id) {
      return interaction.reply({ content: '😂 Tự vào quán mình thì bấm **🎉 Mở Tiệc Đêm** trong bảng quản lý nhé ông chủ!', flags: EPHEMERAL_FLAG });
    }

    const guest = store.getProfile(guild.id, user.id, user.username);
    const owner = store.getProfile(guild.id, ownerId);
    const ok = getKaraoke(owner);
    if (!ok.owned) {
      return interaction.reply({ content: '❌ Người này chưa mở quán Karaoke nào!', flags: EPHEMERAL_FLAG });
    }

    const now = Date.now();
    if (!guest.gta || typeof guest.gta !== 'object') guest.gta = {};
    const lastVisit = Number(guest.gta.lastKaraokeVisitAt) || 0;
    if (lastVisit + VISIT_COOLDOWN_MS > now) {
      return interaction.reply({
        content: '⏳ Bạn mới đi quẩy Karaoke về — nghỉ giữ giọng rồi ghé tiếp <t:' + Math.floor((lastVisit + VISIT_COOLDOWN_MS) / 1000) + ':R> nhé!',
        flags: EPHEMERAL_FLAG
      });
    }

    if (guest.cash < pkg.cost) {
      return interaction.reply({
        content: '💸 Ví bạn còn `' + store.formatMoney(guest.cash) + '`, không đủ đặt **' + pkg.label + '**!',
        flags: EPHEMERAL_FLAG
      });
    }

    accrueKaraokeVault(owner, now);
    guest.cash -= pkg.cost;
    guest.gta.lastKaraokeVisitAt = now;

    // Co hoi nhat loc vui (0% -> 20% hoa don) nhung tong giao dich van la sink chong farm
    let luckyBack = 0;
    if (Math.random() < 0.25) {
      luckyBack = Math.floor(pkg.cost * 0.15);
      guest.cash += luckyBack;
    }

    const cap = getVaultCap(ok);
    const addedVault = Math.min(pkg.ownerCut, Math.max(0, cap - ok.vault));
    ok.vault += addedVault;
    ok.totalVisits += 1;
    ok.totalEarned += addedVault;
    if (pkg.rushBonusMs > 0) {
      ok.rushUntil = Math.max(now, ok.rushUntil) + pkg.rushBonusMs;
    }
    store.markDirty();

    const clubTitle = ok.name || getVenue(ok.level).name;
    store.postBalanceLog(
      interaction.client,
      guild,
      user,
      -(pkg.cost - luckyBack),
      0,
      '🍻 Đặt ' + pkg.label + ' tại quán Karaoke "' + clubTitle + '"',
      guest
    );

    const story = pickRandom(pkg.stories);
    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xff3e8a)
          .setTitle(pkg.emoji + ' QUẨY TỚI BẾN TẠI ' + clubTitle.toUpperCase())
          .setDescription(
            '<@' +
              user.id +
              '> vừa ghé quán của <@' +
              ownerId +
              '> đặt **' +
              pkg.label +
              '**, ' +
              story +
              '\n\n' +
              '💸 **Thanh toán:** `-' +
              store.formatMoney(pkg.cost) +
              '`' +
              (luckyBack > 0 ? '\n🍀 **Lộc vui cuối giờ:** Nhặt được bao lì xì **`+' + store.formatMoney(luckyBack) + '`** dưới sofa!' : '') +
              '\n💰 **Chủ quán <@' +
              ownerId +
              '> nhận vào két:** **`+' +
              store.formatMoney(addedVault) +
              '`**' +
              (pkg.rushBonusMs > 0
                ? '\n🔥 **Kích hoạt Giờ Vàng `x1.5`** cho quán tới <t:' + Math.floor(ok.rushUntil / 1000) + ':R>!'
                : '')
          )
      ]
    });
  }
}

module.exports = {
  VENUES,
  STAFF_TYPES,
  UPGRADES,
  VISIT_PACKAGES,
  KARAOKE_BANNER_URL,
  getKaraoke,
  getVenue,
  getVaultCap,
  calcHourlyRate,
  accrueKaraokeVault,
  getKaraokeSummaryLine,
  buildOnboardingPayload,
  buildDashboardPayload,
  buildTopClubsPayload,
  handleKaraokeSlash,
  handleKaraokeInteraction
};
