'use strict';

/**
 * He thong Song Bac Giai Tri & Kinh Te Ao Hooti Fruitti (Hooti Xu 💶):
 *  - Sao chep & nang cap tu delulu club (Blackjack, Mines 3x3, Coinflip, Cash/Bank, Work/Crime/Hustle/Rob, #bien-dong-so-du)
 *  - Nang cap them tu Sena Empire, MarWuy & Cu Dem:
 *    1) 🎲 Tai Xiu (3 xuc xac: Tai/Xiu/Chan/Le/Bao x15)
 *    2) 🦀 Bau Cua Tom Ca (6 linh vat, trung 1/2/3 an x2/x3/x4)
 *    3) 🃏 Xi Dach / Blackjack 21 (Rut / Dan / Gap Doi + Xi Dach x2.5 + Ngu Linh x3)
 *    4) 💣 Do Min 3x3 tuong tac (9 o bam + Cash Out he so tang dan)
 *    5) 🎴 Baccarat chuan (Cai x1.95 / Con x2 / Hoa x8)
 *    6) 🎰 No Hu / Slot Machine + Hu Jackpot Tich Luy toan server
 *    7) 🪙 Tung Dong Xu (Coinflip + Gap doi)
 *    8) 🎡 Roulette (Do / Den / Chan / Le / So 0 Xanh x14)
 *    9) 🔫 Co Quay Nga (Russian Roulette 6 vien, bam bop co an den x5)
 *   10) 🎟️ Ve So Vietlott 2 so (00-99: Trung 2 so x50 + 20% Hu, Trung duoi x5)
 *   11) ⚔️ Solo Thach Dau 1v1 cuoc xu (PvP Xuc Xac)
 *   + 📦 Mo Hop Bi An (Pandora Box 10k) suu tam vat pham VIP
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags
} = require('discord.js');
const store = require('./casinoStore');
const gtaCity = require('./gtaCity');
const { spokenNameOf } = require('./voiceLogic');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;
const LOBBY_TITLE = '🎰 SẢNH SÒNG BẠC HOOTI FRUITTI — 11 TRÒ CHƠI & KINH TẾ ẢO';

// Active stateful games (bounded Maps)
const bjGames = new Map();
const minesGames = new Map();
const russianGames = new Map();
const soloGames = new Map();
const MAX_GAMES = 200;

function trimMap(map) {
  while (map.size > MAX_GAMES) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

function makeId(prefix) {
  return prefix + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ============================================================================
// CONSTANTS & FLAVOR DATA
// ============================================================================

const DICE_EMOJI = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const BAUCUA_ITEMS = [
  { key: 'bau', label: 'Bầu', emoji: '🍐' },
  { key: 'cua', label: 'Cua', emoji: '🦀' },
  { key: 'tom', label: 'Tôm', emoji: '🦐' },
  { key: 'ca', label: 'Cá', emoji: '🐟' },
  { key: 'ga', label: 'Gà', emoji: '🐓' },
  { key: 'nai', label: 'Nai', emoji: '🦌' }
];

const ROULETTE_REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

const SLOT_SYMBOLS = [
  { sym: '🍒', weight: 28, mult3: 4 },
  { sym: '🍋', weight: 24, mult3: 5 },
  { sym: '🍇', weight: 18, mult3: 7 },
  { sym: '🍉', weight: 14, mult3: 9 },
  { sym: '🔔', weight: 8, mult3: 14 },
  { sym: '⭐', weight: 5, mult3: 20 },
  { sym: '💎', weight: 2, mult3: 0, jackpot: true },
  { sym: '7️⃣', weight: 1, mult3: 0, jackpot: true }
];

const VIP_ITEMS = [
  { id: 'ring', label: '💍 Nhẫn Kim Cương Hooti', rarity: 'Hiếm' },
  { id: 'lambo', label: '🏎️ Siêu Xe Lambo Vàng', rarity: 'Cực Hiếm' },
  { id: 'island', label: '🏝️ Đảo Riêng Hooti Fruitti', rarity: 'Huyền Thoại' },
  { id: 'crown', label: '👑 Vương Miện Tỷ Phú', rarity: 'Huyền Thoại' },
  { id: 'banana', label: '🍌 Nải Chuối Dát Vàng', rarity: 'Hiếm' },
  { id: 'rolex', label: '⌚ Rolex Đính Đá', rarity: 'Cực Hiếm' },
  { id: 'yacht', label: '🛥️ Du Thuyền 5 Sao', rarity: 'Cực Hiếm' },
  { id: 'dragon', label: '🐉 Rồng Vàng Trấn Sòng', rarity: 'Huyền Thoại' }
];

const WORK_FLAVOR = [
  'đi ship trà sữa trân châu full topping cho cả server',
  'code dạo fix bug lúc 3 giờ sáng không cần ngủ',
  'bán khô gà lá chanh trước cổng ký túc xá',
  'chạy xe ôm công nghệ chở đồng đội đi leo rank',
  'làm dealer chia bài thuê ở Hooti Fruitti',
  'stream tấu hài được fan donate ngập mặt',
  'đi trông net ca đêm kiêm pha mì trứng xúc xích',
  'làm gia sư dạy cách không feed trong game'
];

const CRIME_WIN_FLAVOR = [
  'hack nhẹ máy bán nước tự động lấy sạch tiền lẻ',
  'đột nhập kho bánh tráng trộn bán lại giá x3',
  'tráo xúc xắc ở sòng bạc lậu thành công trót lọt',
  'phi vụ buôn muối xuyên đêm trốn thoát êm ru',
  'đào trộm rương vàng dưới hầm phòng General'
];

const CRIME_FAIL_FLAVOR = [
  'bị bảo vệ sòng bạc tóm gọn ngay cửa ra vào',
  'trượt vỏ chuối ngã sấp mặt khi đang tẩu thoát',
  'bị camera quay full HD không che, nộp phạt nóng',
  'báo động hú ầm ĩ, phải móc ví đền thiệt hại'
];

const HUSTLE_WIN_FLAVOR = [
  'lướt sóng coin cỏ x2 tài khoản trong 5 phút',
  'săn được đôi sneaker limited bán sang tay ăn chênh lệch',
  'trúng kèo bóng cỏ phút 90+6 đầy cảm xúc',
  'gọi vốn mở quán trà chanh vỉa hè đông nghịt khách'
];

const HUSTLE_FAIL_FLAVOR = [
  'đu đỉnh coin meme chia đôi tài sản trong chớp mắt',
  'mua nhầm hộp mù toàn móc khóa nhựa mất trắng tiền vốn',
  'bị bùng kèo ăn nhậu phải đứng ra trả bill thay',
  'ôm hàng sale ế chỏng chơ phải xả lỗ thu hồi vốn'
];

const COOLDOWNS = {
  daily: 20 * 60 * 60 * 1000, // 20h
  work: 2 * 60 * 1000, // 2 phut
  crime: 4 * 60 * 1000, // 4 phut
  hustle: 3 * 60 * 1000, // 3 phut
  rob: 10 * 60 * 1000, // 10 phut
  bailout: 20 * 60 * 1000 // 20 phut
};

function checkCooldown(lastTs, cdMs) {
  const now = Date.now();
  const diff = now - (lastTs || 0);
  if (diff < cdMs) {
    const readyAt = Math.ceil((lastTs + cdMs) / 1000);
    return { blocked: true, readyAt };
  }
  return { blocked: false };
}

function getWealthTier(total) {
  if (total >= 1_000_000) return '👑 Chúa Tể Sòng Bạc';
  if (total >= 500_000) return '💎 Tỷ Phú Hooti';
  if (total >= 200_000) return '🦈 Cá Mập Săn Hũ';
  if (total >= 75_000) return '💰 Đại Gia Mới Nổi';
  if (total >= 25_000) return '💵 Dân Chơi Có Số Má';
  if (total >= 5_000) return '🪙 Tân Thủ Nhập Môn';
  return '🥺 Đang Chờ Cứu Trợ';
}

function maybeVoiceHype(guild, text, ctx) {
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
// SLASH COMMAND BUILDERS (7 COMMANDS)
// ============================================================================

function buildCasinoCommands() {
  return [
    new SlashCommandBuilder()
      .setName('danhbac')
      .setDescription('🎰 Sòng Bạc & Kinh Tế Hooti Xu: 11 trò chơi, Ví, Kiếm tiền, Bank lãi suất, Cướp, Top!')
      .addSubcommand((sc) =>
        sc
          .setName('vi')
          .setDescription('💼 Xem Ví tiền mặt (Cash), Ngân hàng (Bank), Lãi tiết kiệm & Kho VIP')
          .addUserOption((opt) =>
            opt.setName('thanh_vien').setDescription('Xem ví của người khác (bỏ trống = ví của bạn)').setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('kiemtien')
          .setDescription('💵 Cày Hooti Xu: Daily, Work, Crime, Hustle, Mở Hộp Pandora & Cứu trợ')
          .addStringOption((opt) =>
            opt
              .setName('hanh_dong')
              .setDescription('Chọn cách kiếm Hooti Xu')
              .setRequired(true)
              .addChoices(
                { name: '🎁 Điểm danh Daily (Nhận xu + Streak)', value: 'daily' },
                { name: '💼 Làm việc Work (An toàn 100%)', value: 'work' },
                { name: '🕵️ Phi vụ đen Crime (Liều ăn nhiều)', value: 'crime' },
                { name: '📈 Kèo may rủi Hustle (Thắng lớn / Lỗ nhẹ)', value: 'hustle' },
                { name: '📦 Mở Hộp Bí Ẩn Pandora (10,000 xu — Săn đồ VIP)', value: 'hop' },
                { name: '🆘 Cứu trợ phá sản (Khi tổng tài sản < 1,000 xu)', value: 'cuutro' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('bank')
          .setDescription('🏦 Gửi/Rút Ngân hàng chống cướp & xem/nhận lãi suất tiết kiệm biến động')
          .addStringOption((opt) =>
            opt
              .setName('hanh_dong')
              .setDescription('Chọn thao tác Ngân hàng')
              .setRequired(true)
              .addChoices(
                { name: '🏦 Gửi vào Ngân hàng (Sinh lãi + Chống cướp)', value: 'gui' },
                { name: '💸 Rút ra Ví tiền mặt (Để đặt cược)', value: 'rut' },
                { name: '📈 Xem lãi suất & Nhận lãi tiết kiệm', value: 'lai' }
              )
          )
          .addStringOption((opt) =>
            opt
              .setName('so_tien')
              .setDescription('Số tiền gửi/rút (VD: 5000, 10k, 50%, all — bỏ trống nếu xem lãi)')
              .setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('cuop')
          .setDescription('🥷 Cướp tiền mặt ví người khác (tích hợp đồ Chợ Đen & Chó giữ nhà GTA!)')
          .addUserOption((opt) =>
            opt.setName('muc_tieu').setDescription('Người bạn muốn nhắm tới').setRequired(true)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('chuyenxu')
          .setDescription('💸 Chuyển Hooti Xu từ ví của bạn cho anh em khác')
          .addUserOption((opt) =>
            opt.setName('nguoi_nhan').setDescription('Người nhận xu').setRequired(true)
          )
          .addStringOption((opt) =>
            opt.setName('so_tien').setDescription('Số tiền chuyển (VD: 5000, 20k, all)').setRequired(true)
          )
      )
      .addSubcommand((sc) =>
        sc.setName('topgiau').setDescription('🏆 Bảng Xếp Hạng Đại Gia Hooti Fruitti & Hũ Jackpot hiện tại')
      )
      .addSubcommand((sc) =>
        sc.setName('sanh').setDescription('🎰 Đăng lại bảng Sảnh Sòng Bạc 15 nút chơi nhanh')
      )
      .addSubcommand((sc) =>
        sc
          .setName('taixiu')
          .setDescription('🎲 Tài Xỉu 3 xúc xắc (Tài / Xỉu / Chẵn / Lẻ x2 • Bão x15)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 1000, 5k, all)').setRequired(true))
          .addStringOption((o) =>
            o
              .setName('cua')
              .setDescription('Chọn cửa đặt')
              .setRequired(true)
              .addChoices(
                { name: '🔺 Tài (11–17) — x2', value: 'tai' },
                { name: '🔻 Xỉu (4–10) — x2', value: 'xiu' },
                { name: '🔵 Chẵn — x2', value: 'chan' },
                { name: '🔴 Lẻ — x2', value: 'le' },
                { name: '💥 Bão (3 mặt giống nhau) — x15', value: 'bao' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('baucua')
          .setDescription('🦀 Bầu Cua Tôm Cá (Trúng 1/2/3 mặt ăn x2 / x3 / x4)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 1000, 5k, all)').setRequired(true))
          .addStringOption((o) =>
            o
              .setName('linh_vat')
              .setDescription('Chọn con vật đặt cược')
              .setRequired(true)
              .addChoices(
                { name: '🍐 Bầu', value: 'bau' },
                { name: '🦀 Cua', value: 'cua' },
                { name: '🦐 Tôm', value: 'tom' },
                { name: '🐟 Cá', value: 'ca' },
                { name: '🐓 Gà', value: 'ga' },
                { name: '🦌 Nai', value: 'nai' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('xidach')
          .setDescription('🃏 Xì Dách / Blackjack 21 (Nút Rút / Dằn / Gấp đôi + Ngũ Linh x3)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 2000, 10k, all)').setRequired(true))
      )
      .addSubcommand((sc) =>
        sc
          .setName('domin')
          .setDescription('💣 Dò Mìn 3×3 tương tác (Bấm mở kim cương tăng hệ số + Cash Out)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 2000, 10k, all)').setRequired(true))
          .addIntegerOption((o) =>
            o
              .setName('so_bom')
              .setDescription('Số quả bom ẩn trong 9 ô (1–5, mặc định: 3)')
              .setMinValue(1)
              .setMaxValue(5)
              .setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('baccarat')
          .setDescription('🎴 Baccarat chuẩn (Cái x1.95 • Con x2 • Hòa x8)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 2000, 10k, all)').setRequired(true))
          .addStringOption((o) =>
            o
              .setName('cua')
              .setDescription('Chọn cửa Baccarat')
              .setRequired(true)
              .addChoices(
                { name: '🔴 Cái (Banker) — x1.95', value: 'cai' },
                { name: '🔵 Con (Player) — x2', value: 'con' },
                { name: '🟢 Hòa (Tie) — x8', value: 'hoa' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('nohu')
          .setDescription('🎰 Nổ Hũ / Slot Machine + Săn Hũ Jackpot tích lũy toàn server!')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 1000, 5k, all)').setRequired(true))
      )
      .addSubcommand((sc) =>
        sc
          .setName('coinflip')
          .setDescription('🪙 Tung Đồng Xu Ngửa/Sấp siêu tốc (có nút Gấp đôi)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 1000, 5k, all)').setRequired(true))
          .addStringOption((o) =>
            o
              .setName('mat')
              .setDescription('Chọn mặt đồng xu')
              .setRequired(true)
              .addChoices(
                { name: '🪙 Ngửa (Heads)', value: 'ngua' },
                { name: '🦅 Sấp (Tails)', value: 'sap' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('roulette')
          .setDescription('🎡 Roulette Châu Âu (Đỏ/Đen/Chẵn/Lẻ x2 • Số 0 Xanh x14)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 1000, 5k, all)').setRequired(true))
          .addStringOption((o) =>
            o
              .setName('cua')
              .setDescription('Chọn cửa Roulette')
              .setRequired(true)
              .addChoices(
                { name: '🔴 Đỏ — x2', value: 'do' },
                { name: '⚫ Đen — x2', value: 'den' },
                { name: '🔵 Chẵn — x2', value: 'chan' },
                { name: '🟠 Lẻ — x2', value: 'le' },
                { name: '🟢 Số 0 Xanh Lá — x14', value: 'zero' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('coquay')
          .setDescription('🔫 Cò Quay Nga 6 viên (Bóp cò tăng thưởng x1.2 → x5 hoặc Dừng ăn tiền!)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu cược (VD: 2000, 10k, all)').setRequired(true))
      )
      .addSubcommand((sc) =>
        sc
          .setName('veso')
          .setDescription('🎟️ Vé Số Vietlott 2 chữ số (00–99: Trúng 2 số x50 + 20% Hũ, Trúng đuôi x5)')
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu mua vé (VD: 1000, 5k)').setRequired(true))
          .addIntegerOption((o) =>
            o
              .setName('so')
              .setDescription('Chọn số may mắn 00–99 (bỏ trống = Random)')
              .setMinValue(0)
              .setMaxValue(99)
              .setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('solo')
          .setDescription('⚔️ Thách đấu 1v1 cược Hooti Xu với thành viên khác (Đổ 2 xúc xắc)')
          .addUserOption((o) => o.setName('doi_thu').setDescription('Người bạn muốn thách đấu').setRequired(true))
          .addStringOption((o) => o.setName('cuoc').setDescription('Số xu mỗi bên bỏ ra (VD: 5000, 20k)').setRequired(true))
      ),

    buildModMoneyCommand()
  ];
}

// ============================================================================
// LOBBY PANEL (#🎰│sảnh-sòng-bạc)
// ============================================================================

function buildLobbyPayload(guildId) {
  const jackpot = store.getJackpot(guildId || '1558759180968394784');
  const embed = new EmbedBuilder()
    .setColor(0xffb800)
    .setTitle(LOBBY_TITLE)
    .setImage('https://raw.githubusercontent.com/ViperLe/NotiPeople/main/src/banner-casino.jpg')
    .setDescription(
      'Chào mừng đến **Sòng Bạc Hooti Fruitti** *(100% Hooti Xu ảo giải trí — tân thủ tặng ngay `10,000 💶`)*!\n' +
        '🔥 **Hũ Jackpot Chung toàn server:** **`' +
        store.formatMoney(jackpot) +
        '`** *(tích lũy liên tục từ Nổ Hũ & Vé Số)*\n\n' +
        '**💵 Kinh tế & Cày Xu — Gom gọn trong 1 lệnh `/danhbac`**\n' +
        '`/danhbac vi` • `/danhbac kiemtien` • `/danhbac bank` *(gửi/rút + lãi suất biến động)* • `/danhbac cuop` • `/danhbac chuyenxu` • `/danhbac topgiau`\n' +
        '🌆 **Tiêu xu kiểu GTA Vice City tại <#1580176833972936834>:** `/gta shop` • `/gta karaoke` • `/gta tuido` • `/gta duaxe` • `/gta heist` • 🛡️ Mod: `/chinhxu`\n\n' +
        '**🎮 11 Trò Chơi Nâng Cấp (Bấm nút bên dưới hoặc gõ `/danhbac <tên_trò>`)**\n' +
        '🎲 **Tài Xỉu** (`x2 / Bão x15`) • 🦀 **Bầu Cua** (`x2–x4`) • 🃏 **Xì Dách 21** (`Rút/Dằn/Gấp đôi`)\n' +
        '💣 **Dò Mìn 3×3** (`Cash Out`) • 🎴 **Baccarat** (`Cái/Con/Hòa x8`) • 🎰 **Nổ Hũ Jackpot**\n' +
        '🪙 **Coinflip** • 🎡 **Roulette** (`Số 0 x14`) • 🔫 **Cò Quay Nga** (`x5`) • 🎟️ **Vé Số** (`x50`) • ⚔️ **Solo 1v1**'
    )
    .setFooter({
      text: 'NotiPeople Casino • Biến động số dư tự ghi tại #📊│biến-động-số-dư • Gửi Bank để chống bị cướp!'
    });

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('casino:lobby:daily').setLabel('Daily').setEmoji('🎁').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('casino:lobby:work').setLabel('Work').setEmoji('💼').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('casino:lobby:crime').setLabel('Crime').setEmoji('🕵️').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('casino:lobby:wallet').setLabel('Ví của tôi').setEmoji('💶').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:lobby:top').setLabel('Top Đại Gia').setEmoji('🏆').setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('casino:open:taixiu').setLabel('Tài Xỉu').setEmoji('🎲').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:open:baucua').setLabel('Bầu Cua').setEmoji('🦀').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:open:xidach').setLabel('Xì Dách').setEmoji('🃏').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:open:domin').setLabel('Dò Mìn 3×3').setEmoji('💣').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:open:nohu').setLabel('Nổ Hũ').setEmoji('🎰').setStyle(ButtonStyle.Danger)
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('casino:open:baccarat').setLabel('Baccarat').setEmoji('🎴').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('casino:open:coinflip').setLabel('Coinflip').setEmoji('🪙').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('casino:open:roulette').setLabel('Roulette').setEmoji('🎡').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('casino:open:coquay').setLabel('Cò Quay Nga').setEmoji('🔫').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('casino:lobby:pandora').setLabel('Mở Hộp 10k').setEmoji('📦').setStyle(ButtonStyle.Success)
  );

  return { embeds: [embed], components: [row1, row2, row3] };
}

async function ensureLobbyInChannel(client, channelId = store.CASINO_LOBBY_CHANNEL_ID) {
  try {
    const ch = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || typeof ch.send !== 'function') return null;

    const payload = buildLobbyPayload(ch.guildId);
    const recent = await ch.messages.fetch({ limit: 15 }).catch(() => null);
    if (recent) {
      const existing = recent.find(
        (m) =>
          m.author &&
          client.user &&
          m.author.id === client.user.id &&
          m.embeds &&
          m.embeds.some((e) => e.title === LOBBY_TITLE)
      );
      if (existing) {
        await existing.edit(payload).catch(() => {});
        console.log('[casino] Da cap nhat Sanh Song Bac tai #' + ch.name);
        return existing;
      }
    }
    const sent = await ch.send(payload);
    console.log('[casino] Da dang Sanh Song Bac moi tai #' + ch.name + ' (msg ' + sent.id + ')');
    return sent;
  } catch (err) {
    console.error('[casino] Loi dang Sanh Song Bac:', err && err.message ? err.message : err);
    return null;
  }
}

// ============================================================================
// ECONOMY HANDLERS
// ============================================================================

function buildWalletEmbed(guild, targetUser, isSelf) {
  const p = store.getProfile(guild.id, targetUser.id, targetUser.username);
  store.accrueUserInterest(guild.id, p);
  const gInfo = gtaCity.getGta(p);
  const gVeh = gtaCity.getActiveVehicle(p);
  const gKaraoke = gtaCity.getKaraokeSummaryLine(p);
  const gLine =
    (gInfo.activeTitle ? '\n🏷️ **Danh hiệu GTA:** **' + gInfo.activeTitle + '**' : '') +
    (gVeh ? '\n🚘 **Xe đang lái:** `' + gVeh.name + '` *(⚡' + gVeh.speed + ')*' : '') +
    (gKaraoke ? '\n' + gKaraoke : '');
  const market = store.getBankMarket(guild.id);
  const estDaily = Math.floor(store.estimateDailyInterest(p.bank, market.ratePct));
  const pendingWhole = Math.floor(p.pendingInterest || 0);
  const diff = Math.round((market.ratePct - market.prevRatePct) * 100) / 100;
  const trendIcon = diff > 0 ? '▲' : diff < 0 ? '▼' : '▬';

  const total = Math.floor(p.cash + p.bank);
  const rank = store.getRankOf(guild.id, targetUser.id);
  const vipText =
    p.vipItems && p.vipItems.length > 0
      ? p.vipItems.slice(0, 8).join(' • ')
      : '*(Chưa có — thử vận may với 📦 Mở Hộp Bí Ẩn 10k!)*';

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setAuthor({
      name: '💼 Hồ Sơ Tài Chính — ' + targetUser.username,
      iconURL: typeof targetUser.displayAvatarURL === 'function' ? targetUser.displayAvatarURL({ size: 128 }) : undefined
    })
    .setDescription(
      '🏅 **Hạng Đại Gia:** `#' +
        rank +
        '` • ' +
        getWealthTier(total) +
        '\n' +
        '━━━━━━━━━━━━━━━━━━\n' +
        '💶 **Ví tiền mặt (Cash):** `' +
        store.formatMoney(p.cash) +
        '` *(có thể bị cướp!)*\n' +
        '🏦 **Ngân hàng (Bank):** `' +
        store.formatMoney(p.bank) +
        '` *(an toàn + sinh lãi!)*\n' +
        '📈 **Lãi tiết kiệm:** `' +
        market.ratePct.toFixed(2) +
        '%/ngày` (' +
        trendIcon +
        ' ' +
        market.mood +
        ') • Ước tính `~' +
        store.formatMoney(estDaily) +
        '/ngày`\n' +
        '🌱 **Lãi đang chờ nhận:** `' +
        (pendingWhole > 0 ? '+' + store.formatMoney(pendingWhole) : (p.pendingInterest || 0).toFixed(2) + ' ' + store.CURRENCY_ICON) +
        '` *(Tổng lãi đã nhận: `' +
        store.formatMoney(p.totalInterestEarned || 0) +
        '`)*\n' +
        '💎 **Tổng tài sản:** `' +
        store.formatMoney(total) +
        '`\n' +
        '━━━━━━━━━━━━━━━━━━\n' +
        '🔥 **Chuỗi Daily:** `' +
        (p.dailyStreak || 0) +
        ' ngày` • 🎮 **Số ván đã chơi:** `' +
        (p.gamesPlayed || 0) +
        '`\n' +
        '🎁 **Bộ sưu tập VIP:** ' +
        vipText +
        gLine
    )
    .setFooter({ text: 'Hũ Jackpot Server: ' + store.formatMoney(store.getJackpot(guild.id)) + ' • Lãi suất biến động mỗi 2 giờ' });

  const components = isSelf
    ? [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('casino:lobby:daily').setLabel('Daily').setEmoji('🎁').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('casino:lobby:work').setLabel('Work').setEmoji('💼').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('casino:quickbank:depall').setLabel('Gửi hết Bank').setEmoji('🏦').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('casino:quickbank:claimint').setLabel('Lãi Bank').setEmoji('📈').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('casino:lobby:pandora').setLabel('Mở Hộp 10k').setEmoji('📦').setStyle(ButtonStyle.Danger)
        )
      ]
    : [];

  return { embeds: [embed], components };
}

function buildBankRatePayload(guild, user, claimedNow = 0) {
  const p = store.getProfile(guild.id, user.id, user.username);
  store.accrueUserInterest(guild.id, p);
  const m = store.getBankMarket(guild.id);
  const diff = Math.round((m.ratePct - m.prevRatePct) * 100) / 100;
  const diffText = diff > 0 ? '▲ `+' + diff.toFixed(2) + '%`' : diff < 0 ? '▼ `' + diff.toFixed(2) + '%`' : '▬ `0.00%`';
  const estDaily = store.estimateDailyInterest(p.bank, m.ratePct);
  const estHourly = estDaily / 24;
  const hist = (m.history || []).slice(-6).map((h) => '`' + h.ratePct.toFixed(2) + '%`').join(' → ');

  const embed = new EmbedBuilder()
    .setColor(diff >= 0 ? 0x00f5d4 : 0xffb800)
    .setTitle('🏦 BẢNG LÃI SUẤT TIẾT KIỆM — NGÂN HÀNG HOOTI')
    .setDescription(
      '📊 **Lãi suất hiện tại:** **`' +
        m.ratePct.toFixed(2) +
        '%/ngày`** (' +
        diffText +
        ' so với kỳ trước)\n' +
        '🧭 **Trạng thái:** ' +
        m.mood +
        '\n' +
        '📰 *"' +
        m.news +
        '"*\n' +
        '⏳ **Kỳ điều chỉnh lãi suất tiếp theo:** <t:' +
        Math.floor(m.nextUpdateAt / 1000) +
        ':R>\n' +
        '📉 **Biến động gần đây:** ' +
        (hist || '`' + m.ratePct.toFixed(2) + '%`') +
        '\n━━━━━━━━━━━━━━━━━━\n' +
        '🏦 **Số dư Bank của bạn:** `' +
        store.formatMoney(p.bank) +
        '`\n' +
        '⏱️ **Ước tính sinh lời:** `~' +
        estHourly.toFixed(1) +
        ' ' +
        store.CURRENCY_ICON +
        '/giờ` • `~' +
        Math.floor(estDaily).toLocaleString('en-US') +
        ' ' +
        store.CURRENCY_ICON +
        '/ngày`\n' +
        (claimedNow > 0
          ? '🎉 **Vừa nhập lãi vào Bank:** **`+' + store.formatMoney(claimedNow) + '`**!\n'
          : '🌱 **Lãi đang tích lũy:** `' + (p.pendingInterest || 0).toFixed(2) + ' ' + store.CURRENCY_ICON + '` *(tự động cộng vào Bank mỗi 6 giờ hoặc khi bấm nhận)*\n') +
        '💰 **Tổng tiền lãi đã kiếm:** `' +
        store.formatMoney(p.totalInterestEarned || 0) +
        '`'
    )
    .setFooter({ text: 'Lãi suất dao động tự nhiên 0.18%–0.88%/ngày mỗi 2 giờ • Tiền gửi trên 500k tính hệ số 40% chống lạm phát' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('casino:quickbank:claimint').setLabel('Nhận lãi ngay').setEmoji('📈').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('casino:quickbank:depall').setLabel('Gửi hết ví vào Bank').setEmoji('🏦').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('casino:quickbank:withall').setLabel('Rút hết Bank').setEmoji('💸').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

function buildTopEmbed(guild) {
  const { top } = store.getLeaderboard(guild.id, 10);
  const jackpot = store.getJackpot(guild.id);
  const medals = ['🥇', '🥈', '🥉'];

  const lines = top.length
    ? top.map((u, i) => {
        const badge = medals[i] || '**#' + (i + 1) + '**';
        const vipCount = u.vipItems && u.vipItems.length ? ' • 🎁 ' + u.vipItems.length + ' VIP' : '';
        return (
          badge +
          ' <@' +
          u.userId +
          '> — **`' +
          store.formatMoney(u.total) +
          '`**' +
          vipCount +
          '\n↳ Ví: `' +
          Math.floor(u.cash).toLocaleString('en-US') +
          '` • Bank: `' +
          Math.floor(u.bank).toLocaleString('en-US') +
          '`'
        );
      })
    : ['*(Chưa có ai tham gia Sòng Bạc — bấm `🎁 Daily` để mở bát ngay!)*'];

  return new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('🏆 BXH ĐẠI GIA — HOOTI FRUITTI')
    .setDescription(
      '🔥 **Hũ Jackpot Chung hiện tại:** **`' +
        store.formatMoney(jackpot) +
        '`**\n\n' +
        lines.join('\n\n')
    )
    .setFooter({ text: 'Tổng tài sản = Ví tiền mặt + Ngân hàng • Gửi Bank bằng /bank gui all để chống cướp!' });
}

async function runEconomyAction(interaction, action, ephemeral = false) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const flags = ephemeral ? EPHEMERAL_FLAG : undefined;

  if (action === 'daily') {
    const cd = checkCooldown(p.lastDaily, COOLDOWNS.daily);
    if (cd.blocked) {
      return interaction.reply({
        content: '⏳ Bạn đã điểm danh Daily hôm nay rồi! Quay lại nhận tiếp <t:' + cd.readyAt + ':R> nhé.',
        flags: EPHEMERAL_FLAG
      });
    }
    const now = Date.now();
    // Giu streak neu diem danh trong vong 48h
    if (p.lastDaily && now - p.lastDaily <= 48 * 60 * 60 * 1000) {
      p.dailyStreak = (p.dailyStreak || 0) + 1;
    } else {
      p.dailyStreak = 1;
    }
    p.lastDaily = now;
    const base = randInt(2500, 4500);
    const streakBonus = Math.min(p.dailyStreak * 500, 5000);
    const totalReward = base + streakBonus;
    p.cash += totalReward;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, totalReward, 0, '🎁 Điểm danh Daily (Streak ' + p.dailyStreak + ' ngày)', p);

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('🎁 Điểm danh Daily thành công!')
      .setDescription(
        '<@' +
          user.id +
          '> nhận được **`+' +
          store.formatMoney(totalReward) +
          '`**!\n' +
          '• Quà cơ bản: `' +
          store.formatMoney(base) +
          '`\n' +
          '• Thưởng chuỗi **' +
          p.dailyStreak +
          ' ngày**: `+' +
          store.formatMoney(streakBonus) +
          '`\n' +
          '💶 **Ví hiện tại:** `' +
          store.formatMoney(p.cash) +
          '`'
      );
    return interaction.reply({ embeds: [embed], flags });
  }

  if (action === 'work') {
    const cd = checkCooldown(p.lastWork, COOLDOWNS.work);
    if (cd.blocked) {
      return interaction.reply({
        content: '🥵 Nghỉ tay uống ngụm nước đã bro! Bạn có thể làm việc tiếp <t:' + cd.readyAt + ':R>.',
        flags: EPHEMERAL_FLAG
      });
    }
    p.lastWork = Date.now();
    const reward = randInt(700, 1900);
    p.cash += reward;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, reward, 0, '💼 Làm việc (Work)', p);

    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x3498db)
          .setDescription(
            '💼 <@' +
              user.id +
              '> vừa **' +
              pick(WORK_FLAVOR) +
              '** và kiếm được **`+' +
              store.formatMoney(reward) +
              '`**!\n💶 Ví hiện tại: `' +
              store.formatMoney(p.cash) +
              '`'
          )
      ],
      flags
    });
  }

  if (action === 'crime') {
    const cd = checkCooldown(p.lastCrime, COOLDOWNS.crime);
    if (cd.blocked) {
      return interaction.reply({
        content: '🚔 Đang bị truy nã nóng, ẩn mình chờ <t:' + cd.readyAt + ':R> rồi làm phi vụ tiếp nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    p.lastCrime = Date.now();
    const win = Math.random() < 0.56;
    if (win) {
      const reward = randInt(2200, 5600);
      p.cash += reward;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, reward, 0, '🕵️ Phi vụ đen thành công (Crime)', p);
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setDescription(
              '🕵️ **PHI VỤ THÀNH CÔNG!** <@' +
                user.id +
                '> đã **' +
                pick(CRIME_WIN_FLAVOR) +
                '** và bỏ túi **`+' +
                store.formatMoney(reward) +
                '`**!\n💶 Ví hiện tại: `' +
                store.formatMoney(p.cash) +
                '`'
            )
        ],
        flags
      });
    } else {
      const fine = Math.min(p.cash, randInt(900, 2200));
      p.cash -= fine;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -fine, 0, '🚔 Phi vụ đen thất bại (Bị phạt)', p);
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xed4245)
            .setDescription(
              '🚔 **TOANG RỒI!** <@' +
                user.id +
                '> ' +
                pick(CRIME_FAIL_FLAVOR) +
                ' và bị phạt **`-' +
                store.formatMoney(fine) +
                '`**!\n💶 Ví còn lại: `' +
                store.formatMoney(p.cash) +
                '`'
            )
        ],
        flags
      });
    }
  }

  if (action === 'hustle') {
    const cd = checkCooldown(p.lastHustle, COOLDOWNS.hustle);
    if (cd.blocked) {
      return interaction.reply({
        content: '⏳ Kèo mới đang chuẩn bị lên sóng, quay lại <t:' + cd.readyAt + ':R> nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    p.lastHustle = Date.now();
    const win = Math.random() < 0.62;
    if (win) {
      const reward = randInt(1300, 3400);
      p.cash += reward;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, reward, 0, '📈 Kèo Hustle thắng đậm', p);
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setDescription(
              '📈 **KÈO THƠM!** <@' +
                user.id +
                '> vừa **' +
                pick(HUSTLE_WIN_FLAVOR) +
                '** — lãi ngay **`+' +
                store.formatMoney(reward) +
                '`**!\n💶 Ví hiện tại: `' +
                store.formatMoney(p.cash) +
                '`'
            )
        ],
        flags
      });
    } else {
      const loss = Math.min(p.cash, randInt(600, 1400));
      p.cash -= loss;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -loss, 0, '📉 Kèo Hustle lỗ vốn', p);
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xed4245)
            .setDescription(
              '📉 **GÃY KÈO!** <@' +
                user.id +
                '> ' +
                pick(HUSTLE_FAIL_FLAVOR) +
                ' — bay mất **`-' +
                store.formatMoney(loss) +
                '`**!\n💶 Ví còn lại: `' +
                store.formatMoney(p.cash) +
                '`'
            )
        ],
        flags
      });
    }
  }

  if (action === 'hop') {
    const COST = 10_000;
    if (p.cash < COST) {
      return interaction.reply({
        content:
          '❌ Cần **' +
          store.formatMoney(COST) +
          '** trong ví tiền mặt để mở **📦 Hộp Bí Ẩn Pandora** (hiện bạn có `' +
          store.formatMoney(p.cash) +
          '`).',
        flags: EPHEMERAL_FLAG
      });
    }
    p.cash -= COST;
    store.addJackpot(guild.id, 1000);

    const roll = Math.random();
    let prizeText = '';
    let winAmt = 0;
    let color = 0x9b59b6;

    if (roll < 0.14) {
      // Sưu tầm vật phẩm VIP + thưởng xu!
      const item = pick(VIP_ITEMS);
      winAmt = randInt(8000, 18000);
      p.cash += winAmt;
      if (!p.vipItems.includes(item.label)) {
        p.vipItems.push(item.label);
        prizeText =
          '✨ **NỔ ĐỒ VIP [' +
          item.rarity +
          ']!** Bạn mở ra **' +
          item.label +
          '** *(đã lưu vào hồ sơ `/vi`)* kèm **`+' +
          store.formatMoney(winAmt) +
          '`**!';
      } else {
        const dupBonus = 15000;
        p.cash += dupBonus;
        winAmt += dupBonus;
        prizeText =
          '✨ Mở trùng đồ VIP **' +
          item.label +
          '** — quy đổi nóng thành **`+' +
          store.formatMoney(winAmt) +
          '`**!';
      }
      color = 0xf1c40f;
    } else if (roll < 0.24) {
      winAmt = randInt(25000, 55000);
      p.cash += winAmt;
      color = 0x57f287;
      prizeText = '💥 **TRÚNG LỚN!** Rương vàng bật nắp — hốt trọn **`+' + store.formatMoney(winAmt) + '`**!';
    } else if (roll < 0.56) {
      winAmt = randInt(10500, 19500);
      p.cash += winAmt;
      color = 0x57f287;
      prizeText = '🎉 **LÃI RỒI!** Trong hộp có **`+' + store.formatMoney(winAmt) + '`**!';
    } else {
      winAmt = randInt(2500, 8000);
      p.cash += winAmt;
      color = 0xed4245;
      prizeText = '😅 **HƠI XUI!** Trong hộp chỉ còn **`' + store.formatMoney(winAmt) + '`** (lỗ nhẹ `' + store.formatMoney(COST - winAmt) + '`).';
    }

    const net = winAmt - COST;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, net, 0, '📦 Mở Hộp Bí Ẩn Pandora (10,000 xu)', p);

    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('📦 MỞ HỘP BÍ ẨN PANDORA')
          .setDescription(
            '<@' +
              user.id +
              '> vừa khui hộp `10,000 💶`:\n\n' +
              prizeText +
              '\n\n💶 **Ví hiện tại:** `' +
              store.formatMoney(p.cash) +
              '`'
          )
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('casino:lobby:pandora').setLabel('Khui thêm 1 hộp (10k)').setEmoji('📦').setStyle(ButtonStyle.Primary)
        )
      ],
      flags
    });
  }

  if (action === 'cuutro') {
    const total = p.cash + p.bank;
    if (total >= 1000) {
      return interaction.reply({
        content:
          '😅 Tổng tài sản của bạn vẫn còn **`' +
          store.formatMoney(total) +
          '`** — cứu trợ chỉ phát khi tổng tài sản dưới **1,000 💶** thôi nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    const cd = checkCooldown(p.lastBailout, COOLDOWNS.bailout);
    if (cd.blocked) {
      return interaction.reply({
        content: '⏳ Bạn mới nhận gói cứu trợ gần đây — quay lại <t:' + cd.readyAt + ':R> hoặc bấm `/kiemtien work` nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    p.lastBailout = Date.now();
    const aid = 3000;
    p.cash += aid;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, aid, 0, '🆘 Gói cứu trợ khởi nghiệp lại', p);

    return interaction.reply({
      content:
        '🆘 **Gói cứu trợ Hooti Fruitti** đã chuyển **`+' +
        store.formatMoney(aid) +
        '`** vào ví cho <@' +
        user.id +
        '> — làm lại cuộc đời thôi nào!',
      flags
    });
  }
}

// ============================================================================
// GAME 1: 🎲 TÀI XỈU (SIC BO 3 XÚC XẮC)
// ============================================================================

async function playTaiXiu(interaction, rawBet, choice, ctx) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  const c = String(choice || '').trim().toLowerCase();
  const labels = { tai: '🔺 Tài (11–17)', xiu: '🔻 Xỉu (4–10)', chan: '🔵 Chẵn', le: '🔴 Lẻ', bao: '💥 Bão (Triple x15)' };
  if (!labels[c]) {
    return interaction.reply({ content: '❌ Cửa đặt không hợp lệ! Chọn `tai`, `xiu`, `chan`, `le`, hoặc `bao`.', flags: EPHEMERAL_FLAG });
  }

  const d1 = randInt(1, 6);
  const d2 = randInt(1, 6);
  const d3 = randInt(1, 6);
  const sum = d1 + d2 + d3;
  const isTriple = d1 === d2 && d2 === d3;

  let mult = 0;
  if (c === 'bao') {
    if (isTriple) mult = 15;
  } else if (c === 'tai') {
    if (!isTriple && sum >= 11 && sum <= 17) mult = 2;
  } else if (c === 'xiu') {
    if (!isTriple && sum >= 4 && sum <= 10) mult = 2;
  } else if (c === 'chan') {
    if (!isTriple && sum % 2 === 0) mult = 2;
  } else if (c === 'le') {
    if (!isTriple && sum % 2 === 1) mult = 2;
  }

  p.gamesPlayed += 1;
  const payout = Math.floor(bet * mult);
  const net = payout - bet;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  const tag = isTriple
    ? '💥 **BÃO ' + d1 + '-' + d2 + '-' + d3 + '!**'
    : (sum >= 11 ? '🔺 **TÀI**' : '🔻 **XỈU**') + ' • ' + (sum % 2 === 0 ? '🔵 Chẵn' : '🔴 Lẻ');

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    net,
    0,
    '🎲 Tài Xỉu (' + labels[c] + ' • Ra ' + d1 + '-' + d2 + '-' + d3 + ' = ' + sum + ')',
    p
  );

  if (net >= 50_000) {
    const sp = spokenNameOf(interaction.member || { user }, null, ctx && ctx.config);
    maybeVoiceHype(guild, 'Ối dồi ôi, ' + sp + ' vừa nổ Tài Xỉu ăn đậm ' + net + ' Hooti Xu kìa anh em ơi!', ctx);
  }

  const embed = new EmbedBuilder()
    .setColor(net > 0 ? 0x57f287 : 0xed4245)
    .setTitle('🎲 TÀI XỈU HOOTI — KẾT QUẢ')
    .setDescription(
      '## ' +
        DICE_EMOJI[d1] +
        '  ' +
        DICE_EMOJI[d2] +
        '  ' +
        DICE_EMOJI[d3] +
        '   →  **' +
        sum +
        ' điểm** (' +
        tag +
        ')\n\n' +
        '👤 **Người chơi:** <@' +
        user.id +
        '>\n' +
        '🎯 **Cửa đặt:** ' +
        labels[c] +
        ' • **Cược:** `' +
        store.formatMoney(bet) +
        '`\n' +
        (net > 0
          ? '🎉 **THẮNG ĐẬM!** Nhận **`+' + store.formatMoney(net) + '`** *(x' + mult + ')*'
          : '💸 **GÃY CẦU!** Mất **`-' + store.formatMoney(bet) + '`**') +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:taixiu:' + c + ':' + bet)
      .setLabel('Đánh tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:taixiu:' + c + ':' + Math.min(bet * 2, 10_000_000))
      .setLabel('x2 Cược (' + (bet * 2).toLocaleString('en-US') + ')')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 2: 🦀 BẦU CUA TÔM CÁ
// ============================================================================

async function playBauCua(interaction, rawBet, pickKey, ctx) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  const chosen = BAUCUA_ITEMS.find((x) => x.key === String(pickKey || '').trim().toLowerCase());
  if (!chosen) {
    return interaction.reply({ content: '❌ Chọn 1 trong 6 linh vật: `bau`, `cua`, `tom`, `ca`, `ga`, `nai`!', flags: EPHEMERAL_FLAG });
  }

  const rolls = [pick(BAUCUA_ITEMS), pick(BAUCUA_ITEMS), pick(BAUCUA_ITEMS)];
  const hits = rolls.filter((r) => r.key === chosen.key).length;
  const mult = hits > 0 ? hits + 1 : 0; // 1 hit = x2, 2 hits = x3, 3 hits = x4
  const payout = bet * mult;
  const net = payout - bet;

  p.gamesPlayed += 1;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    net,
    0,
    '🦀 Bầu Cua (Đặt ' + chosen.emoji + ' ' + chosen.label + ' • Trúng ' + hits + ' mặt)',
    p
  );

  if (hits === 3 && net >= 20_000) {
    const sp = spokenNameOf(interaction.member || { user }, null, ctx && ctx.config);
    maybeVoiceHype(guild, 'Trời đất ơi, ' + sp + ' vừa nổ 3 con ' + chosen.label + ' trong Bầu Cua ăn gấp 4 kìa!', ctx);
  }

  const embed = new EmbedBuilder()
    .setColor(net > 0 ? 0x57f287 : 0xed4245)
    .setTitle('🦀 BẦU CUA TÔM CÁ — MỞ BÁT!')
    .setDescription(
      '## ' +
        rolls.map((r) => r.emoji + ' ' + r.label).join('  •  ') +
        '\n\n' +
        '👤 **Người chơi:** <@' +
        user.id +
        '>\n' +
        '🎯 **Đặt:** ' +
        chosen.emoji +
        ' **' +
        chosen.label +
        '** • **Cược:** `' +
        store.formatMoney(bet) +
        '`\n' +
        (hits > 0
          ? '🎉 **TRÚNG ' + hits + ' MẶT (x' + mult + ')!** Lãi ngay **`+' + store.formatMoney(net) + '`**!'
          : '💸 **TRƯỢT RỒI!** Không có con ' + chosen.emoji + ' nào — mất **`-' + store.formatMoney(bet) + '`**!') +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:baucua:' + chosen.key + ':' + bet)
      .setLabel('Lắc tiếp ' + chosen.label + ' (' + bet.toLocaleString('en-US') + ')')
      .setEmoji(chosen.emoji)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:baucua:' + chosen.key + ':' + Math.min(bet * 2, 10_000_000))
      .setLabel('x2 Cược')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 3: 🃏 XÌ DÁCH / BLACKJACK 21 (TƯƠNG TÁC 3 NÚT)
// ============================================================================

function createDeck() {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits = ['♠️', '♥️', '♦️', '♣️'];
  const deck = [];
  for (const r of ranks) {
    for (const s of suits) deck.push({ r, s });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function scoreHand(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') {
      aces += 1;
      total += 11;
    } else if (['K', 'Q', 'J'].includes(c.r)) {
      total += 10;
    } else {
      total += Number(c.r);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function fmtCards(cards, hideSecond = false) {
  return cards
    .map((c, idx) => (hideSecond && idx === 1 ? '`🂠 ??`' : '`' + c.r + c.s + '`'))
    .join(' ');
}

function renderBjMessage(game, statusText, color = 0x5865f2) {
  const pScore = scoreHand(game.player);
  const dScore = game.finished ? scoreHand(game.dealer) : scoreHand([game.dealer[0]]);

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('🃏 XÌ DÁCH / BLACKJACK 21')
    .setDescription(
      '👤 **Người chơi:** <@' +
        game.userId +
        '> • **Cược:** `' +
        store.formatMoney(game.bet) +
        '`\n\n' +
        '**Bài của bạn (`' +
        pScore +
        ' điểm`):**\n' +
        fmtCards(game.player) +
        '\n\n' +
        '**Bài Nhà Cái (`' +
        (game.finished ? dScore + ' điểm' : dScore + ' + ?') +
        '`):**\n' +
        fmtCards(game.dealer, !game.finished) +
        (statusText ? '\n\n' + statusText : '')
    );

  const components = [];
  if (!game.finished) {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('casino:bj:hit:' + game.id).setLabel('Rút bài (Hit)').setEmoji('🃏').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('casino:bj:stand:' + game.id).setLabel('Dằn bài (Stand)').setEmoji('🛑').setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('casino:bj:double:' + game.id)
        .setLabel('Gấp đôi (x2)')
        .setEmoji('💰')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(game.player.length !== 2)
    );
    components.push(row);
  } else {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('casino:re:xidach:play:' + game.baseBet)
          .setLabel('Chơi ván mới (' + game.baseBet.toLocaleString('en-US') + ')')
          .setEmoji('🔄')
          .setStyle(ButtonStyle.Primary)
      )
    );
  }

  return { embeds: [embed], components };
}

function settleBj(game, client, guild, user) {
  game.finished = true;
  const p = store.getProfile(guild.id, user.id, user.username);
  const pScore = scoreHand(game.player);
  const isNguLinh = game.player.length >= 5 && pScore <= 21;
  const isNaturalBj = game.player.length === 2 && pScore === 21;

  if (pScore <= 21 && !isNaturalBj) {
    while (scoreHand(game.dealer) < 17) {
      game.dealer.push(game.deck.pop());
    }
  }
  const dScore = scoreHand(game.dealer);
  const dealerBj = game.dealer.length === 2 && dScore === 21;

  let mult = 0;
  let statusText = '';
  let color = 0xed4245;

  if (pScore > 21) {
    mult = 0;
    statusText = '💥 **QUẮC RỒI (' + pScore + ' điểm)!** Mất **`-' + store.formatMoney(game.bet) + '`**!';
  } else if (isNaturalBj && !dealerBj) {
    mult = 2.5;
    color = 0xf1c40f;
    statusText = '✨ **XÌ DÁCH (BLACKJACK 21)!** Ăn x2.5 — lãi **`+' + store.formatMoney(Math.floor(game.bet * 1.5)) + '`**!';
  } else if (isNguLinh) {
    mult = 3;
    color = 0xf1c40f;
    statusText = '🔥 **NGŨ LINH 5 LÁ (' + pScore + ' điểm)!** Ăn x3 — lãi **`+' + store.formatMoney(game.bet * 2) + '`**!';
  } else if (dScore > 21 || pScore > dScore) {
    mult = 2;
    color = 0x57f287;
    statusText =
      '🎉 **THẮNG NHÀ CÁI!** ' +
      (dScore > 21 ? 'Nhà cái quắc `' + dScore + '` điểm — ' : '') +
      'lãi ngay **`+' +
      store.formatMoney(game.bet) +
      '`**!';
  } else if (pScore === dScore) {
    mult = 1;
    color = 0x95a5a6;
    statusText = '🤝 **HÒA ĐIỂM (' + pScore + ' vs ' + dScore + ')!** Hoàn lại tiền cược `' + store.formatMoney(game.bet) + '`.';
  } else {
    mult = 0;
    statusText = '💸 **NHÀ CÁI THẮNG (' + dScore + ' vs ' + pScore + ')!** Mất **`-' + store.formatMoney(game.bet) + '`**!';
  }

  const payout = Math.floor(game.bet * mult);
  const net = payout - game.bet;
  p.cash += payout; // bet da tru truoc luc bat dau van!
  p.gamesPlayed += 1;
  if (net > 0) p.totalWon += net;
  else if (net < 0) p.totalLost += Math.abs(net);
  store.markDirty();

  store.postBalanceLog(client, guild, user, net, 0, '🃏 Xì Dách (' + pScore + ' vs ' + dScore + ')', p);
  statusText += '\n💶 **Ví hiện tại:** `' + store.formatMoney(p.cash) + '`';
  bjGames.delete(game.id);
  return renderBjMessage(game, statusText, color);
}

async function startXiDach(interaction, rawBet) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  p.cash -= bet;
  store.markDirty();

  const deck = createDeck();
  const game = {
    id: makeId('bj'),
    guildId: guild.id,
    userId: user.id,
    bet,
    baseBet: bet,
    deck,
    player: [deck.pop(), deck.pop()],
    dealer: [deck.pop(), deck.pop()],
    finished: false
  };

  if (scoreHand(game.player) === 21) {
    const payload = settleBj(game, interaction.client, guild, user);
    return interaction.reply(payload);
  }

  trimMap(bjGames);
  bjGames.set(game.id, game);
  return interaction.reply(renderBjMessage(game, '👇 Bấm **Rút bài**, **Dằn bài**, hoặc **Gấp đôi**!'));
}

// ============================================================================
// GAME 4: 💣 DÒ MÌN 3×3 TƯƠNG TÁC (DELULU CLUB OMINES UPGRADED)
// ============================================================================

function calcMinesMultiplier(revealed, bombs) {
  if (revealed <= 0) return 1;
  let prob = 1;
  const total = 9;
  for (let i = 0; i < revealed; i++) {
    prob *= (total - bombs - i) / (total - i);
  }
  const raw = (0.96 / prob);
  return Math.max(1.15, Math.round(raw * 100) / 100);
}

function renderMinesMessage(game, statusText, color = 0x5865f2) {
  const curMult = calcMinesMultiplier(game.revealed.size, game.bombs);
  const nextMult =
    game.revealed.size + game.bombs < 9 ? calcMinesMultiplier(game.revealed.size + 1, game.bombs) : curMult;
  const curWin = Math.floor(game.bet * curMult);
  const nextWin = Math.floor(game.bet * nextMult);

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('💣 DÒ MÌN 3×3 — HOOTI MINES')
    .setDescription(
      '👤 **Người chơi:** <@' +
        game.userId +
        '> • **Cược:** `' +
        store.formatMoney(game.bet) +
        '` • **Số bom:** `' +
        game.bombs +
        ' 💣`\n' +
        '💎 **Đã mở:** `' +
        game.revealed.size +
        '/' +
        (9 - game.bombs) +
        '` • **Hệ số hiện tại:** `' +
        curMult.toFixed(2) +
        'x` (`' +
        store.formatMoney(curWin) +
        '`)\n' +
        (!game.finished
          ? '➡️ **Ô tiếp theo:** `' + nextMult.toFixed(2) + 'x` (`' + store.formatMoney(nextWin) + '`)'
          : '') +
        (statusText ? '\n\n' + statusText : '')
    );

  const rows = [];
  for (let r = 0; r < 3; r++) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const isRevealed = game.revealed.has(idx);
      const isBomb = game.bombSet.has(idx);
      const isExploded = game.explodedIdx === idx;

      const btn = new ButtonBuilder().setCustomId('casino:mines:tile:' + game.id + ':' + idx);
      if (isExploded) {
        btn.setEmoji('💥').setStyle(ButtonStyle.Danger).setDisabled(true);
      } else if (isRevealed) {
        btn.setEmoji('💎').setStyle(ButtonStyle.Success).setDisabled(true);
      } else if (game.finished && isBomb) {
        btn.setEmoji('💣').setStyle(ButtonStyle.Secondary).setDisabled(true);
      } else {
        btn.setEmoji('❓').setStyle(ButtonStyle.Secondary).setDisabled(game.finished);
      }
      row.addComponents(btn);
    }
    rows.push(row);
  }

  const ctrlRow = new ActionRowBuilder();
  if (!game.finished) {
    ctrlRow.addComponents(
      new ButtonBuilder()
        .setCustomId('casino:mines:cashout:' + game.id)
        .setLabel(
          game.revealed.size > 0
            ? '💰 Cash Out (' + store.formatMoney(curWin) + ')'
            : 'Mở ít nhất 1 ô để Cash Out'
        )
        .setStyle(ButtonStyle.Success)
        .setDisabled(game.revealed.size === 0)
    );
  } else {
    ctrlRow.addComponents(
      new ButtonBuilder()
        .setCustomId('casino:re:domin:' + game.bombs + ':' + game.bet)
        .setLabel('Chơi ván mới (' + game.bet.toLocaleString('en-US') + ' • ' + game.bombs + ' bom)')
        .setEmoji('🔄')
        .setStyle(ButtonStyle.Primary)
    );
  }
  rows.push(ctrlRow);

  return { embeds: [embed], components: rows };
}

async function startMines(interaction, rawBet, bombsRaw) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bombs = Math.min(5, Math.max(1, Number(bombsRaw) || 3));
  const bet = parsed.amount;
  p.cash -= bet;
  store.markDirty();

  const indices = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const game = {
    id: makeId('mn'),
    guildId: guild.id,
    userId: user.id,
    bet,
    bombs,
    bombSet: new Set(indices.slice(0, bombs)),
    revealed: new Set(),
    explodedIdx: -1,
    finished: false
  };

  trimMap(minesGames);
  minesGames.set(game.id, game);
  return interaction.reply(renderMinesMessage(game, '👇 Chọn ô `❓` để mở kim cương `💎` — tránh `💣` và bấm **Cash Out** kịp lúc!'));
}

// ============================================================================
// GAME 5: 🎴 BACCARAT (CÁI / CON / HÒA)
// ============================================================================

function baccaratVal(card) {
  if (card.r === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(card.r)) return 0;
  return Number(card.r);
}

function baccaratScore(cards) {
  return cards.reduce((sum, c) => sum + baccaratVal(c), 0) % 10;
}

async function playBaccarat(interaction, rawBet, side) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const c = String(side || '').trim().toLowerCase();
  const labels = { cai: '🔴 Cái (Banker x1.95)', con: '🔵 Con (Player x2)', hoa: '🟢 Hòa (Tie x8)' };
  if (!labels[c]) {
    return interaction.reply({ content: '❌ Chọn cửa hợp lệ: `cai`, `con`, hoặc `hoa`!', flags: EPHEMERAL_FLAG });
  }

  const bet = parsed.amount;
  const deck = createDeck();
  const player = [deck.pop(), deck.pop()];
  const banker = [deck.pop(), deck.pop()];

  let pScore = baccaratScore(player);
  let bScore = baccaratScore(banker);

  // Luat rut la thu 3 chuan Baccarat
  if (pScore < 8 && bScore < 8) {
    let pThird = null;
    if (pScore <= 5) {
      pThird = deck.pop();
      player.push(pThird);
      pScore = baccaratScore(player);
    }
    if (!pThird) {
      if (bScore <= 5) {
        banker.push(deck.pop());
        bScore = baccaratScore(banker);
      }
    } else {
      const v = baccaratVal(pThird);
      const drawB =
        bScore <= 2 ||
        (bScore === 3 && v !== 8) ||
        (bScore === 4 && v >= 2 && v <= 7) ||
        (bScore === 5 && v >= 4 && v <= 7) ||
        (bScore === 6 && (v === 6 || v === 7));
      if (drawB) {
        banker.push(deck.pop());
        bScore = baccaratScore(banker);
      }
    }
  }

  const outcome = pScore > bScore ? 'con' : bScore > pScore ? 'cai' : 'hoa';
  let mult = 0;
  if (c === outcome) {
    mult = outcome === 'hoa' ? 8 : outcome === 'cai' ? 1.95 : 2;
  }
  const payout = Math.floor(bet * mult);
  const net = payout - bet;

  p.gamesPlayed += 1;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    net,
    0,
    '🎴 Baccarat (Đặt ' + labels[c] + ' • Con ' + pScore + ' - Cái ' + bScore + ')',
    p
  );

  const outcomeText =
    outcome === 'con' ? '🔵 **CON THẮNG**' : outcome === 'cai' ? '🔴 **CÁI THẮNG**' : '🟢 **HÒA (TIE)**';

  const embed = new EmbedBuilder()
    .setColor(net > 0 ? 0x57f287 : 0xed4245)
    .setTitle('🎴 BACCARAT HOOTI — MỞ BÀI')
    .setDescription(
      '🔵 **CON (Player — `' +
        pScore +
        ' điểm`):** ' +
        fmtCards(player) +
        '\n' +
        '🔴 **CÁI (Banker — `' +
        bScore +
        ' điểm`):** ' +
        fmtCards(banker) +
        '\n\n' +
        '🏁 **Kết quả:** ' +
        outcomeText +
        '\n' +
        '🎯 **Bạn đặt:** ' +
        labels[c] +
        ' • **Cược:** `' +
        store.formatMoney(bet) +
        '`\n' +
        (net > 0
          ? '🎉 **ĂN ĐẬM!** Lãi **`+' + store.formatMoney(net) + '`** *(x' + mult + ')*'
          : '💸 **TRƯỢT CỬA!** Mất **`-' + store.formatMoney(bet) + '`**') +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:baccarat:' + c + ':' + bet)
      .setLabel('Chơi tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:baccarat:' + c + ':' + Math.min(bet * 2, 10_000_000))
      .setLabel('x2 Cược')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 6: 🎰 NỔ HŨ / SLOT MACHINE + PROGRESSIVE SERVER JACKPOT
// ============================================================================

function spinReel() {
  const totalW = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * totalW;
  for (const item of SLOT_SYMBOLS) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return SLOT_SYMBOLS[0];
}

async function playSlot(interaction, rawBet, ctx) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  const feed = Math.max(50, Math.floor(bet * 0.08));
  store.addJackpot(guild.id, feed);

  const r1 = spinReel();
  const r2 = spinReel();
  const r3 = spinReel();

  let payout = 0;
  let resultLine = '';
  let color = 0xed4245;
  let hitJackpot = false;

  if (r1.sym === r2.sym && r2.sym === r3.sym) {
    if (r1.jackpot) {
      hitJackpot = true;
      const jp = store.claimJackpot(guild.id);
      payout = bet * 25 + jp;
      color = 0xf1c40f;
      resultLine =
        '🎆 **NỔ HŨ JACKPOT TOÀN SERVER!!** 🎆\nBạn hốt trọn Hũ **`' +
        store.formatMoney(jp) +
        '`** + thưởng x25 → Tổng nhận **`+' +
        store.formatMoney(payout - bet) +
        '`**!';
    } else {
      payout = bet * r1.mult3;
      color = 0x57f287;
      resultLine = '🎉 **TRÚNG 3 HÌNH GIỐNG NHAU (x' + r1.mult3 + ')!** Lãi **`+' + store.formatMoney(payout - bet) + '`**!';
    }
  } else if (r1.sym === r2.sym || r2.sym === r3.sym || r1.sym === r3.sym) {
    payout = Math.floor(bet * 1.6);
    color = 0x57f287;
    resultLine = '✨ **TRÚNG ĐÔI (x1.6)!** Lãi nhẹ **`+' + store.formatMoney(payout - bet) + '`**!';
  } else {
    payout = 0;
    resultLine = '💸 **CHƯA NỔ!** Mất **`-' + store.formatMoney(bet) + '`** *(+' + store.formatMoney(feed) + ' đã bơm vào Hũ Jackpot!)*';
  }

  const net = payout - bet;
  p.gamesPlayed += 1;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    net,
    0,
    '🎰 Nổ Hũ (' + r1.sym + r2.sym + r3.sym + (hitJackpot ? ' — JACKPOT!' : '') + ')',
    p
  );

  if (hitJackpot) {
    const sp = spokenNameOf(interaction.member || { user }, null, ctx && ctx.config);
    maybeVoiceHype(guild, 'Báo động đỏ! ' + sp + ' vừa Nổ Hũ Jackpot toàn server Hooti Fruitti! Chúc mừng đại gia mới!', ctx);
  }

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('🎰 NỔ HŨ HOOTI FRUITTI — SLOT 777')
    .setDescription(
      '## ╔═══════════╗\n## ║  ' +
        r1.sym +
        ' │ ' +
        r2.sym +
        ' │ ' +
        r3.sym +
        '  ║\n## ╚═══════════╝\n\n' +
        '👤 **Người quay:** <@' +
        user.id +
        '> • **Cược:** `' +
        store.formatMoney(bet) +
        '`\n' +
        resultLine +
        '\n🔥 **Hũ Jackpot hiện tại:** `' +
        store.formatMoney(store.getJackpot(guild.id)) +
        '`\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:nohu:spin:' + bet)
      .setLabel('Quay tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🎰')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:nohu:spin:' + Math.min(bet * 2, 10_000_000))
      .setLabel('x2 Quay')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 7: 🪙 TUNG ĐỒNG XU (COINFLIP)
// ============================================================================

async function playCoinflip(interaction, rawBet, face) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const c = String(face || '').trim().toLowerCase();
  if (c !== 'ngua' && c !== 'sap') {
    return interaction.reply({ content: '❌ Chọn mặt `ngua` (Ngửa) hoặc `sap` (Sấp)!', flags: EPHEMERAL_FLAG });
  }

  const bet = parsed.amount;
  const result = Math.random() < 0.5 ? 'ngua' : 'sap';
  const won = result === c;
  const net = won ? bet : -bet;

  p.gamesPlayed += 1;
  p.cash += net;
  if (won) p.totalWon += bet;
  else p.totalLost += bet;
  store.markDirty();

  const label = (k) => (k === 'ngua' ? '🪙 Ngửa (Heads)' : '🦅 Sấp (Tails)');
  store.postBalanceLog(interaction.client, guild, user, net, 0, '🪙 Coinflip (Chọn ' + label(c) + ' • Ra ' + label(result) + ')', p);

  const embed = new EmbedBuilder()
    .setColor(won ? 0x57f287 : 0xed4245)
    .setTitle('🪙 TUNG ĐỒNG XU — COINFLIP')
    .setDescription(
      'Đồng xu xoay tít và dừng ở mặt: **' +
        label(result) +
        '**\n\n' +
        '👤 <@' +
        user.id +
        '> đặt **' +
        label(c) +
        '** • Cược `' +
        store.formatMoney(bet) +
        '`\n' +
        (won
          ? '🎉 **CHUẨN KHÔNG CẦN CHỈNH!** Lãi ngay **`+' + store.formatMoney(bet) + '`**!'
          : '💸 **LỆCH PHA RỒI!** Mất **`-' + store.formatMoney(bet) + '`**!') +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:coinflip:' + c + ':' + bet)
      .setLabel('Tung tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🪙')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:coinflip:' + c + ':' + Math.min(bet * 2, 10_000_000))
      .setLabel('Gấp đôi (x2)')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 8: 🎡 ROULETTE CHÂU ÂU (0–36)
// ============================================================================

async function playRoulette(interaction, rawBet, choice) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const c = String(choice || '').trim().toLowerCase();
  const labels = { do: '🔴 Đỏ (x2)', den: '⚫ Đen (x2)', chan: '🔵 Chẵn (x2)', le: '🟠 Lẻ (x2)', zero: '🟢 Số 0 Xanh (x14)' };
  if (!labels[c]) {
    return interaction.reply({ content: '❌ Chọn cửa hợp lệ: `do`, `den`, `chan`, `le`, hoặc `zero`!', flags: EPHEMERAL_FLAG });
  }

  const bet = parsed.amount;
  const num = randInt(0, 36);
  const isRed = ROULETTE_REDS.has(num);
  const numColor = num === 0 ? '🟢' : isRed ? '🔴' : '⚫';

  let mult = 0;
  if (c === 'zero' && num === 0) mult = 14;
  else if (c === 'do' && isRed) mult = 2;
  else if (c === 'den' && num !== 0 && !isRed) mult = 2;
  else if (c === 'chan' && num !== 0 && num % 2 === 0) mult = 2;
  else if (c === 'le' && num % 2 === 1) mult = 2;

  const payout = bet * mult;
  const net = payout - bet;

  p.gamesPlayed += 1;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  store.postBalanceLog(interaction.client, guild, user, net, 0, '🎡 Roulette (Đặt ' + labels[c] + ' • Ra ' + numColor + ' ' + num + ')', p);

  const embed = new EmbedBuilder()
    .setColor(net > 0 ? 0x57f287 : 0xed4245)
    .setTitle('🎡 ROULETTE CHÂU ÂU — BÁNH XE DỪNG LẠI!')
    .setDescription(
      '## Viên bi rơi vào ô: ' +
        numColor +
        ' **Số ' +
        num +
        '**\n\n' +
        '👤 <@' +
        user.id +
        '> đặt **' +
        labels[c] +
        '** • Cược `' +
        store.formatMoney(bet) +
        '`\n' +
        (net > 0
          ? '🎉 **TRÚNG LỚN (x' + mult + ')!** Lãi **`+' + store.formatMoney(net) + '`**!'
          : '💸 **TRƯỢT BI RỒI!** Mất **`-' + store.formatMoney(bet) + '`**!') +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:roulette:' + c + ':' + bet)
      .setLabel('Quay tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🎡')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('casino:re:roulette:' + c + ':' + Math.min(bet * 2, 10_000_000))
      .setLabel('x2 Cược')
      .setEmoji('🔥')
      .setStyle(ButtonStyle.Danger)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 9: 🔫 CÒ QUAY NGA (RUSSIAN ROULETTE 6 VIÊN — TƯƠNG TÁC)
// ============================================================================

const RR_MULTS = [1, 1.25, 1.6, 2.2, 3.3, 5.5];

function renderRussianMessage(game, statusText, color = 0x5865f2) {
  const curMult = RR_MULTS[game.pulls] || 1;
  const nextMult = RR_MULTS[game.pulls + 1] || 5.5;
  const curWin = Math.floor(game.bet * curMult);
  const nextWin = Math.floor(game.bet * nextMult);
  const chambersLeft = 6 - game.pulls;

  const visual = Array.from({ length: 6 }, (_, i) => {
    if (i < game.pulls) return '✅';
    if (game.finished && i === game.bulletPos) return '💥';
    return '🔘';
  }).join(' ');

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('🔫 CÒ QUAY NGA — RUSSIAN ROULETTE')
    .setDescription(
      '## Ổ đạn: ' +
        visual +
        '\n\n' +
        '👤 **Người chơi:** <@' +
        game.userId +
        '> • **Cược:** `' +
        store.formatMoney(game.bet) +
        '`\n' +
        '🎯 **Đã sống sót:** `' +
        game.pulls +
        '/5 phát` • **Còn lại:** `' +
        chambersLeft +
        ' nòng (1 viên đạn)`\n' +
        '💰 **Thưởng hiện tại:** `' +
        curMult.toFixed(2) +
        'x` (`' +
        store.formatMoney(curWin) +
        '`)' +
        (!game.finished && game.pulls < 5
          ? '\n⚡ **Phát tiếp theo:** `' + nextMult.toFixed(2) + 'x` (`' + store.formatMoney(nextWin) + '`)'
          : '') +
        (statusText ? '\n\n' + statusText : '')
    );

  const row = new ActionRowBuilder();
  if (!game.finished) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId('casino:rr:pull:' + game.id)
        .setLabel('🔫 Bóp cò tiếp (' + nextMult.toFixed(2) + 'x)')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId('casino:rr:cashout:' + game.id)
        .setLabel(game.pulls > 0 ? '💰 Dừng ăn ' + store.formatMoney(curWin) : 'Bóp ít nhất 1 phát')
        .setStyle(ButtonStyle.Success)
        .setDisabled(game.pulls === 0)
    );
  } else {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId('casino:re:coquay:play:' + game.bet)
        .setLabel('Chơi ván mới (' + game.bet.toLocaleString('en-US') + ')')
        .setEmoji('🔫')
        .setStyle(ButtonStyle.Primary)
    );
  }

  return { embeds: [embed], components: [row] };
}

async function startRussian(interaction, rawBet) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  p.cash -= bet;
  store.markDirty();

  const game = {
    id: makeId('rr'),
    guildId: guild.id,
    userId: user.id,
    bet,
    bulletPos: randInt(0, 5),
    pulls: 0,
    finished: false
  };
  trimMap(russianGames);
  russianGames.set(game.id, game);

  return interaction.reply(renderRussianMessage(game, '😰 1 viên đạn nằm ngẫu nhiên trong ổ 6 viên — dám bóp cò không?!'));
}

// ============================================================================
// GAME 10: 🎟️ VÉ SỐ VIETLOTT 2 CHỮ SỐ (00–99)
// ============================================================================

async function playVeSo(interaction, rawBet, chosenNum, ctx) {
  const guild = interaction.guild;
  const user = interaction.user;
  const p = store.getProfile(guild.id, user.id, user.username);
  const parsed = store.parseBet(rawBet, p.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  const num =
    chosenNum !== null && chosenNum !== undefined && Number.isInteger(Number(chosenNum))
      ? Math.min(99, Math.max(0, Number(chosenNum)))
      : randInt(0, 99);
  const draw = randInt(0, 99);
  const pad = (n) => String(n).padStart(2, '0');

  const feed = Math.max(50, Math.floor(bet * 0.1));
  store.addJackpot(guild.id, feed);

  let payout = 0;
  let statusLine = '';
  let color = 0xed4245;

  if (num === draw) {
    const jpBonus = Math.floor(store.getJackpot(guild.id) * 0.2);
    payout = bet * 50 + jpBonus;
    color = 0xf1c40f;
    statusLine =
      '🎆 **TRÚNG ĐỘC ĐẮC 2 SỐ (`' +
      pad(draw) +
      '`)!!** Ăn **x50** + 20% Hũ (`' +
      store.formatMoney(jpBonus) +
      '`) → Tổng nhận **`+' +
      store.formatMoney(payout - bet) +
      '`**!';
    const sp = spokenNameOf(interaction.member || { user }, null, ctx && ctx.config);
    maybeVoiceHype(guild, 'Trúng độc đắc rồi anh em ơi! ' + sp + ' vừa trúng Vé Số ' + pad(draw) + ' nhân 50 lần!', ctx);
  } else if (num % 10 === draw % 10) {
    payout = bet * 5;
    color = 0x57f287;
    statusLine = '🎉 **TRÚNG SỐ ĐUÔI (`' + (draw % 10) + '`) — ĂN x5!** Lãi ngay **`+' + store.formatMoney(payout - bet) + '`**!';
  } else {
    statusLine = '💸 **TRƯỢT GIẢI RỒI!** Chúc may mắn tờ vé sau — mất **`-' + store.formatMoney(bet) + '`**!';
  }

  const net = payout - bet;
  p.gamesPlayed += 1;
  p.cash += net;
  if (net > 0) p.totalWon += net;
  else p.totalLost += bet;
  store.markDirty();

  store.postBalanceLog(
    interaction.client,
    guild,
    user,
    net,
    0,
    '🎟️ Vé Số Vietlott (Chọn ' + pad(num) + ' • Xổ ra ' + pad(draw) + ')',
    p
  );

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('🎟️ XỔ SỐ VIETLOTT HOOTI (00–99)')
    .setDescription(
      '## 🔮 Số mở thưởng: **`' +
        pad(draw) +
        '`**  |  🎫 Vé của bạn: **`' +
        pad(num) +
        '`**\n\n' +
        '👤 <@' +
        user.id +
        '> • Tiền vé: `' +
        store.formatMoney(bet) +
        '`\n' +
        statusLine +
        '\n💶 **Ví còn lại:** `' +
        store.formatMoney(p.cash) +
        '`'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('casino:re:veso:rand:' + bet)
      .setLabel('Mua vé Random tiếp (' + bet.toLocaleString('en-US') + ')')
      .setEmoji('🎟️')
      .setStyle(ButtonStyle.Primary)
  );

  return interaction.reply({ embeds: [embed], components: [row] });
}

// ============================================================================
// GAME 11: ⚔️ SOLO THÁCH ĐẤU 1v1 (PVP XÚC XẮC CƯỢC XU)
// ============================================================================

async function startSolo(interaction, opponent, rawBet) {
  const guild = interaction.guild;
  const user = interaction.user;
  if (!opponent || opponent.bot || opponent.id === user.id) {
    return interaction.reply({
      content: '❌ Hãy chọn một thành viên thật trong server (không phải chính bạn hoặc bot) để thách đấu!',
      flags: EPHEMERAL_FLAG
    });
  }

  const p1 = store.getProfile(guild.id, user.id, user.username);
  const p2 = store.getProfile(guild.id, opponent.id, opponent.username);
  const parsed = store.parseBet(rawBet, p1.cash);
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  const bet = parsed.amount;
  if (p2.cash < bet) {
    return interaction.reply({
      content:
        '😅 Ví tiền mặt của <@' +
        opponent.id +
        '> hiện chỉ còn **`' +
        store.formatMoney(p2.cash) +
        '`** — không đủ nhận kèo **`' +
        store.formatMoney(bet) +
        '`**!',
      flags: EPHEMERAL_FLAG
    });
  }

  const challenge = {
    id: makeId('sl'),
    guildId: guild.id,
    challengerId: user.id,
    challengerName: user.username,
    targetId: opponent.id,
    targetName: opponent.username,
    bet,
    finished: false,
    expiresAt: Date.now() + 3 * 60 * 1000
  };
  trimMap(soloGames);
  soloGames.set(challenge.id, challenge);

  const embed = new EmbedBuilder()
    .setColor(0xe67e22)
    .setTitle('⚔️ LỜI THÁCH ĐẤU SOLO 1v1 — ĐỔ 2 XÚC XẮC!')
    .setDescription(
      '🔥 <@' +
        user.id +
        '> vừa ném găng thách đấu <@' +
        opponent.id +
        '>!\n\n' +
        '💰 **Tiền cược mỗi bên:** `' +
        store.formatMoney(bet) +
        '` *(Tổng giải thưởng: `' +
        store.formatMoney(bet * 2) +
        '`)*\n' +
        '🎲 **Luật chơi:** Mỗi bên tung 2 viên xúc xắc — ai tổng điểm cao hơn hốt sạch tiền!\n' +
        '⏳ Hết hạn sau 3 phút (<t:' +
        Math.floor(challenge.expiresAt / 1000) +
        ':R>).'
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('casino:solo:accept:' + challenge.id).setLabel('Nhận kèo ngay!').setEmoji('⚔️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('casino:solo:decline:' + challenge.id).setLabel('Bỏ chạy').setEmoji('🏃').setStyle(ButtonStyle.Secondary)
  );

  return interaction.reply({ content: '<@' + opponent.id + '>', embeds: [embed], components: [row] });
}

// ============================================================================
// MAIN SLASH COMMAND ROUTER
// ============================================================================

// ============================================================================
// 🛡️ /chinhxu — MOD CONG / TRU / DAT LAI XU CHO THANH VIEN
// ============================================================================

// Ten role duoc phep dung /chinhxu (khong phan biet hoa thuong), them qua bien moi truong MOD_ROLE_NAMES="mod,admin".
const MOD_ROLE_NAMES = (process.env.MOD_ROLE_NAMES || 'mod')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const MOD_MAX_PER_ACTION = 10_000_000; // chan go nham them so 0

function buildModMoneyCommand() {
  const addCommon = (sc, amountHint) =>
    sc
      .addUserOption((o) => o.setName('nguoi').setDescription('Thành viên cần chỉnh xu').setRequired(true))
      .addStringOption((o) => o.setName('so_tien').setDescription(amountHint).setRequired(true))
      .addStringOption((o) =>
        o
          .setName('noi')
          .setDescription('Chỉnh ở Ví tiền mặt hay Ngân hàng (mặc định: Ví)')
          .setRequired(false)
          .addChoices({ name: '👛 Ví tiền mặt (Cash)', value: 'cash' }, { name: '🏦 Ngân hàng (Bank)', value: 'bank' })
      )
      .addStringOption((o) =>
        o.setName('ly_do').setDescription('Lý do (hiện trong nhật ký số dư)').setRequired(false).setMaxLength(100)
      );

  return new SlashCommandBuilder()
    .setName('chinhxu')
    .setDescription('🛡️ [MOD] Cộng / Trừ / Đặt lại Hooti Xu cho thành viên')
    .addSubcommand((sc) =>
      addCommon(sc.setName('cong').setDescription('➕ Cộng xu cho thành viên'), 'Số xu cộng thêm (VD: 5000, 50k, 1m)')
    )
    .addSubcommand((sc) =>
      addCommon(sc.setName('tru').setDescription('➖ Trừ xu của thành viên'), 'Số xu trừ đi (VD: 5000, 50k, all = trừ hết)')
    )
    .addSubcommand((sc) =>
      addCommon(sc.setName('dat').setDescription('✏️ Đặt lại số xu chính xác'), 'Số xu mới (VD: 0, 10000, 100k)')
    );
}

function isServerAdmin(member) {
  return Boolean(member && member.permissions && member.permissions.has && (member.permissions.has('Administrator') || member.permissions.has('ManageGuild')));
}

function isModMember(member) {
  if (!member) return false;
  if (isServerAdmin(member)) return true;
  const isModName = (r) => Boolean(r) && MOD_ROLE_NAMES.includes(String(r.name || '').trim().toLowerCase());
  if (member.roles && member.roles.cache) return member.roles.cache.some(isModName);
  // Member dang API thuan (chua cache): roles la mang ID
  if (Array.isArray(member.roles) && member.guild && member.guild.roles) {
    return member.roles.some((id) => isModName(member.guild.roles.cache.get(id)));
  }
  return false;
}

/** Doc so xu cho mod: 5000 / 5k / 1.5m / 1,000,000 / all (chi dung cho tru). Cho phep 0 khi dat lai. */
function parseModAmount(raw, { allowZero = false, allValue = null } = {}) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[,_\s]/g, '');
  if (!s) return { error: '❌ Hãy nhập số xu!' };
  if (s === 'all' || s === 'het' || s === 'max') {
    if (allValue === null) return { error: '❌ `all` chỉ dùng được khi **trừ** xu.' };
    return { amount: Math.max(0, Math.floor(allValue)) };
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
  const n = Number(numStr);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) {
    return { error: '❌ Số xu không hợp lệ! Ví dụ: `5000`, `50k`, `1m`.' };
  }
  const amount = Math.floor(n * mult);
  if (amount > MOD_MAX_PER_ACTION) {
    return { error: '❌ Mỗi lần chỉnh tối đa **' + store.formatMoney(MOD_MAX_PER_ACTION) + '** (tránh gõ nhầm thêm số 0).' };
  }
  return { amount };
}

async function handleModMoney(interaction) {
  const guild = interaction.guild;
  const mod = interaction.user;
  const member = interaction.member;

  if (!isModMember(member)) {
    return interaction.reply({
      content: '⛔ Chỉ thành viên có role **' + MOD_ROLE_NAMES.join(' / ') + '** (hoặc Admin server) mới dùng được `/chinhxu`.',
      flags: EPHEMERAL_FLAG
    });
  }

  const sub = interaction.options.getSubcommand();
  const target = interaction.options.getUser('nguoi', true);
  const where = interaction.options.getString('noi') || 'cash';
  const reasonText = (interaction.options.getString('ly_do') || '').trim();

  if (target.bot) {
    return interaction.reply({ content: '❌ Không chỉnh xu cho bot được!', flags: EPHEMERAL_FLAG });
  }
  if (target.id === mod.id && !isServerAdmin(member)) {
    return interaction.reply({
      content: '⛔ Mod không tự chỉnh xu cho chính mình — nhờ một mod khác hoặc Admin server nhé!',
      flags: EPHEMERAL_FLAG
    });
  }

  const p = store.getProfile(guild.id, target.id, target.username);
  if (where === 'bank') store.accrueUserInterest(guild.id, p); // chot lai tren so du cu truoc khi chinh

  const field = where === 'bank' ? 'bank' : 'cash';
  const before = Math.max(0, Math.floor(Number(p[field]) || 0));
  const parsed = parseModAmount(interaction.options.getString('so_tien', true), {
    allowZero: sub === 'dat',
    allValue: sub === 'tru' ? before : null
  });
  if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

  let after = before;
  if (sub === 'cong') after = before + parsed.amount;
  else if (sub === 'tru') after = Math.max(0, before - parsed.amount);
  else if (sub === 'dat') after = parsed.amount;

  const delta = after - before;
  if (delta === 0) {
    return interaction.reply({
      content: 'ℹ️ Số dư ' + (field === 'bank' ? 'Ngân hàng' : 'Ví') + ' của <@' + target.id + '> vẫn là **' + store.formatMoney(before) + '**, không có gì thay đổi.',
      flags: EPHEMERAL_FLAG,
      allowedMentions: { parse: [] }
    });
  }

  p[field] = after;
  store.markDirty();

  const actionLabel = sub === 'cong' ? 'cộng' : sub === 'tru' ? 'trừ' : 'đặt lại';
  const placeLabel = field === 'bank' ? 'Ngân hàng 🏦' : 'Ví tiền mặt 👛';
  const logReason = '🛡️ Mod ' + mod.username + ' ' + actionLabel + ' xu' + (reasonText ? ' — ' + reasonText : '');
  store.postBalanceLog(
    interaction.client,
    guild,
    target,
    field === 'cash' ? delta : 0,
    field === 'bank' ? delta : 0,
    logReason,
    p
  );

  const embed = new EmbedBuilder()
    .setColor(delta > 0 ? 0x57f287 : 0xed4245)
    .setTitle('🛡️ Mod điều chỉnh Hooti Xu')
    .setDescription(
      '👮 **Mod:** <@' + mod.id + '>\n' +
        '👤 **Thành viên:** <@' + target.id + '>\n' +
        '📍 **Nơi chỉnh:** ' + placeLabel + '\n' +
        '💱 **Thao tác:** ' + actionLabel + ' **`' + (delta > 0 ? '+' : '-') + store.formatMoney(Math.abs(delta)) + '`**\n' +
        '💼 **Số dư:** `' + store.formatMoney(before) + '` ➜ `' + store.formatMoney(after) + '`' +
        (reasonText ? '\n📝 **Lý do:** ' + reasonText : '')
    )
    .setTimestamp();

  return interaction.reply({ embeds: [embed], allowedMentions: { users: [target.id] } });
}

const CASINO_CMD_NAMES = new Set(['danhbac', 'chinhxu']);

function isCasinoCommand(cmdName) {
  return CASINO_CMD_NAMES.has(cmdName);
}

function isCasinoInteraction(interaction) {
  return Boolean(interaction && typeof interaction.customId === 'string' && interaction.customId.startsWith('casino:'));
}

async function handleSlashCommand(interaction, ctx) {
  const guild = interaction.guild;
  if (!guild) {
    return interaction.reply({ content: '❌ Lệnh Sòng Bạc chỉ dùng được trong server!', flags: EPHEMERAL_FLAG });
  }

  const rawCmd = interaction.commandName;
  const user = interaction.user;

  if (rawCmd === 'chinhxu') {
    return handleModMoney(interaction);
  }

  // Tat ca cac lenh /danhbac <subcommand>
  const cmd = interaction.options.getSubcommand();

  if (cmd === 'vi') {
    const target = interaction.options.getUser('thanh_vien') || user;
    return interaction.reply(buildWalletEmbed(guild, target, target.id === user.id));
  }

  if (cmd === 'topgiau') {
    return interaction.reply({ embeds: [buildTopEmbed(guild)] });
  }

  if (cmd === 'kiemtien') {
    const action = interaction.options.getString('hanh_dong', true);
    return runEconomyAction(interaction, action, false);
  }

  if (cmd === 'bank') {
    const action = interaction.options.getString('hanh_dong', true);
    const rawAmt = interaction.options.getString('so_tien');
    const p = store.getProfile(guild.id, user.id, user.username);

    if (action === 'lai') {
      const { claimed } = store.claimBankInterest(guild.id, p, interaction.client, guild, user, false);
      return interaction.reply(buildBankRatePayload(guild, user, claimed));
    }

    if (!rawAmt) {
      return interaction.reply({
        content: '❌ Hãy nhập `so_tien` muốn gửi/rút (VD: `5000`, `10k`, `50%`, `all`)!',
        flags: EPHEMERAL_FLAG
      });
    }

    const { claimed } = store.claimBankInterest(guild.id, p, interaction.client, guild, user, true);
    const source = action === 'gui' ? p.cash : p.bank;
    const parsed = store.parseBet(rawAmt, source);
    if (parsed.error) {
      return interaction.reply({
        content: parsed.error.replace('Ví tiền mặt của bạn', action === 'gui' ? 'Ví tiền mặt của bạn' : 'Ngân hàng của bạn'),
        flags: EPHEMERAL_FLAG
      });
    }
    const amt = parsed.amount;
    const m = store.getBankMarket(guild.id);
    const bonusNote = claimed > 0 ? '\n📈 *(Đã tự động cộng `+' + store.formatMoney(claimed) + '` tiền lãi vừa sinh vào Bank!)*' : '';
    if (action === 'gui') {
      p.cash -= amt;
      p.bank += amt;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -amt, amt, '🏦 Gửi tiền vào Ngân hàng (lãi ' + m.ratePct.toFixed(2) + '%/ngày)', p);
      return interaction.reply({
        content:
          '🏦 Đã gửi **`' +
          store.formatMoney(amt) +
          '`** vào Ngân hàng an toàn *(đang sinh lãi `' +
          m.ratePct.toFixed(2) +
          '%/ngày`)*!' +
          bonusNote +
          '\n💶 Ví: `' +
          store.formatMoney(p.cash) +
          '` • 🏦 Bank: `' +
          store.formatMoney(p.bank) +
          '`'
      });
    } else {
      p.bank -= amt;
      p.cash += amt;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, amt, -amt, '💸 Rút tiền từ Ngân hàng', p);
      return interaction.reply({
        content:
          '💸 Đã rút **`' +
          store.formatMoney(amt) +
          '`** ra Ví tiền mặt!' +
          bonusNote +
          '\n💶 Ví: `' +
          store.formatMoney(p.cash) +
          '` • 🏦 Bank: `' +
          store.formatMoney(p.bank) +
          '`'
      });
    }
  }

  if (cmd === 'cuop') {
    const target = interaction.options.getUser('muc_tieu', true);
    if (target.bot || target.id === user.id) {
      return interaction.reply({ content: '😅 Không thể tự cướp chính mình hoặc bot nhé bro!', flags: EPHEMERAL_FLAG });
    }
    const thief = store.getProfile(guild.id, user.id, user.username);
    const victim = store.getProfile(guild.id, target.id, target.username);

    const jail = gtaCity.isJailed(thief);
    if (jail.jailed) {
      return interaction.reply({
        content: '🚨 Bạn đang ngồi tù tới <t:' + jail.releaseAtSec + ':R>, dùng `/gta vuotnguc` để ra tù trước khi đi móc túi nhé!',
        flags: EPHEMERAL_FLAG
      });
    }

    const cd = checkCooldown(thief.lastRob, COOLDOWNS.rob);
    if (cd.blocked) {
      return interaction.reply({
        content: '🚔 Cảnh sát đang tuần tra quanh khu vực! Chờ <t:' + cd.readyAt + ':R> rồi đi móc túi tiếp nhé.',
        flags: EPHEMERAL_FLAG
      });
    }
    if (victim.cash < 1000) {
      return interaction.reply({
        content:
          '🥺 Ví tiền mặt của <@' +
          target.id +
          '> còn dưới **1,000 💶** (họ cất hết vào Bank rồi hoặc đang nghèo) — tha cho họ đi bro!',
        flags: EPHEMERAL_FLAG
      });
    }

    const tg = gtaCity.getGta(thief);
    const vg = gtaCity.getGta(victim);
    const now = Date.now();
    thief.lastRob = now;

    // 1. Kiem tra phong thu GTA cua nan nhan: Ve Si -> Cho Becgie -> Khoa chong trom
    if (vg.guardUntil > now) {
      store.markDirty();
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x3498db)
            .setTitle('🛡️ BỊ VỆ SĨ RIÊNG ĐÁ VĂNG!')
            .setDescription(
              '<@' +
                user.id +
                '> vừa mon men lại gần <@' +
                target.id +
                '> thì bị **🛡️ Vệ Sĩ Riêng** đá bay 5 mét — không lấy được 1 xu nào!'
            )
        ]
      });
    }

    if (vg.dogUntil > now) {
      const biteFine = Math.min(thief.cash, 2500);
      thief.cash -= biteFine;
      victim.cash += biteFine;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -biteFine, 0, '🐕 Bị chó Becgie nhà ' + target.username + ' cắn!', thief);
      store.postBalanceLog(interaction.client, guild, target, biteFine, 0, '🐕 Chó Becgie cắn tên trộm ' + user.username, victim);
      const thiefSpoken = spokenNameOf(interaction.member || { user }, null, ctx && ctx.config);
      maybeVoiceHype(guild, 'Ối dồi ôi anh em ơi, ' + thiefSpoken + ' đi ăn trộm bị chó Becgie cắn rách quần kìa!', ctx);
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xed4245)
            .setTitle('🐕 GÂU GÂU! BỊ CHÓ BECGIE CẮN RÁCH QUẦN!')
            .setDescription(
              '<@' +
                user.id +
                '> lẻn vào nhà <@' +
                target.id +
                '> thì bị **🐕 Chó Becgie Giữ Nhà** rượt cắn sấp mặt, đền tiền tiêm phòng **`' +
                store.formatMoney(biteFine) +
                '`**!'
            )
        ]
      });
    }

    if ((vg.items.lock || 0) > 0) {
      vg.items.lock -= 1;
      store.markDirty();
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle('🔒 BỊ KHÓA CHỐNG TRỘM CHẶN ĐỨNG!')
            .setDescription(
              '<@' +
                user.id +
                '> định móc túi <@' +
                target.id +
                '> nhưng đụng ngay **🔒 Khóa Chống Trộm** kêu inh ỏi — phải bỏ chạy tay trắng! *(Khóa đã tiêu hao 1 chiếc)*'
            )
        ]
      });
    }

    // 2. Tinh ty le thanh cong co cong do Cho Den & Sieu xe tau thoat!
    let chance = 0.45;
    let extraPct = 0;
    const usedNotes = [];
    if ((tg.items.lockpick || 0) > 0) {
      tg.items.lockpick -= 1;
      chance += 0.25;
      extraPct += 0.1;
      usedNotes.push('🔓 Dùng **Bộ Bẻ Khóa** (`+25%`)');
    } else if ((tg.items.mask || 0) > 0) {
      tg.items.mask -= 1;
      chance += 0.15;
      usedNotes.push('🎭 Dùng **Mặt Nạ Trùm Đầu** (`+15%`)');
    }
    const veh = gtaCity.getActiveVehicle(thief);
    if (veh) {
      const vBonus = Math.min(0.15, veh.escapeBonus * 0.4);
      chance += vBonus;
      usedNotes.push(veh.name + ' (`+' + Math.round(vBonus * 100) + '%`)');
    }

    const success = Math.random() < Math.min(0.85, chance);
    if (success) {
      const pct = randInt(15, 35) / 100 + extraPct;
      const stolen = Math.max(500, Math.min(victim.cash, Math.floor(victim.cash * pct)));
      victim.cash -= stolen;
      thief.cash += stolen;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, stolen, 0, '🥷 Cướp thành công từ ' + target.username, thief);
      store.postBalanceLog(interaction.client, guild, target, -stolen, 0, '😱 Bị ' + user.username + ' móc ví!', victim);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle('🥷 PHI VỤ MÓC TÚI THÀNH CÔNG!')
            .setDescription(
              '<@' +
                user.id +
                '> đã lẻn sau lưng <@' +
                target.id +
                '> và cuỗm sạch **`' +
                store.formatMoney(stolen) +
                '`**!' +
                (usedNotes.length ? '\n' + usedNotes.join(' • ') : '') +
                '\n*(Nhắc nhẹ <@' +
                target.id +
                '>: gửi Bank bằng `/danhbac bank` hoặc mua 🐕 Chó Becgie tại `/gta shop` nhé!)*'
            )
        ]
      });
    } else {
      // Kiem tra Bom khoi tau thoat
      if ((tg.items.smoke || 0) > 0) {
        tg.items.smoke -= 1;
        store.markDirty();
        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x95a5a6)
              .setTitle('💣 NÉM BOM KHÓI TẨU THOÁT!')
              .setDescription(
                '<@' +
                  user.id +
                  '> móc túi <@' +
                  target.id +
                  '> bị phát hiện nhưng kịp quăng **💣 Bom Khói** chuồn mất dạng — **không mất xu tiền đền nào!**'
              )
          ]
        });
      }

      const fine = Math.min(Math.max(500, Math.floor(thief.cash * 0.25)), 5000);
      const actualFine = Math.min(thief.cash, fine);
      thief.cash -= actualFine;
      victim.cash += actualFine;
      store.markDirty();
      store.postBalanceLog(interaction.client, guild, user, -actualFine, 0, '🚔 Cướp ' + target.username + ' thất bại (Bồi thường)', thief);
      store.postBalanceLog(interaction.client, guild, target, actualFine, 0, '🛡️ Bắt sống tên trộm ' + user.username + ' (Nhận bồi thường)', victim);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xed4245)
            .setTitle('🚔 CƯỚP XỊT — BỊ TÓM TẠI TRẬN!')
            .setDescription(
              '<@' +
                user.id +
                '> định móc túi <@' +
                target.id +
                '> nhưng bị phản đòn sấp mặt, phải đền bù **`' +
                store.formatMoney(actualFine) +
                '`** cho nạn nhân!'
            )
        ]
      });
    }
  }

  if (cmd === 'chuyenxu') {
    const target = interaction.options.getUser('nguoi_nhan', true);
    const rawAmt = interaction.options.getString('so_tien', true);
    if (target.bot || target.id === user.id) {
      return interaction.reply({ content: '❌ Không thể chuyển xu cho chính mình hoặc bot!', flags: EPHEMERAL_FLAG });
    }
    const sender = store.getProfile(guild.id, user.id, user.username);
    const receiver = store.getProfile(guild.id, target.id, target.username);
    const parsed = store.parseBet(rawAmt, sender.cash);
    if (parsed.error) return interaction.reply({ content: parsed.error, flags: EPHEMERAL_FLAG });

    const amt = parsed.amount;
    sender.cash -= amt;
    receiver.cash += amt;
    store.markDirty();
    store.postBalanceLog(interaction.client, guild, user, -amt, 0, '💸 Chuyển xu cho ' + target.username, sender);
    store.postBalanceLog(interaction.client, guild, target, amt, 0, '🎁 Nhận xu từ ' + user.username, receiver);

    return interaction.reply({
      content:
        '💸 <@' +
        user.id +
        '> vừa chuyển khoản **`' +
        store.formatMoney(amt) +
        '`** cho <@' +
        target.id +
        '>!'
    });
  }

  // 11 tro choi + sanh nam truc tiep trong /danhbac <subcommand>
  if (cmd === 'sanh') {
    return interaction.reply(buildLobbyPayload(guild.id));
  }
  if (cmd === 'taixiu') {
    return playTaiXiu(interaction, interaction.options.getString('cuoc', true), interaction.options.getString('cua', true), ctx);
  }
  if (cmd === 'baucua') {
    return playBauCua(interaction, interaction.options.getString('cuoc', true), interaction.options.getString('linh_vat', true), ctx);
  }
  if (cmd === 'xidach') {
    return startXiDach(interaction, interaction.options.getString('cuoc', true));
  }
  if (cmd === 'domin') {
    return startMines(interaction, interaction.options.getString('cuoc', true), interaction.options.getInteger('so_bom'));
  }
  if (cmd === 'baccarat') {
    return playBaccarat(interaction, interaction.options.getString('cuoc', true), interaction.options.getString('cua', true));
  }
  if (cmd === 'nohu') {
    return playSlot(interaction, interaction.options.getString('cuoc', true), ctx);
  }
  if (cmd === 'coinflip') {
    return playCoinflip(interaction, interaction.options.getString('cuoc', true), interaction.options.getString('mat', true));
  }
  if (cmd === 'roulette') {
    return playRoulette(interaction, interaction.options.getString('cuoc', true), interaction.options.getString('cua', true));
  }
  if (cmd === 'coquay') {
    return startRussian(interaction, interaction.options.getString('cuoc', true));
  }
  if (cmd === 'veso') {
    return playVeSo(interaction, interaction.options.getString('cuoc', true), interaction.options.getInteger('so'), ctx);
  }
  if (cmd === 'solo') {
    return startSolo(interaction, interaction.options.getUser('doi_thu', true), interaction.options.getString('cuoc', true));
  }
}

// ============================================================================
// BUTTON & MODAL INTERACTION HANDLER
// ============================================================================

async function handleInteraction(interaction, ctx) {
  const cid = interaction.customId;
  const guild = interaction.guild;
  const user = interaction.user;

  try {
    // 1. LOBBY QUICK ECONOMY BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:lobby:')) {
      const act = cid.slice('casino:lobby:'.length);
      if (act === 'daily' || act === 'work' || act === 'crime') {
        return runEconomyAction(interaction, act, true);
      }
      if (act === 'pandora') {
        return runEconomyAction(interaction, 'hop', false);
      }
      if (act === 'wallet') {
        const payload = buildWalletEmbed(guild, user, true);
        return interaction.reply({ ...payload, flags: EPHEMERAL_FLAG });
      }
      if (act === 'top') {
        return interaction.reply({ embeds: [buildTopEmbed(guild)], flags: EPHEMERAL_FLAG });
      }
      return;
    }

    // 2. QUICK BANK BUTTONS ON WALLET
    if (interaction.isButton() && cid.startsWith('casino:quickbank:')) {
      const act = cid.slice('casino:quickbank:'.length);
      const p = store.getProfile(guild.id, user.id, user.username);
      if (act === 'claimint') {
        const { claimed } = store.claimBankInterest(guild.id, p, interaction.client, guild, user, false);
        const payload = buildBankRatePayload(guild, user, claimed);
        return interaction.reply({ ...payload, flags: EPHEMERAL_FLAG });
      }
      if (act === 'depall') {
        store.claimBankInterest(guild.id, p, interaction.client, guild, user, true);
        if (p.cash < 100) {
          return interaction.reply({ content: '😅 Ví tiền mặt không còn đủ xu để gửi!', flags: EPHEMERAL_FLAG });
        }
        const amt = Math.floor(p.cash);
        const m = store.getBankMarket(guild.id);
        p.cash -= amt;
        p.bank += amt;
        store.markDirty();
        store.postBalanceLog(interaction.client, guild, user, -amt, amt, '🏦 Gửi toàn bộ vào Ngân hàng (lãi ' + m.ratePct.toFixed(2) + '%/ngày)', p);
        return interaction.reply({
          content:
            '🏦 Đã gửi toàn bộ **`' +
            store.formatMoney(amt) +
            '`** vào Ngân hàng an toàn *(đang sinh lãi `' +
            m.ratePct.toFixed(2) +
            '%/ngày`)*!',
          flags: EPHEMERAL_FLAG
        });
      }
      if (act === 'withall') {
        store.claimBankInterest(guild.id, p, interaction.client, guild, user, true);
        if (p.bank < 100) {
          return interaction.reply({ content: '😅 Ngân hàng hiện không còn xu để rút!', flags: EPHEMERAL_FLAG });
        }
        const amt = Math.floor(p.bank);
        p.bank -= amt;
        p.cash += amt;
        store.markDirty();
        store.postBalanceLog(interaction.client, guild, user, amt, -amt, '💸 Rút toàn bộ từ Ngân hàng', p);
        return interaction.reply({
          content: '💸 Đã rút toàn bộ **`' + store.formatMoney(amt) + '`** ra Ví tiền mặt!',
          flags: EPHEMERAL_FLAG
        });
      }
      return;
    }

    // 3. OPEN GAME MODAL FROM LOBBY PANEL
    if (interaction.isButton() && cid.startsWith('casino:open:')) {
      const gameKey = cid.slice('casino:open:'.length);
      const modalCfg = {
        taixiu: { title: '🎲 Chơi Tài Xỉu', optLabel: 'Cửa đặt (tai / xiu / chan / le / bao)', optDef: 'tai' },
        baucua: { title: '🦀 Chơi Bầu Cua', optLabel: 'Linh vật (bau / cua / tom / ca / ga / nai)', optDef: 'cua' },
        xidach: { title: '🃏 Chơi Xì Dách 21', optLabel: null },
        domin: { title: '💣 Chơi Dò Mìn 3×3', optLabel: 'Số bom ẩn (1 đến 5)', optDef: '3' },
        nohu: { title: '🎰 Quay Nổ Hũ Jackpot', optLabel: null },
        baccarat: { title: '🎴 Chơi Baccarat', optLabel: 'Cửa đặt (cai / con / hoa)', optDef: 'con' },
        coinflip: { title: '🪙 Tung Đồng Xu', optLabel: 'Chọn mặt (ngua / sap)', optDef: 'ngua' },
        roulette: { title: '🎡 Chơi Roulette', optLabel: 'Cửa đặt (do / den / chan / le / zero)', optDef: 'do' },
        coquay: { title: '🔫 Chơi Cò Quay Nga', optLabel: null }
      };
      const cfg = modalCfg[gameKey];
      if (!cfg) return;

      const modal = new ModalBuilder().setCustomId('casino:modal:' + gameKey).setTitle(cfg.title);
      const betInput = new TextInputBuilder()
        .setCustomId('bet_input')
        .setLabel('Số Hooti Xu cược (VD: 1000, 5k, 50%, all)')
        .setValue('1000')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(betInput));

      if (cfg.optLabel) {
        const optInput = new TextInputBuilder()
          .setCustomId('opt_input')
          .setLabel(cfg.optLabel)
          .setValue(cfg.optDef)
          .setStyle(TextInputStyle.Short)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(optInput));
      }
      return interaction.showModal(modal);
    }

    // 4. MODAL SUBMIT FROM LOBBY
    if (interaction.isModalSubmit() && cid.startsWith('casino:modal:')) {
      const gameKey = cid.slice('casino:modal:'.length);
      const rawBet = interaction.fields.getTextInputValue('bet_input').trim();
      let rawOpt = '';
      try {
        rawOpt = interaction.fields.getTextInputValue('opt_input').trim();
      } catch (_) {}

      if (gameKey === 'taixiu') return playTaiXiu(interaction, rawBet, rawOpt, ctx);
      if (gameKey === 'baucua') return playBauCua(interaction, rawBet, rawOpt, ctx);
      if (gameKey === 'xidach') return startXiDach(interaction, rawBet);
      if (gameKey === 'domin') return startMines(interaction, rawBet, Number(rawOpt) || 3);
      if (gameKey === 'nohu') return playSlot(interaction, rawBet, ctx);
      if (gameKey === 'baccarat') return playBaccarat(interaction, rawBet, rawOpt);
      if (gameKey === 'coinflip') return playCoinflip(interaction, rawBet, rawOpt);
      if (gameKey === 'roulette') return playRoulette(interaction, rawBet, rawOpt);
      if (gameKey === 'coquay') return startRussian(interaction, rawBet);
      return;
    }

    // 5. REPLAY / x2 BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:re:')) {
      const parts = cid.split(':'); // casino:re:<game>:<opt>:<bet>
      const gameKey = parts[2];
      const opt = parts[3];
      const bet = parts[4];
      if (gameKey === 'taixiu') return playTaiXiu(interaction, bet, opt, ctx);
      if (gameKey === 'baucua') return playBauCua(interaction, bet, opt, ctx);
      if (gameKey === 'xidach') return startXiDach(interaction, bet);
      if (gameKey === 'domin') return startMines(interaction, bet, Number(opt) || 3);
      if (gameKey === 'baccarat') return playBaccarat(interaction, bet, opt);
      if (gameKey === 'nohu') return playSlot(interaction, bet, ctx);
      if (gameKey === 'coinflip') return playCoinflip(interaction, bet, opt);
      if (gameKey === 'roulette') return playRoulette(interaction, bet, opt);
      if (gameKey === 'coquay') return startRussian(interaction, bet);
      if (gameKey === 'veso') return playVeSo(interaction, bet, null, ctx);
      return;
    }

    // 6. BLACKJACK BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:bj:')) {
      const [, , act, gameId] = cid.split(':');
      const game = bjGames.get(gameId);
      if (!game || game.finished) {
        return interaction.reply({ content: '⏳ Ván Xì Dách này đã kết thúc rồi!', flags: EPHEMERAL_FLAG });
      }
      if (game.userId !== user.id) {
        return interaction.reply({ content: '🚫 Đây là bàn bài của <@' + game.userId + '>, hãy mở bàn riêng nhé!', flags: EPHEMERAL_FLAG });
      }

      if (act === 'hit') {
        game.player.push(game.deck.pop());
        const sc = scoreHand(game.player);
        if (sc >= 21 || game.player.length >= 5) {
          return interaction.update(settleBj(game, interaction.client, guild, user));
        }
        return interaction.update(renderBjMessage(game, '🃏 Đã rút thêm 1 lá — rút tiếp hay dằn bài?'));
      }

      if (act === 'stand') {
        return interaction.update(settleBj(game, interaction.client, guild, user));
      }

      if (act === 'double') {
        const p = store.getProfile(guild.id, user.id, user.username);
        if (p.cash < game.bet) {
          return interaction.reply({
            content: '💸 Ví bạn không đủ thêm `' + store.formatMoney(game.bet) + '` để Gấp đôi!',
            flags: EPHEMERAL_FLAG
          });
        }
        p.cash -= game.bet;
        game.bet *= 2;
        store.markDirty();
        game.player.push(game.deck.pop());
        return interaction.update(settleBj(game, interaction.client, guild, user));
      }
      return;
    }

    // 7. MINES 3x3 BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:mines:')) {
      const parts = cid.split(':');
      const act = parts[2];
      const gameId = parts[3];
      const game = minesGames.get(gameId);
      if (!game || game.finished) {
        return interaction.reply({ content: '⏳ Ván Dò Mìn này đã kết thúc rồi!', flags: EPHEMERAL_FLAG });
      }
      if (game.userId !== user.id) {
        return interaction.reply({ content: '🚫 Đây là bàn Dò Mìn của <@' + game.userId + '>!', flags: EPHEMERAL_FLAG });
      }

      const p = store.getProfile(guild.id, user.id, user.username);

      if (act === 'cashout') {
        if (game.revealed.size === 0) {
          return interaction.reply({ content: '❌ Mở ít nhất 1 ô trước khi Cash Out nhé!', flags: EPHEMERAL_FLAG });
        }
        game.finished = true;
        minesGames.delete(game.id);
        const mult = calcMinesMultiplier(game.revealed.size, game.bombs);
        const payout = Math.floor(game.bet * mult);
        const net = payout - game.bet;
        p.cash += payout;
        p.gamesPlayed += 1;
        p.totalWon += Math.max(0, net);
        store.markDirty();
        store.postBalanceLog(interaction.client, guild, user, net, 0, '💣 Dò Mìn Cash Out (' + mult.toFixed(2) + 'x)', p);
        return interaction.update(
          renderMinesMessage(
            game,
            '💰 **CASH OUT THÀNH CÔNG (' +
              mult.toFixed(2) +
              'x)!** Rút gọn **`' +
              store.formatMoney(payout) +
              '`** *(lãi `+' +
              store.formatMoney(net) +
              '`)*!\n💶 Ví hiện tại: `' +
              store.formatMoney(p.cash) +
              '`',
            0x57f287
          )
        );
      }

      if (act === 'tile') {
        const idx = Number(parts[4]);
        if (game.revealed.has(idx)) return interaction.deferUpdate();

        if (game.bombSet.has(idx)) {
          game.finished = true;
          game.explodedIdx = idx;
          minesGames.delete(game.id);
          p.gamesPlayed += 1;
          p.totalLost += game.bet;
          store.markDirty();
          store.postBalanceLog(interaction.client, guild, user, -game.bet, 0, '💥 Dò Mìn dẫm bom!', p);
          return interaction.update(
            renderMinesMessage(
              game,
              '💥 **BÙM!! DẪM TRÚNG BOM RỒI!** Mất sạch **`-' +
                store.formatMoney(game.bet) +
                '`**!\n💶 Ví còn lại: `' +
                store.formatMoney(p.cash) +
                '`',
              0xed4245
            )
          );
        }

        game.revealed.add(idx);
        // Neu da mo het tat ca o an toan -> Auto Cash Out!
        if (game.revealed.size >= 9 - game.bombs) {
          game.finished = true;
          minesGames.delete(game.id);
          const mult = calcMinesMultiplier(game.revealed.size, game.bombs);
          const payout = Math.floor(game.bet * mult);
          const net = payout - game.bet;
          p.cash += payout;
          p.gamesPlayed += 1;
          p.totalWon += net;
          store.markDirty();
          store.postBalanceLog(interaction.client, guild, user, net, 0, '💎 Dò Mìn FULL CLEAR (' + mult.toFixed(2) + 'x)!', p);
          return interaction.update(
            renderMinesMessage(
              game,
              '🎆 **PHÁ ĐẢO TOÀN BẢNG (' +
                mult.toFixed(2) +
                'x)!** Hốt trọn **`' +
                store.formatMoney(payout) +
                '`**!\n💶 Ví hiện tại: `' +
                store.formatMoney(p.cash) +
                '`',
              0xf1c40f
            )
          );
        }

        return interaction.update(renderMinesMessage(game, '💎 **AN TOÀN!** Mở tiếp hay bấm **💰 Cash Out** bảo toàn tiền thưởng?'));
      }
      return;
    }

    // 8. RUSSIAN ROULETTE BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:rr:')) {
      const [, , act, gameId] = cid.split(':');
      const game = russianGames.get(gameId);
      if (!game || game.finished) {
        return interaction.reply({ content: '⏳ Ván Cò Quay Nga này đã kết thúc!', flags: EPHEMERAL_FLAG });
      }
      if (game.userId !== user.id) {
        return interaction.reply({ content: '🚫 Đây là lượt của <@' + game.userId + '>!', flags: EPHEMERAL_FLAG });
      }
      const p = store.getProfile(guild.id, user.id, user.username);

      if (act === 'cashout') {
        game.finished = true;
        russianGames.delete(game.id);
        const mult = RR_MULTS[game.pulls] || 1;
        const payout = Math.floor(game.bet * mult);
        const net = payout - game.bet;
        p.cash += payout;
        p.gamesPlayed += 1;
        p.totalWon += Math.max(0, net);
        store.markDirty();
        store.postBalanceLog(interaction.client, guild, user, net, 0, '🔫 Cò Quay Nga rút lui an toàn (' + mult.toFixed(2) + 'x)', p);
        return interaction.update(
          renderRussianMessage(
            game,
            '😎 **QUÁ TỈNH TÁO!** Dừng đúng lúc nhận **`' +
              store.formatMoney(payout) +
              '`** *(lãi `+' +
              store.formatMoney(net) +
              '`)*!\n💶 Ví hiện tại: `' +
              store.formatMoney(p.cash) +
              '`',
            0x57f287
          )
        );
      }

      if (act === 'pull') {
        if (game.pulls === game.bulletPos) {
          game.finished = true;
          russianGames.delete(game.id);
          p.gamesPlayed += 1;
          p.totalLost += game.bet;
          store.markDirty();
          store.postBalanceLog(interaction.client, guild, user, -game.bet, 0, '💥 Cò Quay Nga trúng đạn!', p);
          return interaction.update(
            renderRussianMessage(
              game,
              '💥 **ĐOÀNG!! TRÚNG ĐẠN NGAY PHÁT THỨ ' +
                (game.pulls + 1) +
                '!** Mất **`-' +
                store.formatMoney(game.bet) +
                '`**!\n💶 Ví còn lại: `' +
                store.formatMoney(p.cash) +
                '`',
              0xed4245
            )
          );
        }

        game.pulls += 1;
        if (game.pulls >= 5) {
          game.finished = true;
          russianGames.delete(game.id);
          const mult = RR_MULTS[5];
          const payout = Math.floor(game.bet * mult);
          const net = payout - game.bet;
          p.cash += payout;
          p.gamesPlayed += 1;
          p.totalWon += net;
          store.markDirty();
          store.postBalanceLog(interaction.client, guild, user, net, 0, '🔫 Cò Quay Nga sống sót 5/5 (x5.5)!', p);
          return interaction.update(
            renderRussianMessage(
              game,
              '👑 **THẦN CHẾT CHÀO THUA! SỐNG SÓT 5/5 PHÁT (x5.5)!** Hốt trọn **`' +
                store.formatMoney(payout) +
                '`**!\n💶 Ví hiện tại: `' +
                store.formatMoney(p.cash) +
                '`',
              0xf1c40f
            )
          );
        }

        return interaction.update(
          renderRussianMessage(game, '💨 *Tách!* Không có đạn — tim đập chân run chưa?! Bóp tiếp hay dừng ăn tiền?')
        );
      }
      return;
    }

    // 9. SOLO 1v1 BUTTONS
    if (interaction.isButton() && cid.startsWith('casino:solo:')) {
      const [, , act, chId] = cid.split(':');
      const ch = soloGames.get(chId);
      if (!ch || ch.finished) {
        return interaction.reply({ content: '⏳ Kèo thách đấu này đã kết thúc rồi!', flags: EPHEMERAL_FLAG });
      }
      if (Date.now() > ch.expiresAt) {
        ch.finished = true;
        soloGames.delete(chId);
        return interaction.update({ content: '⌛ Kèo thách đấu đã hết hạn!', components: [] });
      }
      if (user.id !== ch.targetId) {
        return interaction.reply({ content: '🚫 Chỉ đối thủ <@' + ch.targetId + '> mới bấm được nút này!', flags: EPHEMERAL_FLAG });
      }

      ch.finished = true;
      soloGames.delete(chId);

      if (act === 'decline') {
        return interaction.update({
          embeds: [
            new EmbedBuilder()
              .setColor(0x95a5a6)
              .setTitle('🏃 ĐỐI THỦ BỎ CHẠY!')
              .setDescription('<@' + ch.targetId + '> đã từ chối kèo solo `' + store.formatMoney(ch.bet) + '` của <@' + ch.challengerId + '>!')
          ],
          components: []
        });
      }

      const p1 = store.getProfile(guild.id, ch.challengerId, ch.challengerName);
      const p2 = store.getProfile(guild.id, ch.targetId, ch.targetName);
      if (p1.cash < ch.bet || p2.cash < ch.bet) {
        return interaction.update({
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setDescription('❌ Một trong hai bên không còn đủ `' + store.formatMoney(ch.bet) + '` tiền mặt để vào kèo!')
          ],
          components: []
        });
      }

      const a1 = randInt(1, 6), a2 = randInt(1, 6);
      const b1 = randInt(1, 6), b2 = randInt(1, 6);
      const sum1 = a1 + a2;
      const sum2 = b1 + b2;

      let resText = '';
      let color = 0x95a5a6;
      if (sum1 > sum2) {
        p1.cash += ch.bet;
        p2.cash -= ch.bet;
        p1.totalWon += ch.bet;
        p2.totalLost += ch.bet;
        color = 0x57f287;
        resText = '🏆 **<@' + ch.challengerId + '> THẮNG ÁP ĐẢO!** Hốt gọn **`+' + store.formatMoney(ch.bet) + '`** từ <@' + ch.targetId + '>!';
        store.postBalanceLog(interaction.client, guild, { id: ch.challengerId, username: ch.challengerName }, ch.bet, 0, '⚔️ Thắng Solo 1v1 trước ' + ch.targetName, p1);
        store.postBalanceLog(interaction.client, guild, user, -ch.bet, 0, '⚔️ Thua Solo 1v1 trước ' + ch.challengerName, p2);
      } else if (sum2 > sum1) {
        p2.cash += ch.bet;
        p1.cash -= ch.bet;
        p2.totalWon += ch.bet;
        p1.totalLost += ch.bet;
        color = 0x57f287;
        resText = '🏆 **<@' + ch.targetId + '> LẬT KÈO THẮNG!** Hốt gọn **`+' + store.formatMoney(ch.bet) + '`** từ <@' + ch.challengerId + '>!';
        store.postBalanceLog(interaction.client, guild, user, ch.bet, 0, '⚔️ Thắng Solo 1v1 trước ' + ch.challengerName, p2);
        store.postBalanceLog(interaction.client, guild, { id: ch.challengerId, username: ch.challengerName }, -ch.bet, 0, '⚔️ Thua Solo 1v1 trước ' + ch.targetName, p1);
      } else {
        resText = '🤝 **HÒA NHAU (' + sum1 + ' vs ' + sum2 + ')!** Ai về nhà nấy, không ai mất xu nào!';
      }
      p1.gamesPlayed += 1;
      p2.gamesPlayed += 1;
      store.markDirty();

      return interaction.update({
        embeds: [
          new EmbedBuilder()
            .setColor(color)
            .setTitle('⚔️ KẾT QUẢ SOLO 1v1')
            .setDescription(
              '<@' +
                ch.challengerId +
                '>: ' +
                DICE_EMOJI[a1] +
                ' ' +
                DICE_EMOJI[a2] +
                ' → **`' +
                sum1 +
                ' điểm`**\n' +
                '<@' +
                ch.targetId +
                '>: ' +
                DICE_EMOJI[b1] +
                ' ' +
                DICE_EMOJI[b2] +
                ' → **`' +
                sum2 +
                ' điểm`**\n\n' +
                resText
            )
        ],
        components: []
      });
    }
  } catch (err) {
    console.error('[casino] Loi xu ly tuong tac:', err && err.message ? err.message : err);
    try {
      const msg = '⚠️ Có lỗi nhỏ ở bàn chơi, bạn thử bấm lại nhé!';
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: msg, flags: EPHEMERAL_FLAG });
      } else {
        await interaction.reply({ content: msg, flags: EPHEMERAL_FLAG });
      }
    } catch (_) {}
  }
}

module.exports = {
  buildCasinoCommands,
  buildLobbyPayload,
  ensureLobbyInChannel,
  isCasinoCommand,
  isCasinoInteraction,
  handleSlashCommand,
  handleInteraction
};
