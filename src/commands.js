'use strict';

/**
 * 7 lenh Slash tuong tac truc tiep trong voice & chat + ghi log ai vua dung lenh vao #thong-bao-notipeople:
 *  - /say <noi_dung> [giong]     : Doc len trong phong voice (mac dinh: Nam mien Bac chuan VN)
 *  - /quay [ly_do]               : Vong quay may man (Wheel of Names that co pop-up & phao giay)
 *  - /khia <thanh_vien>          : Tha cau ca khia ngau nhien va doc to trong voice
 *  - /sound <hieu_ung>           : Soundboard 15 hieu ung (MyInstants + custom clips)
 *  - /topvoice                   : Bang xep hang "Nghien Voice" hang tuan
 *  - /tod [che_do] [thanh_vien]  : Truth or Dare 18+ bua bua (co nut bam choi lien tuc + doc voice)
 *  - /topic [the_loai]           : Random Topic (18-24) + Vote 2 phe truc tiep (Debate) + Ghe Nong 60s phat Dare + Thread 24h!
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags
} = require('discord.js');
const { spokenNameOf, nameOf, pickRandomAction } = require('./voiceLogic');
const { resolveNotifyChannel } = require('./notify');
const { SOUNDS, getSoundBuffer } = require('./soundboard');
const voiceStats = require('./voiceStats');
const wheelWeb = require('./wheelWeb');
const truthOrDare = require('./truthOrDare');
const randomTopic = require('./randomTopic');
const roomPanel = require('./roomPanel');
const casino = require('./casino');
const gtaCity = require('./gtaCity');
const messageAudit = require('./messageAudit');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;

const topicPolls = new Map();
const hotSeats = new Map();
const MAX_ACTIVE_STATES = 100;

function trimMap(map) {
  while (map.size > MAX_ACTIVE_STATES) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

const ROAST_TEMPLATES = [
  'Hí anh em, {name} ơi hôm nay trông hơi lạ, hình như mới đi {action} về đúng không?',
  'Cảnh báo toàn phòng: {name} đang có dấu hiệu tấu hài cực mạnh!',
  '{name} chơi game thì ít mà {action} thì nhiều, anh em xác nhận giúp nhé!',
  'Đề nghị {name} bớt bốc phét lại, cả phòng nghe muốn thủng màng nhĩ rồi!',
  '{name} là minh chứng sống cho câu nói: đã gánh không nổi lại còn hay {action}!',
  'Ủa {name}, hôm nay chưa kịp {action} hay sao mà mặt căng thế?',
  '{name} lên voice cho vui chứ thực ra vào đây chỉ để hóng chuyện đúng không?',
  'Thông báo khẩn: {name} vừa được vinh danh giải nhất bộ môn {action} cấp server!',
  '{name} nói ít thôi, để anh em còn tập trung gánh {name} nào!',
  'Cả phòng cho một tràng pháo tay cho {name}, người gánh tạ uy tín nhất Hooti Fruitti!',
  '{name} ơi, mic thì rõ mà đánh thì như vừa ngủ dậy thế?',
  'Xin giới thiệu {name}, chuyên gia {action} và ngủ quên trên phím số một server!'
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Ghi log ai vua su dung lenh / nut bot vao kenh #thong-bao-notipeople (chay ngam, khong ping, 0ms tre).
 */
function logBotActivity(interaction, detailText, ctx) {
  const guild = interaction && interaction.guild;
  if (!guild || !ctx || !ctx.config) return;

  const actorMember = interaction.member || { user: interaction.user };
  const actorSpoken = spokenNameOf(actorMember, null, ctx.config);
  const actorId = interaction.user && interaction.user.id;
  const where = interaction.channelId ? ' tại <#' + interaction.channelId + '>' : '';

  const line =
    '🛠️ **' +
    actorSpoken +
    '**' +
    (actorId ? ' (<@' + actorId + '>)' : '') +
    ' ' +
    detailText +
    where;

  resolveNotifyChannel(guild, ctx.config)
    .then((notifyCh) => {
      if (!notifyCh) return;
      return notifyCh.send({
        content: line,
        allowedMentions: { parse: [] }
      });
    })
    .catch((err) => {
      console.warn('[log] Khong gui duoc log lenh bot:', err && err.message ? err.message : err);
    });
}

function buildCommandsJson() {
  const soundChoices = Object.entries(SOUNDS).map(([value, info]) => ({
    name: info.label,
    value
  }));

  return [
    // 1. /voice — Gom toan bo lenh Voice & Phong Voice
    new SlashCommandBuilder()
      .setName('voice')
      .setDescription('🎙️ Voice & Phòng Voice: Đọc lén TTS, Soundboard, Khịa, Top Voice & Bảng chỉnh room')
      .addSubcommand((sc) =>
        sc
          .setName('say')
          .setDescription('🤫 Đọc lén một câu bất kỳ trong phòng voice (ẩn người gõ)')
          .addStringOption((opt) =>
            opt
              .setName('noi_dung')
              .setDescription('Câu bạn muốn bot đọc to trong phòng voice')
              .setRequired(true)
              .setMaxLength(220)
          )
          .addStringOption((opt) =>
            opt
              .setName('giong')
              .setDescription('Chọn giọng đọc (mặc định: Nam miền Bắc chuẩn VN)')
              .setRequired(false)
              .addChoices(
                { name: '👨 Nam miền Bắc chuẩn VN (mặc định)', value: 'nam_vn' },
                { name: '👩 Nữ miền Bắc chuẩn VN', value: 'nu_vn' },
                { name: '🤖 Chị Google kinh điển', value: 'google' },
                { name: '🌎 Song ngữ Anh - Việt', value: 'anh_viet' }
              )
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('sound')
          .setDescription('🔊 Soundboard 15 hiệu ứng meme phát tức thì vào phòng voice')
          .addStringOption((opt) =>
            opt
              .setName('hieu_ung')
              .setDescription('Chọn hiệu ứng âm thanh')
              .setRequired(true)
              .addChoices(...soundChoices)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('khia')
          .setDescription('😏 Cà khịa ngẫu nhiên một thành viên và đọc to trong phòng voice')
          .addUserOption((opt) =>
            opt
              .setName('thanh_vien')
              .setDescription('Chọn nạn nhân cần cà khịa')
              .setRequired(true)
          )
      )
      .addSubcommand((sc) =>
        sc.setName('top').setDescription('🏆 Xem bảng xếp hạng "Chúa tể cắm rễ" Nghiện Voice tuần này')
      )
      .addSubcommand((sc) =>
        sc.setName('panel').setDescription('⚙️ Đăng hoặc làm mới bảng điều khiển 15 nút chỉnh phòng Voice')
      ),

    // 2. /game — Gom toan bo Party Mini-Games (Quay, Truth or Dare, Random Topic)
    new SlashCommandBuilder()
      .setName('game')
      .setDescription('🎮 Trò chơi hội nhóm: Vòng quay nhân phẩm, Truth or Dare 18+ & Random Topic')
      .addSubcommand((sc) =>
        sc
          .setName('quay')
          .setDescription('🎡 Vòng quay may mắn (Wheel of Names) chọn ngẫu nhiên 1 người trong voice')
          .addStringOption((opt) =>
            opt
              .setName('ly_do')
              .setDescription('Lý do quay (vd: ai bao trà sữa, ai gánh team ván này)')
              .setRequired(false)
              .setMaxLength(120)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('tod')
          .setDescription('🌶️ Truth or Dare 18+ bựa bựa (đọc to trong voice + nút chơi tiếp)')
          .addStringOption((opt) =>
            opt
              .setName('che_do')
              .setDescription('Chọn Truth, Dare hoặc Ngẫu nhiên')
              .setRequired(false)
              .addChoices(
                { name: '🎲 Ngẫu nhiên (Truth hoặc Dare)', value: 'random' },
                { name: '🌶️ TRUTH (Thật lòng 18+ bựa)', value: 'truth' },
                { name: '🔥 DARE (Thử thách bựa)', value: 'dare' }
              )
          )
          .addUserOption((opt) =>
            opt
              .setName('thanh_vien')
              .setDescription('Chọn người chơi (bỏ trống = bot chọn ngẫu nhiên trong phòng voice)')
              .setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('topic')
          .setDescription('🗣️ Random Topic (18–24 tuổi): Chủ đề + Vote 2 phe + Ghế Nóng 60s')
          .addStringOption((opt) =>
            opt
              .setName('the_loai')
              .setDescription('Chọn thể loại chủ đề (mặc định: Ngẫu nhiên cả 18+ và thường)')
              .setRequired(false)
              .addChoices(
                { name: '🎲 Ngẫu nhiên (Cả 18+ & thường)', value: 'random' },
                { name: '💬 Đời sống & Gen Z (18–24)', value: 'life' },
                { name: '💘 Tình yêu, Crush & Red Flag', value: 'love' },
                { name: '🌶️ 18+ Táo bạo & Thẳng thắn', value: 'nsfw18' },
                { name: '🌙 Deep Talk đêm khuya', value: 'deep' },
                { name: '🔥 Tranh luận 2 phe (có Vote trực tiếp)', value: 'debate' }
              )
          )
          .addBooleanOption((opt) =>
            opt
              .setName('doc_voice')
              .setDescription('Đọc to chủ đề vào phòng voice? (mặc định: Có)')
              .setRequired(false)
          )
      ),

    // 3–4. /danhbac + /chinhxu (Mod)
    ...casino.buildCasinoCommands(),
    // 5. /gta (HOOTI CITY — GTA 6 Mode)
    ...gtaCity.buildGtaCommands(),
    // 6. /checkxoa
    ...messageAudit.buildAuditCommands()
  ].map((cmd) => cmd.toJSON());
}

async function registerCommands(client) {
  const payload = buildCommandsJson();
  for (const guild of client.guilds.cache.values()) {
    try {
      await guild.commands.set(payload);
      console.log('[slash] Da dang ky ' + payload.length + ' lenh slash tai server: ' + guild.name);
    } catch (err) {
      console.error(
        '[slash] Khong dang ky duoc lenh slash tai ' + guild.name + ':',
        err && err.message ? err.message : err
      );
    }
  }
}

function findTargetVoiceChannel(interaction) {
  const member = interaction.member;
  if (member && member.voice && member.voice.channel) {
    return member.voice.channel;
  }
  const guild = interaction.guild;
  if (!guild) return null;
  for (const ch of guild.channels.cache.values()) {
    if (!ch || typeof ch.isVoiceBased !== 'function' || !ch.isVoiceBased()) continue;
    if (guild.afkChannelId && ch.id === guild.afkChannelId) continue;
    const humans = ch.members ? ch.members.filter((m) => m && m.user && !m.user.bot).size : 0;
    if (humans > 0) return ch;
  }
  return null;
}

function renderRouletteStrip(names, highlightIdx) {
  const n = names.length;
  if (n === 1) return '🎯 **▸ ' + names[0] + ' ◂**';
  const prev = names[(highlightIdx - 1 + n) % n];
  const cur = names[highlightIdx % n];
  const next = names[(highlightIdx + 1) % n];
  return '▫️ ' + prev + '\n🎯 **▸ ' + cur + ' ◂**\n▫️ ' + next;
}

function buildVoteBar(countA, countB) {
  const total = countA + countB;
  if (total === 0) {
    return '⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜\n*(Chưa có ai vote — bấm nút 🅰️ hoặc 🅱️ bên dưới!)*';
  }
  const pctA = Math.round((countA / total) * 100);
  const pctB = 100 - pctA;
  const blocksA = Math.round((countA / total) * 10);
  const blocksB = 10 - blocksA;
  const bar = '🟦'.repeat(blocksA) + '🟧'.repeat(blocksB);
  return bar + '\n🅰️ **' + pctA + '%** (' + countA + ' phiếu)  •  🅱️ **' + pctB + '%** (' + countB + ' phiếu)';
}

function buildTopicPayload(topic, requestedCategory, pollState) {
  const followUpBlock = (topic.followUps || [])
    .map((q, i) => (i === 0 ? '🔹 ' : '🔸 ') + q)
    .join('\n');

  const isDebate = topic.category === 'debate' && topic.optionA && topic.optionB;
  const countA = pollState ? pollState.votesA.size : 0;
  const countB = pollState ? pollState.votesB.size : 0;

  let desc =
    '> **' +
    topic.question +
    '**\n\n' +
    '**Gợi ý xoáy sâu (đỡ bị tịt ngòi):**\n' +
    followUpBlock;

  if (isDebate) {
    desc +=
      '\n\n**📊 Bình chọn 2 phe trực tiếp:**\n' +
      '🅰️ **' +
      topic.optionA +
      '**  vs  🅱️ **' +
      topic.optionB +
      '**\n' +
      buildVoteBar(countA, countB);
  }

  const embed = new EmbedBuilder()
    .setColor(topic.meta.color)
    .setAuthor({ name: 'RANDOM TOPIC • ' + topic.meta.badge + ' (18–24 TUỔI)' })
    .setTitle('🗣️ ' + topic.title)
    .setDescription(desc)
    .setFooter({
      text: isDebate
        ? 'NotiPeople • Vote 2 phe trực tiếp, bấm Ghế Nóng 60s hoặc Mở Thread 24h!'
        : 'NotiPeople Random Topic • Đổi chủ đề, bật Ghế Nóng 60s hoặc mở Thread 24h!'
    });

  const mainRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('topic:reroll:' + (requestedCategory || 'random'))
      .setLabel('🔄 Đổi chủ đề')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('topic:reroll:nsfw18')
      .setLabel('🌶️ Đổi sang 18+')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('topic:pick:' + topic.id)
      .setLabel('⏱️ Ghế Nóng 60s')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('topic:thread:' + topic.id)
      .setLabel('🧵 Mở Thread 24h')
      .setStyle(ButtonStyle.Secondary)
  );

  const components = [mainRow];

  if (isDebate) {
    const labelA = ('🅰️ ' + topic.optionA + ' (' + countA + ')').slice(0, 78);
    const labelB = ('🅱️ ' + topic.optionB + ' (' + countB + ')').slice(0, 78);
    const voteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('topic:vote:' + topic.id + ':A')
        .setLabel(labelA)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('topic:vote:' + topic.id + ':B')
        .setLabel(labelB)
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId('topic:vote_announce:' + topic.id)
        .setLabel('📢 Đọc kết quả Vote')
        .setStyle(ButtonStyle.Secondary)
    );
    components.push(voteRow);
  }

  return { embeds: [embed], components };
}

function buildHotSeatPayload(seat) {
  const deadlineSec = Math.floor(seat.expiresAt / 1000);
  const passCount = seat.passVotes.size;
  const dareCount = seat.dareVotes.size;

  const statusLine = seat.punished
    ? '🚨 **CẢ PHÒNG CHỐT PHẠT DARE!** *(Trả lời né tránh / bị bắt bài!)*'
    : '⏱️ **Đồng hồ đếm ngược 60 giây:** hết giờ <t:' +
      deadlineSec +
      ':R>\n' +
      '🗳️ *Cả phòng chấm điểm: đủ **' +
      seat.neededForDare +
      ' phiếu 🍅** sẽ tự động phạt ngay 1 thử thách Dare 18+!*';

  const embed = new EmbedBuilder()
    .setColor(seat.punished ? 0xe11d48 : 0xf59e0b)
    .setTitle(seat.punished ? '🍅 GHẾ NÓNG THẤT BẠI — ĂN PHẠT DARE!' : '⏱️ GHẾ NÓNG 60 GIÂY — MỞ BÁT NGAY!')
    .setDescription(
      '🎯 **Người ngồi Ghế Nóng:** <@' +
        seat.targetId +
        '> (**' +
        seat.targetSpoken +
        '**)\n' +
        (seat.topicTitle ? '🗣️ **Chủ đề:** *' + seat.topicTitle + '*\n\n' : '\n') +
        statusLine +
        '\n\n👍 Đạt: **' +
        passCount +
        '** phiếu  •  🍅 Né / Quê → Phạt Dare: **' +
        dareCount +
        '/' +
        seat.neededForDare +
        '** phiếu'
    )
    .setFooter({ text: 'NotiPeople • Ghế Nóng 60 giây (Trả lời thật lòng hoặc nhận phạt Dare!)' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('hotseat:pass')
      .setLabel('👍 Đạt (' + passCount + ')')
      .setStyle(ButtonStyle.Success)
      .setDisabled(seat.punished),
    new ButtonBuilder()
      .setCustomId('hotseat:dare')
      .setLabel('🍅 Né → Phạt Dare! (' + dareCount + '/' + seat.neededForDare + ')')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(seat.punished)
  );

  return { embeds: [embed], components: [row] };
}

async function sendTopicCard(interaction, category, speakVoice, ctx) {
  const { config, voiceSpeak } = ctx;
  const topic = randomTopic.pickTopic(category);
  const pollState =
    topic.category === 'debate'
      ? { topicId: topic.id, requestedCategory: category || 'random', votesA: new Set(), votesB: new Set() }
      : null;

  const payload = buildTopicPayload(topic, category, pollState);
  const replyMsg = await interaction.reply({ ...payload, fetchReply: true });

  if (pollState && replyMsg && replyMsg.id) {
    topicPolls.set(replyMsg.id, pollState);
    trimMap(topicPolls);
  }

  if (speakVoice) {
    const vc = findTargetVoiceChannel(interaction);
    if (vc) {
      const prefix =
        topic.category === 'nsfw18'
          ? 'Hí anh em, chủ đề 18 cộng hôm nay: '
          : topic.category === 'debate'
          ? 'Hí anh em, kèo tranh luận 2 phe hôm nay: '
          : 'Hí anh em, chủ đề nói chuyện ngẫu nhiên hôm nay: ';
      const speechLine = prefix + topic.title + '. ' + topic.question;
      console.log('[slash /topic] (' + topic.category + ') ' + topic.title);
      voiceSpeak.speak(vc, speechLine, 'vi', {
        keepConnected: Boolean(config.stayInVoiceChannelId),
        voiceEngine: 'edge'
      });
    }
  }
  return topic;
}

async function sendTodCard(interaction, mode, explicitUser, ctx, options = {}) {
  const { config, voiceSpeak } = ctx;
  const guild = interaction.guild;
  const vc = findTargetVoiceChannel(interaction);

  let targetMember = null;
  if (explicitUser) {
    targetMember =
      (guild && guild.members.cache.get(explicitUser.id)) ||
      (guild ? await guild.members.fetch(explicitUser.id).catch(() => null) : null) || {
        id: explicitUser.id,
        user: explicitUser,
        displayName: explicitUser.globalName || explicitUser.username
      };
  } else if (vc && vc.members) {
    const humans = Array.from(vc.members.values()).filter((m) => m && m.user && !m.user.bot);
    if (humans.length > 0) targetMember = pickRandom(humans);
  }
  if (!targetMember) targetMember = interaction.member;

  const targetSpoken = spokenNameOf(targetMember, null, config);
  const targetId = targetMember && (targetMember.id || (targetMember.user && targetMember.user.id));

  const picked = truthOrDare.pickTod(mode);
  const isTruth = picked.type === 'truth';
  const customTitle = options.penaltyTitle || (isTruth ? '🌶️ TRUTH 18+ BỰA — THẬT LÒNG ĐI!' : '🔥 DARE 18+ BỰA — DÁM CHƠI KHÔNG?');

  const embed = new EmbedBuilder()
    .setColor(isTruth ? 0xe11d48 : 0xf97316)
    .setTitle(customTitle)
    .setDescription(
      '🎯 **Lượt của:** ' +
        (targetId ? '<@' + targetId + '> (**' + targetSpoken + '**)' : '**' + targetSpoken + '**') +
        '\n\n> **' +
        picked.prompt +
        '**'
    )
    .setFooter({ text: 'NotiPeople • Bấm nút bên dưới để quay tiếp cho người ngẫu nhiên trong voice!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tod:truth').setLabel('🌶️ Tiếp Truth').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('tod:dare').setLabel('🔥 Tiếp Dare').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('tod:random').setLabel('🎲 Random tiếp').setStyle(ButtonStyle.Secondary)
  );

  if (options.useFollowUp) {
    await interaction.followUp({ embeds: [embed], components: [row] });
  } else {
    await interaction.reply({ embeds: [embed], components: [row] });
  }

  if (vc) {
    const prefix = options.penaltySpeechPrefix
      ? options.penaltySpeechPrefix.replace(/\{name\}/g, targetSpoken)
      : isTruth
      ? 'Hí anh em, thử thách nói thật dành cho ' + targetSpoken + '. '
      : 'Hí anh em, thử thách dám làm dành cho ' + targetSpoken + '. ';
    const speechLine = prefix + picked.prompt;
    console.log('[slash /tod] (' + picked.type + ') ' + targetSpoken);
    voiceSpeak.speak(vc, speechLine, 'vi', {
      keepConnected: Boolean(config.stayInVoiceChannelId),
      voiceEngine: 'edge'
    });
  }

  return { targetSpoken, type: picked.type };
}

async function handleButton(interaction, ctx) {
  const { config, voiceSpeak, registerExpiringThread } = ctx;
  const cid = interaction.customId || '';

  // 1. Nut bam choi tiep Truth or Dare
  if (cid.startsWith('tod:')) {
    const mode = cid.slice(4);
    const res = await sendTodCard(interaction, mode, null, ctx);
    logBotActivity(interaction, 'vừa bấm nút **`/tod ' + mode + '`** (lượt của **' + res.targetSpoken + '**)', ctx);
    return;
  }

  // 2. Nut doi chu de Random Topic
  if (cid.startsWith('topic:reroll:')) {
    const category = cid.slice('topic:reroll:'.length) || 'random';
    const topic = await sendTopicCard(interaction, category, true, ctx);
    logBotActivity(interaction, 'vừa bấm **Đổi chủ đề** (`' + category + '` → *' + topic.title + '*)', ctx);
    return;
  }

  // 3. Vote 2 Phe truc tiep (Debate Poll: A / B)
  if (cid.startsWith('topic:vote:')) {
    const parts = cid.split(':');
    const topicId = parts[2];
    const side = parts[3];
    const topic = randomTopic.getTopicById(topicId);
    if (!topic) {
      return interaction.reply({ content: '❌ Chủ đề bình chọn này đã hết hạn!', flags: EPHEMERAL_FLAG });
    }

    const msgId = interaction.message && interaction.message.id;
    let poll = topicPolls.get(msgId);
    if (!poll) {
      poll = { topicId, requestedCategory: 'debate', votesA: new Set(), votesB: new Set() };
      if (msgId) {
        topicPolls.set(msgId, poll);
        trimMap(topicPolls);
      }
    }

    const uid = interaction.user.id;
    if (side === 'A') {
      if (poll.votesA.has(uid)) poll.votesA.delete(uid);
      else {
        poll.votesB.delete(uid);
        poll.votesA.add(uid);
      }
    } else if (side === 'B') {
      if (poll.votesB.has(uid)) poll.votesB.delete(uid);
      else {
        poll.votesA.delete(uid);
        poll.votesB.add(uid);
      }
    }

    const updated = buildTopicPayload(topic, poll.requestedCategory, poll);
    await interaction.update(updated);
    return;
  }

  // 4. Nut chot keo & doc to ket qua Vote 2 Phe len phong voice
  if (cid.startsWith('topic:vote_announce:')) {
    const topicId = cid.slice('topic:vote_announce:'.length);
    const topic = randomTopic.getTopicById(topicId);
    const msgId = interaction.message && interaction.message.id;
    const poll = topicPolls.get(msgId);

    const countA = poll ? poll.votesA.size : 0;
    const countB = poll ? poll.votesB.size : 0;
    const total = countA + countB;

    if (!topic || total === 0) {
      return interaction.reply({
        content: '📊 Chưa có ai bấm vote phe A hay phe B cả — anh em vote trước rồi bấm đọc kết quả nhé!',
        flags: EPHEMERAL_FLAG
      });
    }

    const pctA = Math.round((countA / total) * 100);
    const pctB = 100 - pctA;
    const winnerText =
      countA > countB
        ? 'Phe A (' + topic.optionA + ') đang áp đảo với ' + pctA + ' phần trăm!'
        : countB > countA
        ? 'Phe B (' + topic.optionB + ') đang áp đảo với ' + pctB + ' phần trăm!'
        : 'Hai phe đang hòa nhau căng đét 50 50!';

    await interaction.reply({
      content:
        '📢 **Kết quả Vote 2 phe — ' +
        topic.title +
        '**\n' +
        buildVoteBar(countA, countB) +
        '\n🏆 **' +
        winnerText +
        '**'
    });

    logBotActivity(interaction, 'vừa bấm **Đọc kết quả Vote** (*' + topic.title + '*)', ctx);

    const vc = findTargetVoiceChannel(interaction);
    if (vc) {
      const speech =
        'Hí anh em, chốt kết quả bình chọn: ' +
        winnerText +
        ' Tổng cộng có ' +
        total +
        ' anh em tham gia bỏ phiếu!';
      voiceSpeak.speak(vc, speech, 'vi', {
        keepConnected: Boolean(config.stayInVoiceChannelId),
        voiceEngine: 'edge'
      });
    }
    return;
  }

  // 5. Ghe Nong 60 giay
  if (cid.startsWith('topic:pick:')) {
    const topicId = cid.slice('topic:pick:'.length);
    const topic = randomTopic.getTopicById(topicId);
    const vc = findTargetVoiceChannel(interaction);
    if (!vc) {
      return interaction.reply({
        content: '❌ Hiện không có ai trong phòng voice để đưa lên Ghế Nóng 60 giây!',
        flags: EPHEMERAL_FLAG
      });
    }
    const humans = vc.members
      ? Array.from(vc.members.values()).filter((m) => m && m.user && !m.user.bot)
      : [];
    if (!humans.length) {
      return interaction.reply({
        content: '❌ Phòng **' + vc.name + '** hiện chưa có thành viên nào!',
        flags: EPHEMERAL_FLAG
      });
    }
    const chosen = pickRandom(humans);
    const spoken = spokenNameOf(chosen, null, config);
    const neededForDare = humans.length >= 3 ? 2 : 1;

    const seat = {
      targetId: chosen.id,
      targetSpoken: spoken,
      topicTitle: topic ? topic.title : '',
      expiresAt: Date.now() + 60_000,
      neededForDare,
      passVotes: new Set(),
      dareVotes: new Set(),
      punished: false
    };

    const replyMsg = await interaction.reply({ ...buildHotSeatPayload(seat), fetchReply: true });
    if (replyMsg && replyMsg.id) {
      hotSeats.set(replyMsg.id, seat);
      trimMap(hotSeats);
    }

    logBotActivity(interaction, 'vừa bật **⏱️ Ghế Nóng 60s** (người bị chọn: **' + spoken + '**)', ctx);

    const speech =
      'Hí anh em, ghế nóng 60 giây rơi trúng ' +
      spoken +
      '! Mời ' +
      spoken +
      ' trả lời thẳng trong 60 giây, trả lời né tránh là cả phòng bấm phạt Dare ngay nhé!';
    voiceSpeak.speak(vc, speech, 'vi', {
      keepConnected: Boolean(config.stayInVoiceChannelId),
      voiceEngine: 'edge'
    });
    return;
  }

  // 6. Cham diem Ghe Nong 60 giay
  if (cid === 'hotseat:pass' || cid === 'hotseat:dare') {
    const msgId = interaction.message && interaction.message.id;
    const seat = hotSeats.get(msgId);
    if (!seat) {
      return interaction.reply({
        content: '⏱️ Phiên Ghế Nóng này đã kết thúc rồi, bấm nút **⏱️ Ghế Nóng 60s** để quay người mới nhé!',
        flags: EPHEMERAL_FLAG
      });
    }
    if (seat.punished) {
      return interaction.reply({
        content: '🍅 Người này đã bị chốt phạt Dare rồi!',
        flags: EPHEMERAL_FLAG
      });
    }

    const uid = interaction.user.id;
    if (cid === 'hotseat:pass') {
      seat.dareVotes.delete(uid);
      if (seat.passVotes.has(uid)) seat.passVotes.delete(uid);
      else seat.passVotes.add(uid);
      await interaction.update(buildHotSeatPayload(seat));
      return;
    }

    seat.passVotes.delete(uid);
    if (seat.dareVotes.has(uid)) seat.dareVotes.delete(uid);
    else seat.dareVotes.add(uid);

    const triggerDare = seat.dareVotes.size >= seat.neededForDare;
    if (triggerDare) {
      seat.punished = true;
    }

    await interaction.update(buildHotSeatPayload(seat));

    if (triggerDare) {
      logBotActivity(interaction, 'vừa chốt phiếu 🍅 **Phạt Dare Ghế Nóng** cho **' + seat.targetSpoken + '**', ctx);
      const targetUser = await interaction.client.users.fetch(seat.targetId).catch(() => ({
        id: seat.targetId,
        username: seat.targetSpoken,
        globalName: seat.targetSpoken
      }));
      await sendTodCard(interaction, 'dare', targetUser, ctx, {
        useFollowUp: true,
        penaltyTitle: '🍅 PHẠT DARE GHẾ NÓNG — BỊ CẢ PHÒNG BẮT BÀI!',
        penaltySpeechPrefix: 'Ối giời ơi, {name} bị cả phòng bấm cà chua phạt Dare rồi! Thử thách phạt dành cho {name}: '
      });
    }
    return;
  }

  // 7. Nut mo Thread ban luan tu huy sau 24h
  if (cid.startsWith('topic:thread:')) {
    const topicId = cid.slice('topic:thread:'.length);
    const topic = randomTopic.getTopicById(topicId);
    const ch = interaction.channel;

    if (!ch || (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement)) {
      return interaction.reply({
        content: '❌ Chỉ mở được Thread bàn luận trong kênh chat thường thôi nhé!',
        flags: EPHEMERAL_FLAG
      });
    }

    const threadName = ('💬 ' + (topic ? topic.title : 'Random Topic')).slice(0, 95);
    try {
      const thread = await ch.threads.create({
        name: threadName,
        autoArchiveDuration: 1440,
        type: ChannelType.PublicThread,
        reason: 'Random Topic Thread 24h boi NotiPeople'
      });

      const expiresAtSec = Math.floor((Date.now() + 24 * 3600 * 1000) / 1000);
      if (typeof registerExpiringThread === 'function') {
        registerExpiringThread(thread.id, ch.guild.id, Date.now() + 24 * 3600 * 1000);
      }

      const followUpLines =
        topic && topic.followUps
          ? '\n\n**Câu hỏi gợi mở thêm:**\n' + topic.followUps.map((q) => '• ' + q).join('\n')
          : '';

      await thread.send({
        content:
          '🔥 **Phòng bàn luận Random Topic đã mở!** *(Tự động dọn dẹp sau 24h — <t:' +
          expiresAtSec +
          ':R>)*\n\n' +
          (topic ? '🗣️ **' + topic.title + '**\n> ' + topic.question : 'Lên kèo chém gió thôi anh em!') +
          followUpLines +
          '\n\nAi ngại mở mic cứ thả quan điểm vào đây nhé 👇'
      });

      await interaction.reply({
        content: '🧵 Đã mở Thread bàn luận 24h: <#' + thread.id + '> — vào chém gió ngay thôi!',
        flags: EPHEMERAL_FLAG
      });

      logBotActivity(interaction, 'vừa mở **Thread 24h** <#' + thread.id + '>', ctx);
    } catch (err) {
      console.error('[topic thread] Loi tao thread:', err && err.message ? err.message : err);
      await interaction.reply({
        content: '❌ Bot chưa có quyền **Create Public Threads** ở kênh này nên chưa mở Thread được!',
        flags: EPHEMERAL_FLAG
      });
    }
    return;
  }
}

async function handleInteraction(interaction, ctx) {
  if (!interaction) return;

  if (roomPanel.isRoomInteraction(interaction)) {
    await roomPanel.handleInteraction(interaction, ctx);
    return;
  }

  if (casino.isCasinoInteraction(interaction)) {
    await casino.handleInteraction(interaction, ctx);
    return;
  }

  if (gtaCity.isGtaInteraction(interaction)) {
    await gtaCity.handleInteraction(interaction, ctx);
    return;
  }

  if (typeof interaction.isButton === 'function' && interaction.isButton()) {
    try {
      await handleButton(interaction, ctx);
    } catch (err) {
      console.error('[button] Loi xu ly nut:', err && err.message ? err.message : err);
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  const { config, voiceSpeak, voiceSessions } = ctx;
  const rawCmd = interaction.commandName;
  let cmd = rawCmd;
  if (rawCmd === 'voice' || rawCmd === 'game') {
    const sub = interaction.options.getSubcommand();
    cmd = sub === 'top' ? 'topvoice' : sub === 'panel' ? 'roompanel' : sub;
  }

  try {
    // 1. /say
    if (cmd === 'say') {
      const text = interaction.options.getString('noi_dung', true).trim();
      const voiceChoice = interaction.options.getString('giong') || 'nam_vn';
      const vc = findTargetVoiceChannel(interaction);

      if (!vc) {
        return interaction.reply({
          content: '❌ Bạn (hoặc ai đó) cần đang ở trong một kênh voice thì bot mới vào đọc được nhé!',
          flags: EPHEMERAL_FLAG
        });
      }

      await interaction.reply({
        content: '🤫 Đang đọc lén trong **' + vc.name + '**: *"' + text + '"*',
        flags: EPHEMERAL_FLAG
      });

      logBotActivity(
        interaction,
        'vừa dùng lệnh **`/say`** *(giọng: `' + voiceChoice + '`, phòng: **' + vc.name + '**)* — nội dung: *"' + text + '"*',
        ctx
      );

      const speakOpts = {
        keepConnected: Boolean(config.stayInVoiceChannelId),
        voiceEngine: 'edge',
        explicitEdgeVoice: 'vi-VN-NamMinhNeural'
      };
      if (voiceChoice === 'nu_vn') {
        speakOpts.explicitEdgeVoice = 'vi-VN-HoaiMyNeural';
      } else if (voiceChoice === 'google') {
        speakOpts.voiceEngine = 'google';
        delete speakOpts.explicitEdgeVoice;
      } else if (voiceChoice === 'anh_viet') {
        speakOpts.explicitEdgeVoice = 'en-US-AndrewMultilingualNeural';
      }

      console.log('[slash /say] (' + voiceChoice + ') ' + text);
      voiceSpeak.speak(vc, text, 'vi', speakOpts);
      return;
    }

    // 2. /quay
    if (cmd === 'quay') {
      const reason = (interaction.options.getString('ly_do') || '').trim();
      const vc = findTargetVoiceChannel(interaction);

      if (!vc) {
        return interaction.reply({
          content: '❌ Hiện không có ai trong phòng voice để quay nhân phẩm!',
          flags: EPHEMERAL_FLAG
        });
      }

      const humans = vc.members
        ? Array.from(vc.members.values()).filter((m) => m && m.user && !m.user.bot)
        : [];

      if (humans.length === 0) {
        return interaction.reply({
          content: '❌ Phòng **' + vc.name + '** hiện chưa có thành viên nào!',
          flags: EPHEMERAL_FLAG
        });
      }

      const spokenNames = humans.map((m) => spokenNameOf(m, null, config));
      const winnerIdx = Math.floor(Math.random() * humans.length);
      const winner = humans[winnerIdx];
      const winnerSpoken = spokenNames[winnerIdx];
      const winnerDisplay = nameOf(winner, null);

      logBotActivity(
        interaction,
        'vừa dùng lệnh **`/quay`**' +
          (reason ? ' *(lý do: ' + reason + ')*' : '') +
          ' tại phòng **' +
          vc.name +
          '** → trúng **' +
          winnerSpoken +
          '**',
        ctx
      );

      const spin = wheelWeb.createSpin({
        reason: reason || 'Vòng quay nhân phẩm',
        participants: spokenNames,
        winnerIndex: winnerIdx,
        channelName: vc.name
      });

      const wheelRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('🎡 Mở Vòng Quay Thật (Wheel of Names)')
          .setStyle(ButtonStyle.Link)
          .setURL(spin.url)
      );

      const title = reason ? '🎡 Vòng quay may mắn: ' + reason : '🎡 Vòng quay may mắn';

      const startIdx = (winnerIdx + Math.max(1, humans.length - 4)) % humans.length;
      const spinningEmbed = new EmbedBuilder()
        .setColor(0x6366f1)
        .setTitle(title)
        .setDescription(
          '🔄 **Vòng quay đang quay tít mù...**\n\n' +
            renderRouletteStrip(spokenNames, startIdx) +
            '\n\n💡 *Bấm nút bên dưới để xem vòng quay tròn quay thật + pháo giấy & pop-up!*'
        )
        .setFooter({ text: 'Đang quay trong phòng ' + vc.name + ' (' + humans.length + ' người)...' });

      await interaction.reply({ embeds: [spinningEmbed], components: [wheelRow] });

      const delays = [350, 450, 600, 750];
      for (let step = 1; step <= delays.length; step++) {
        await sleep(delays[step - 1]);
        const curIdx = (startIdx + step) % humans.length;
        const frameEmbed = new EmbedBuilder()
          .setColor(step % 2 === 0 ? 0xec4899 : 0x6366f1)
          .setTitle(title)
          .setDescription(
            (step < delays.length ? '🔄 **Đang quay chậm dần...**' : '⚡ **Sắp dừng rồi...**') +
              '\n\n' +
              renderRouletteStrip(spokenNames, curIdx) +
              '\n\n💡 *Bấm nút bên dưới để xem vòng quay tròn quay thật + pháo giấy & pop-up!*'
          )
          .setFooter({ text: 'Đang quay trong phòng ' + vc.name + ' (' + humans.length + ' người)...' });
        await interaction.editReply({ embeds: [frameEmbed], components: [wheelRow] }).catch(() => {});
      }

      await sleep(500);

      const participantsText = humans
        .map(
          (m, i) =>
            (i === winnerIdx ? '🏆 **' : '• ') +
            spokenNames[i] +
            (i === winnerIdx ? '** ⬅️' : '') +
            ' (<@' +
            m.id +
            '>)'
        )
        .join('\n');

      const winnerEmbed = new EmbedBuilder()
        .setColor(0xfacc15)
        .setTitle('🎉 ' + title)
        .setDescription(
          '╔══════════════════════════╗\n' +
            '🏆 **NGƯỜI ĐƯỢC CHỌN:**\n' +
            '## 🎯 ' +
            winnerSpoken +
            ' (<@' +
            winner.id +
            '>)\n' +
            '╚══════════════════════════╝\n\n' +
            '**Danh sách vòng quay (' +
            humans.length +
            ' người):**\n' +
            participantsText
        )
        .setFooter({ text: 'NotiPeople • Bấm nút bên dưới để xem lại vòng quay thật có pháo giấy!' });

      await interaction.editReply({ embeds: [winnerEmbed], components: [wheelRow] }).catch(() => {});

      const tadaBuf = await getSoundBuffer('tada');
      if (tadaBuf) {
        voiceSpeak.playBuffer(vc, tadaBuf, { keepConnected: Boolean(config.stayInVoiceChannelId) });
      }

      const speechLine = reason
        ? 'Hí anh em, vòng quay nhân phẩm, ' +
          reason +
          '. Xin chúc mừng ' +
          winnerSpoken +
          ' đã trúng giải!'
        : 'Hí anh em, vòng quay nhân phẩm đã dừng lại. Xin chúc mừng ' +
          winnerSpoken +
          ' là người được chọn!';

      console.log('[slash /quay] Winner=' + winnerDisplay + ' (' + winnerSpoken + ') URL=' + spin.url);
      voiceSpeak.speak(vc, speechLine, 'vi', {
        keepConnected: Boolean(config.stayInVoiceChannelId),
        voiceEngine: 'edge'
      });
      return;
    }

    // 3. /khia
    if (cmd === 'khia') {
      const targetUser = interaction.options.getUser('thanh_vien', true);
      const guild = interaction.guild;
      const targetMember =
        (guild && guild.members.cache.get(targetUser.id)) ||
        (guild ? await guild.members.fetch(targetUser.id).catch(() => null) : null) || {
          user: targetUser,
          displayName: targetUser.globalName || targetUser.username
        };

      const targetSpoken = spokenNameOf(targetMember, null, config);
      const action = pickRandomAction(config.funnyActions);
      const roast = pickRandom(ROAST_TEMPLATES)
        .replace(/\{name\}/g, targetSpoken)
        .replace(/\{action\}/g, action);

      const vc =
        (targetMember && targetMember.voice && targetMember.voice.channel) ||
        findTargetVoiceChannel(interaction);

      await interaction.reply({
        content: '🔥 <@' + targetUser.id + '> — *' + roast + '*'
      });

      logBotActivity(interaction, 'vừa dùng lệnh **`/khia`** nhắm vào **' + targetSpoken + '**', ctx);

      if (vc) {
        console.log('[slash /khia] ' + roast);
        voiceSpeak.speak(vc, roast, 'vi', {
          keepConnected: Boolean(config.stayInVoiceChannelId),
          voiceEngine: 'edge'
        });
      }
      return;
    }

    // 4. /sound
    if (cmd === 'sound') {
      const soundId = interaction.options.getString('hieu_ung', true);
      const info = SOUNDS[soundId];
      const vc = findTargetVoiceChannel(interaction);

      if (!info) {
        return interaction.reply({
          content: '❌ Không tìm thấy hiệu ứng âm thanh này!',
          flags: EPHEMERAL_FLAG
        });
      }

      if (!vc) {
        return interaction.reply({
          content: '❌ Cần có người trong phòng voice để thả hiệu ứng âm thanh nhé!',
          flags: EPHEMERAL_FLAG
        });
      }

      await interaction.reply({
        content: '🔊 Đang thả hiệu ứng **' + info.label + '** vào phòng **' + vc.name + '**!',
        flags: EPHEMERAL_FLAG
      });

      logBotActivity(
        interaction,
        'vừa dùng lệnh **`/sound`** (`' + info.label + '`) tại phòng **' + vc.name + '**',
        ctx
      );

      console.log('[slash /sound] ' + soundId + ' -> ' + vc.name);
      const mp3Buf = await getSoundBuffer(soundId);
      if (mp3Buf) {
        voiceSpeak.playBuffer(vc, mp3Buf, {
          keepConnected: Boolean(config.stayInVoiceChannelId)
        });
      }
      return;
    }

    // 5. /topvoice
    if (cmd === 'topvoice') {
      const guild = interaction.guild;
      if (!guild) {
        return interaction.reply({
          content: '❌ Lệnh này chỉ dùng được trong server!',
          flags: EPHEMERAL_FLAG
        });
      }

      logBotActivity(interaction, 'vừa dùng lệnh **`/topvoice`**', ctx);

      const { weekKey, rows } = voiceStats.getLeaderboard(guild.id, voiceSessions, 10);
      if (!rows.length) {
        return interaction.reply({
          content: '📊 Tuần **' + weekKey + '** chưa có dữ liệu ngồi voice nào — vào phòng voice mở bát ngay thôi!'
        });
      }

      const medals = ['🥇', '🥈', '🥉'];
      const lines = rows.map((row, i) => {
        const rank = medals[i] || '**#' + (i + 1) + '**';
        const statusDot = row.isOnlineNow ? ' 🟢' : '';
        const openBadge = row.openCount > 0 ? ' • 🔥 Mở bát: **' + row.openCount + '**' : '';
        return (
          rank +
          ' **' +
          row.spokenName +
          '** (<@' +
          row.userId +
          '>)' +
          statusDot +
          '\n↳ ⏱️ `' +
          voiceStats.formatDuration(row.totalMs) +
          '`' +
          openBadge
        );
      });

      const champ = rows[0];
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🏆 BXH "Nghiện Voice" — ' + guild.name + ' (' + weekKey + ')')
        .setDescription(
          '👑 **Chúa tể cắm rễ hiện tại:** **' +
            champ.spokenName +
            '** (`' +
            voiceStats.formatDuration(champ.totalMs) +
            '`)\n\n' +
            lines.join('\n\n')
        )
        .setFooter({ text: '🟢 = Đang ngồi trong voice • Tự reset thứ 2 hàng tuần (giờ VN)' });

      await interaction.reply({ embeds: [embed] });
      return;
    }

    // 6. /tod (Truth or Dare 18+ bua)
    if (cmd === 'tod') {
      const mode = interaction.options.getString('che_do') || 'random';
      const targetUser = interaction.options.getUser('thanh_vien') || null;
      const res = await sendTodCard(interaction, mode, targetUser, ctx);
      logBotActivity(
        interaction,
        'vừa dùng lệnh **`/tod`** *(chế độ: `' + res.type + '`, lượt của **' + res.targetSpoken + '**)*',
        ctx
      );
      return;
    }

    // 7. /topic (Random Topic 18-24 + Vote 2 phe + Ghe Nong 60s)
    if (cmd === 'topic') {
      const category = interaction.options.getString('the_loai') || 'random';
      const speakOpt = interaction.options.getBoolean('doc_voice');
      const speakVoice = speakOpt === null ? true : speakOpt;
      const topic = await sendTopicCard(interaction, category, speakVoice, ctx);
      logBotActivity(
        interaction,
        'vừa dùng lệnh **`/topic`** *(`' + topic.category + '` — ' + topic.title + ')*',
        ctx
      );
      return;
    }

    // 8. /roompanel (Dang/lam moi bang dieu khien 15 nut chinh phong voice)
    if (cmd === 'roompanel') {
      const payload = roomPanel.buildPanelPayload();
      await interaction.reply(payload);
      logBotActivity(interaction, 'vừa đăng **Bảng điều khiển phòng Voice (15 nút)**', ctx);
      return;
    }

    // 9. /danhbac + /chinhxu (Song Bac & Kinh te Hooti Xu)
    if (casino.isCasinoCommand(rawCmd)) {
      await casino.handleSlashCommand(interaction, ctx);
      return;
    }

    // 10. /gta (HOOTI CITY — GTA 6 Mode)
    if (rawCmd === 'gta') {
      await gtaCity.handleGtaSlash(interaction, ctx);
      return;
    }

    // 11. /checkxoa (Tra cuu tin nhan, file text, anh, video vua bi xoa)
    if (rawCmd === 'checkxoa') {
      await messageAudit.handleCheckXoa(interaction);
      return;
    }
  } catch (err) {
    console.error('[slash] Loi xu ly lenh /' + cmd + ':', err && err.message ? err.message : err);
    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: '⚠️ Có lỗi nhỏ khi chạy lệnh, thử lại sau nhé!', flags: EPHEMERAL_FLAG });
      } else {
        await interaction.reply({ content: '⚠️ Có lỗi nhỏ khi chạy lệnh, thử lại sau nhé!', flags: EPHEMERAL_FLAG });
      }
    } catch (_) {}
  }
}

module.exports = { registerCommands, handleInteraction, buildCommandsJson };
