'use strict';

/**
 * 5 lenh Slash tuong tac truc tiep trong voice:
 *  - /say <noi_dung> [giong]  : Doc len trong phong voice (mac dinh: Nam mien Bac chuan VN)
 *  - /quay [ly_do]            : Vong quay nhan pham co hieu ung quay trong chat + nut mo Vong Quay That (Wheel of Names) co pop-up & phao giay!
 *  - /khia <thanh_vien>       : Tha cau ca khia ngau nhien va doc to trong voice
 *  - /sound <hieu_ung>        : Soundboard mini (8 hieu ung phat tuc thi)
 *  - /topvoice                : Bang xep hang "Nghien Voice" hang tuan
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require('discord.js');
const { spokenNameOf, nameOf, pickRandomAction } = require('./voiceLogic');
const { SOUNDS, getSoundWav } = require('./soundboard');
const voiceStats = require('./voiceStats');
const wheelWeb = require('./wheelWeb');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;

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

function buildCommandsJson() {
  const soundChoices = Object.entries(SOUNDS).map(([value, info]) => ({
    name: info.label,
    value
  }));

  return [
    new SlashCommandBuilder()
      .setName('say')
      .setDescription('Đọc lén một câu bất kỳ trong phòng voice (ẩn người gõ)')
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
      ),

    new SlashCommandBuilder()
      .setName('quay')
      .setDescription('Vòng quay may mắn (Wheel of Names) chọn ngẫu nhiên 1 người trong phòng voice')
      .addStringOption((opt) =>
        opt
          .setName('ly_do')
          .setDescription('Lý do quay (vd: ai bao trà sữa, ai gánh team ván này)')
          .setRequired(false)
          .setMaxLength(120)
      ),

    new SlashCommandBuilder()
      .setName('khia')
      .setDescription('Cà khịa ngẫu nhiên một thành viên và đọc to trong phòng voice')
      .addUserOption((opt) =>
        opt
          .setName('thanh_vien')
          .setDescription('Chọn nạn nhân cần cà khịa')
          .setRequired(true)
      ),

    new SlashCommandBuilder()
      .setName('sound')
      .setDescription('Soundboard mini: thả hiệu ứng âm thanh cực nhanh vào phòng voice')
      .addStringOption((opt) =>
        opt
          .setName('hieu_ung')
          .setDescription('Chọn hiệu ứng âm thanh')
          .setRequired(true)
          .addChoices(...soundChoices)
      ),

    new SlashCommandBuilder()
      .setName('topvoice')
      .setDescription('Xem bảng xếp hạng "Chúa tể cắm rễ" Nghiện Voice tuần này')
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

async function handleInteraction(interaction, ctx) {
  if (!interaction || !interaction.isChatInputCommand()) return;

  const { config, voiceSpeak, voiceSessions } = ctx;
  const cmd = interaction.commandName;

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

      let speakOpts = {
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

    // 2. /quay (Vong quay that Wheel of Names + Hieu ung quay live trong chat + Pop-up)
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

      // Tao link Vong Quay That (Wheel of Names) co pop-up & phao giay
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

      // Bat dau hieu ung quay vong vong truc tiep trong Discord Embed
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

      // Quay cham dan 4 nhip trong chat (~2.4 giay) roi chot ket qua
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

      // Hien Pop-up Ket Qua Chung Cuoc trong Discord
      const participantsText = humans
        .map((m, i) => (i === winnerIdx ? '🏆 **' : '• ') + spokenNames[i] + (i === winnerIdx ? '** ⬅️' : '') + ' (<@' + m.id + '>)')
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

      // Phat nhac chuc mung + doc to ten nguoi trung giai trong voice
      const tadaWav = getSoundWav('tada');
      if (tadaWav) {
        voiceSpeak.playBuffer(vc, tadaWav, { keepConnected: Boolean(config.stayInVoiceChannelId) });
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
        content: '🔊 Đã thả hiệu ứng **' + info.label + '** vào phòng **' + vc.name + '**!',
        flags: EPHEMERAL_FLAG
      });

      console.log('[slash /sound] ' + soundId + ' -> ' + vc.name);
      if (info.kind === 'wav') {
        const wavBuf = getSoundWav(soundId);
        if (wavBuf) {
          voiceSpeak.playBuffer(vc, wavBuf, {
            keepConnected: Boolean(config.stayInVoiceChannelId)
          });
        }
      } else if (info.kind === 'tts') {
        voiceSpeak.speak(vc, info.text, 'vi', {
          keepConnected: Boolean(config.stayInVoiceChannelId),
          voiceEngine: info.voiceEngine || 'edge',
          explicitEdgeVoice: info.edgeVoice || 'vi-VN-NamMinhNeural'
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
