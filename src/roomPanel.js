'use strict';

/**
 * Bang dieu khien Voice Room 15 nut (phong cach TempVoice / MarWuy) cho Hooti Fruitti.
 * Tu dong dang & cap nhat tai kenh ⚙️│chỉnh-room-voice (1579797844011778078).
 * Tuong thich 100% voi phong tam duoc tao boi ChannelBot (➕│Join to Create).
 */

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require('discord.js');
const { spokenNameOf } = require('./voiceLogic');
const { resolveNotifyChannel } = require('./notify');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;

const ROOM_PANEL_CHANNEL_ID = process.env.ROOM_PANEL_CHANNEL_ID || '1579797844011778078'; // ⚙️│chỉnh-room-voice
const JTC_VOICE_CATEGORY_ID = '1558759182973403137'; // ───・PHÒNG VOICE・───
const PROTECTED_VC_IDS = new Set([
  '1558759182973403139', // 🔊│General
  '1579791314432692286', // ➕│Join to Create
  '1579797850194448515' // 💤│AFK
]);

const PANEL_TITLE = '⚙️ BẢNG ĐIỀU KHIỂN PHÒNG VOICE — HOOTI FRUITTI';

// channelId -> ownerUserId
const roomOwners = new Map();

function isProtectedVoiceChannel(channel) {
  if (!channel) return true;
  if (PROTECTED_VC_IDS.has(channel.id)) return true;
  if (process.env.JOIN_TO_CREATE_CHANNEL_ID && channel.id === process.env.JOIN_TO_CREATE_CHANNEL_ID) {
    return true;
  }
  if (channel.guild && channel.guild.afkChannelId === channel.id) return true;
  const n = String(channel.name || '').trim().toLowerCase();
  if (
    n === 'general' ||
    n === 'afk' ||
    n.includes('join to create') ||
    n.includes('tạo phòng') ||
    n.includes('create channel') ||
    n.includes('create vc') ||
    n.includes('│general') ||
    n.includes('│afk')
  ) {
    return true;
  }
  return false;
}

function isManageableTempVc(channel) {
  if (!channel || typeof channel.isVoiceBased !== 'function' || !channel.isVoiceBased()) return false;
  if (isProtectedVoiceChannel(channel)) return false;
  if (channel.parentId === JTC_VOICE_CATEGORY_ID) return true;
  const lower = String(channel.name || '').toLowerCase();
  if (lower.includes("'s channel") || lower.includes('phòng của')) return true;
  return false;
}

function countHumans(channel) {
  if (!channel || !channel.members) return 0;
  return channel.members.filter((m) => m && m.user && !m.user.bot).size;
}

/**
 * Xac dinh chu phong hien tai:
 * 1) Uu tien Map roomOwners (neu nguoi do van con trong server)
 * 2) Kiem tra permissionOverwrites xem ChannelBot da cap ManageChannels cho user nao
 * 3) Neu van chua co, lay thanh vien human dau tien trong phong
 */
function getRoomOwnerId(vc) {
  if (!vc) return null;
  if (roomOwners.has(vc.id)) {
    return roomOwners.get(vc.id);
  }

  // Kiem tra overwrite ManageChannels tu ChannelBot
  if (vc.permissionOverwrites && vc.permissionOverwrites.cache) {
    for (const ow of vc.permissionOverwrites.cache.values()) {
      // type === 1 la Member overwrite trong Discord API v10
      if (ow.type === 1 && ow.allow && ow.allow.has(PermissionFlagsBits.ManageChannels)) {
        const mem = vc.guild && vc.guild.members.cache.get(ow.id);
        if (!mem || !mem.user || !mem.user.bot) {
          roomOwners.set(vc.id, ow.id);
          return ow.id;
        }
      }
    }
  }

  // Fallback: nguoi dau tien dang ngoi trong phong
  if (vc.members) {
    for (const m of vc.members.values()) {
      if (m && m.user && !m.user.bot) {
        roomOwners.set(vc.id, m.id);
        return m.id;
      }
    }
  }

  return null;
}

function trackRoomJoin(vc, member) {
  if (!vc || !member || !member.user || member.user.bot) return;
  if (!isManageableTempVc(vc)) return;
  if (!roomOwners.has(vc.id)) {
    // Uu tien nguoi co ManageChannels overwrite tu ChannelBot truoc, neu khong thi gan nguoi vao dau tien
    const inferred = getRoomOwnerId(vc);
    if (!inferred) {
      roomOwners.set(vc.id, member.id);
    }
  }
}

function clearRoom(channelId) {
  roomOwners.delete(channelId);
}

function seedExistingRooms(client) {
  if (!client || !client.guilds) return;
  for (const guild of client.guilds.cache.values()) {
    for (const ch of guild.channels.cache.values()) {
      if (!isManageableTempVc(ch)) continue;
      if (countHumans(ch) > 0) {
        getRoomOwnerId(ch);
      }
    }
  }
}

function isGuildAdmin(member) {
  if (!member || !member.permissions) return false;
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild)
  );
}

function canManageRoom(vc, member) {
  if (!vc || !member) return false;
  if (isGuildAdmin(member)) return true;
  const ownerId = getRoomOwnerId(vc);
  return Boolean(ownerId && ownerId === member.id);
}

async function ensureOwnerAndBotAccess(vc, ownerId) {
  try {
    if (vc.guild && vc.guild.members.me) {
      await vc.permissionOverwrites.edit(vc.guild.members.me.id, {
        ViewChannel: true,
        Connect: true,
        Speak: true,
        ManageChannels: true
      });
    }
    if (ownerId) {
      await vc.permissionOverwrites.edit(ownerId, {
        ViewChannel: true,
        Connect: true,
        Speak: true,
        ManageChannels: true
      });
    }
  } catch (_) {}
}

function logRoomAction(interaction, detailText, ctx) {
  const guild = interaction && interaction.guild;
  if (!guild || !ctx || !ctx.config) return;

  const actorMember = interaction.member || { user: interaction.user };
  const actorSpoken = spokenNameOf(actorMember, null, ctx.config);
  const actorId = interaction.user && interaction.user.id;
  const line =
    '⚙️ **' +
    actorSpoken +
    '**' +
    (actorId ? ' (<@' + actorId + '>)' : '') +
    ' ' +
    detailText;

  resolveNotifyChannel(guild, ctx.config)
    .then((notifyCh) => {
      if (!notifyCh) return;
      return notifyCh.send({
        content: line,
        allowedMentions: { parse: [] }
      });
    })
    .catch(() => {});
}

function buildPanelPayload() {
  const embed = new EmbedBuilder()
    .setColor(0xff3e8a)
    .setTitle(PANEL_TITLE)
    .setImage('https://raw.githubusercontent.com/ViperLe/NotiPeople/main/src/banner-voice.jpg')
    .setDescription(
      'Vào kênh <#1579791314432692286> để tạo phòng riêng, sau đó bấm trực tiếp các nút bên dưới để tùy chỉnh phòng voice bạn đang ngồi!\n\n' +
        '**Hàng 1 — Cài đặt phòng**\n' +
        '✏️ `TÊN` Đổi tên phòng • 👥 `GIỚI HẠN` Số người tối đa • 🔒 `RIÊNG TƯ` Khóa / Ẩn phòng\n' +
        '🕒 `PHÒNG ĐỢI` Bật/tắt chế độ chờ • 💬 `TRÒ CHUYỆN` Mở / bật / tắt chat trong phòng\n\n' +
        '**Hàng 2 — Thành viên & Kết nối**\n' +
        '✅ `TIN CẬY` Cho phép vào khi khóa • ❎ `BỎ TIN CẬY` Gỡ quyền ưu tiên • 📩 `MỜI` Gửi lời mời\n' +
        '👢 `ĐÁ` Đẩy khỏi phòng voice • 🌐 `KHU VỰC` Đổi server voice giảm ping\n\n' +
        '**Hàng 3 — Kiểm soát & Chủ phòng**\n' +
        '🚫 `CHẶN` Cấm vào phòng • 🔓 `BỎ CHẶN` Gỡ lệnh cấm • 👑 `LẤY` Nhận quyền chủ phòng\n' +
        '🔁 `CHUYỂN GIAO` Nhường chủ phòng • 🗑️ `XÓA` Xóa phòng voice ngay lập tức'
    )
    .setFooter({
      text: 'NotiPeople • Đồng bộ cùng ➕│Join to Create • Chỉ áp dụng cho phòng tạo riêng'
    });

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('room:btn:name').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:limit').setEmoji('👥').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:privacy').setEmoji('🔒').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:waiting').setEmoji('🕒').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:chat').setEmoji('💬').setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('room:btn:trust').setEmoji('✅').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:untrust').setEmoji('❎').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:invite').setEmoji('📩').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:kick').setEmoji('👢').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:region').setEmoji('🌐').setStyle(ButtonStyle.Secondary)
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('room:btn:block').setEmoji('🚫').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:unblock').setEmoji('🔓').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:claim').setEmoji('👑').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:transfer').setEmoji('🔁').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('room:btn:delete').setEmoji('🗑️').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row1, row2, row3] };
}

/**
 * Tu dong dang (hoac cap nhat lai tin cu) bang dieu khien tai kenh ⚙️│chỉnh-room-voice.
 */
async function ensurePanelInChannel(client, targetChannelId = ROOM_PANEL_CHANNEL_ID) {
  try {
    const ch = await client.channels.fetch(targetChannelId).catch(() => null);
    if (!ch || typeof ch.send !== 'function') {
      console.warn('[roomPanel] Khong tim thay kenh bang dieu khien ID ' + targetChannelId);
      return null;
    }

    const payload = buildPanelPayload();
    const recent = await ch.messages.fetch({ limit: 15 }).catch(() => null);
    if (recent) {
      const existing = recent.find(
        (m) =>
          m.author &&
          client.user &&
          m.author.id === client.user.id &&
          m.embeds &&
          m.embeds.some((e) => e.title === PANEL_TITLE)
      );
      if (existing) {
        await existing.edit(payload).catch(() => {});
        console.log('[roomPanel] Da cap nhat bang dieu khien phong voice tai #' + ch.name);
        return existing;
      }
    }

    const sent = await ch.send(payload);
    console.log('[roomPanel] Da dang bang dieu khien phong voice moi tai #' + ch.name + ' (msg ' + sent.id + ')');
    return sent;
  } catch (err) {
    console.error('[roomPanel] Loi dang bang dieu khien:', err && err.message ? err.message : err);
    return null;
  }
}

function isRoomInteraction(interaction) {
  return Boolean(interaction && typeof interaction.customId === 'string' && interaction.customId.startsWith('room:'));
}

function formatPermError(err, actionLabel) {
  const code = err && err.code;
  if (code === 50013) {
    if (actionLabel === 'kick') {
      return '⚠️ Bot chưa có quyền **Move Members** cho role `NotiPeople` nên chưa đá người khỏi voice được! Bật quyền **Move Members** trong Server Settings > Roles > NotiPeople nhé.';
    }
    return '⚠️ Bot thiếu quyền chỉnh kênh voice (`Missing Permissions`). Kiểm tra lại quyền của role `NotiPeople` nhé!';
  }
  return '⚠️ Có lỗi khi thực hiện thao tác: `' + (err && err.message ? err.message : 'Unknown error') + '`';
}

function resolveUserTempVc(interaction, explicitVcId) {
  const guild = interaction.guild;
  const member = interaction.member;
  if (!guild || !member) {
    return { error: '❌ Lệnh này chỉ dùng được trong server!' };
  }

  let vc = null;
  if (explicitVcId) {
    vc = guild.channels.cache.get(explicitVcId) || null;
  } else if (member.voice && member.voice.channel) {
    vc = member.voice.channel;
  }

  if (!vc) {
    return {
      error:
        '❌ Bạn cần đang ngồi trong một **phòng voice tạo từ <#1579791314432692286>** thì mới dùng được bảng điều khiển này nhé!'
    };
  }

  if (!isManageableTempVc(vc)) {
    return {
      error:
        '🛡️ Phòng **' +
        vc.name +
        '** là kênh cố định của server nên không chỉnh sửa được! Hãy vào <#1579791314432692286> để tạo phòng riêng rồi tùy chỉnh thoải mái nhé.'
    };
  }

  return { vc };
}

async function handleInteraction(interaction, ctx) {
  const cid = interaction.customId;

  try {
    // ================= 1. BUTTON CLICKS =================
    if (interaction.isButton()) {
      // 1a. Xac nhan xoa phong / Huy
      if (cid === 'room:confirm:cancel') {
        await interaction.update({
          content: '✅ Đã hủy xóa phòng — anh em cứ quẩy tiếp nhé!',
          components: []
        });
        return;
      }

      if (cid.startsWith('room:confirm:delete:')) {
        const vcId = cid.split(':')[3];
        const check = resolveUserTempVc(interaction, vcId);
        if (check.error) {
          return interaction.update({ content: check.error, components: [] });
        }
        const vc = check.vc;
        if (!canManageRoom(vc, interaction.member)) {
          return interaction.update({
            content: '🚫 Chỉ **chủ phòng** (hoặc Admin) mới có quyền xóa phòng này!',
            components: []
          });
        }

        const roomName = vc.name;
        await interaction.update({
          content: '🗑️ Đang xóa phòng **' + roomName + '**...',
          components: []
        });

        if (ctx && ctx.voiceSpeak) {
          ctx.voiceSpeak.leaveGuild(interaction.guild.id, vc.id);
        }
        clearRoom(vc.id);
        await vc.delete('Chu phong xoa bang bang dieu khien room');
        logRoomAction(interaction, 'vừa **xóa phòng voice** `' + roomName + '`', ctx);
        return;
      }

      // 1b. 15 nut chinh tren bang dieu khien
      if (!cid.startsWith('room:btn:')) return;
      const action = cid.slice('room:btn:'.length);

      const check = resolveUserTempVc(interaction, null);
      if (check.error) {
        return interaction.reply({ content: check.error, flags: EPHEMERAL_FLAG });
      }
      const vc = check.vc;
      const ownerId = getRoomOwnerId(vc);

      // Nut CLAIM (👑 LẤY): ai trong phong cung bam duoc neu chu phong da roi di!
      if (action === 'claim') {
        if (ownerId === interaction.user.id) {
          return interaction.reply({
            content: '👑 Bạn đang là **chủ phòng** của **' + vc.name + '** sẵn rồi mà!',
            flags: EPHEMERAL_FLAG
          });
        }
        const ownerStillInside = Boolean(ownerId && vc.members && vc.members.has(ownerId));
        if (ownerStillInside && !isGuildAdmin(interaction.member)) {
          return interaction.reply({
            content:
              '❌ Chủ phòng hiện tại (<@' +
              ownerId +
              '>) vẫn đang ngồi trong phòng **' +
              vc.name +
              '** nên chưa lấy quyền được! Nhờ họ bấm **🔁 Chuyển giao** nhé.',
            flags: EPHEMERAL_FLAG
          });
        }

        roomOwners.set(vc.id, interaction.user.id);
        await ensureOwnerAndBotAccess(vc, interaction.user.id);
        logRoomAction(interaction, 'vừa **lấy quyền chủ phòng** **' + vc.name + '**', ctx);
        return interaction.reply({
          content: '👑 Bạn đã trở thành **chủ phòng mới** của **' + vc.name + '**!',
          flags: EPHEMERAL_FLAG
        });
      }

      // Tat ca 14 nut con lai yeu cau la chu phong hoac Admin
      if (!canManageRoom(vc, interaction.member)) {
        return interaction.reply({
          content:
            '🚫 Chỉ **chủ phòng**' +
            (ownerId ? ' (<@' + ownerId + '>)' : '') +
            ' mới chỉnh được phòng **' +
            vc.name +
            '**! Nếu chủ phòng đã rời đi, bấm nút **👑** để lấy quyền chủ phòng nhé.',
          flags: EPHEMERAL_FLAG
        });
      }

      // 1) ✏️ TÊN -> Modal doi ten
      if (action === 'name') {
        const modal = new ModalBuilder()
          .setCustomId('room:modal:name:' + vc.id)
          .setTitle('✏️ Đổi tên phòng Voice');

        const input = new TextInputBuilder()
          .setCustomId('room_name_input')
          .setLabel('Nhập tên phòng mới')
          .setPlaceholder('VD: 🎧 Chill Đêm Khuya, 🎮 Leo Rank Không Quạo...')
          .setValue(String(vc.name || '').slice(0, 90))
          .setMinLength(1)
          .setMaxLength(90)
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      // 2) 👥 GIỚI HẠN -> Modal gioi han so nguoi
      if (action === 'limit') {
        const modal = new ModalBuilder()
          .setCustomId('room:modal:limit:' + vc.id)
          .setTitle('👥 Giới hạn số người trong phòng');

        const input = new TextInputBuilder()
          .setCustomId('room_limit_input')
          .setLabel('Số người tối đa (0–99, nhập 0 = không giới hạn)')
          .setPlaceholder('0')
          .setValue(String(vc.userLimit || 0))
          .setMinLength(1)
          .setMaxLength(2)
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      // 3) 🔒 QUYỀN RIÊNG TƯ -> StringSelectMenu
      if (action === 'privacy') {
        const select = new StringSelectMenuBuilder()
          .setCustomId('room:select:privacy:' + vc.id)
          .setPlaceholder('Chọn chế độ riêng tư cho phòng ' + vc.name.slice(0, 40))
          .addOptions(
            {
              label: '🔒 Khóa phòng (Lock)',
              description: 'Người ngoài vẫn thấy phòng nhưng không tự vào được',
              value: 'lock'
            },
            {
              label: '🔓 Mở khóa (Unlock)',
              description: 'Ai cũng có thể vào phòng tự do',
              value: 'unlock'
            },
            {
              label: '👻 Ẩn phòng (Invisible)',
              description: 'Ẩn phòng khỏi danh sách, chỉ người được Tin cậy/Mời mới thấy',
              value: 'hide'
            },
            {
              label: '👁️ Hiện phòng (Visible)',
              description: 'Hiện phòng lại bình thường cho cả server thấy',
              value: 'show'
            }
          );

        return interaction.reply({
          content: '🔒 Chọn chế độ riêng tư cho **' + vc.name + '**:',
          components: [new ActionRowBuilder().addComponents(select)],
          flags: EPHEMERAL_FLAG
        });
      }

      // 4) 🕒 PHÒNG ĐỢI -> StringSelectMenu
      if (action === 'waiting') {
        const select = new StringSelectMenuBuilder()
          .setCustomId('room:select:waiting:' + vc.id)
          .setPlaceholder('Bật hoặc tắt chế độ Phòng Đợi')
          .addOptions(
            {
              label: '🕒 Bật chế độ Phòng Đợi',
              description: 'Khóa vào trực tiếp, gắn tag ⏳ — chỉ ai được Tin cậy/Mời mới vào',
              value: 'on'
            },
            {
              label: '✅ Tắt chế độ Phòng Đợi',
              description: 'Gỡ tag ⏳ và mở cửa cho anh em vào bình thường',
              value: 'off'
            }
          );

        return interaction.reply({
          content: '🕒 Chế độ **Phòng Đợi** cho **' + vc.name + '**:',
          components: [new ActionRowBuilder().addComponents(select)],
          flags: EPHEMERAL_FLAG
        });
      }

      // 5) 💬 TRÒ CHUYỆN -> StringSelectMenu
      if (action === 'chat') {
        const select = new StringSelectMenuBuilder()
          .setCustomId('room:select:chat:' + vc.id)
          .setPlaceholder('Tùy chỉnh khung chat chữ của phòng voice')
          .addOptions(
            {
              label: '💬 Mở khung chat phòng voice ngay',
              description: 'Gửi lối tắt dẫn thẳng vào khung chat tích hợp của phòng voice',
              value: 'open'
            },
            {
              label: '🔓 Bật chat chữ trong phòng',
              description: 'Cho phép mọi người nhắn tin trong khung chat voice',
              value: 'enable'
            },
            {
              label: '🔇 Tắt chat chữ trong phòng',
              description: 'Tạm khóa chat chữ trong phòng voice (trừ chủ phòng)',
              value: 'disable'
            }
          );

        return interaction.reply({
          content: '💬 Khung chat của phòng **' + vc.name + '** (<#' + vc.id + '>):',
          components: [new ActionRowBuilder().addComponents(select)],
          flags: EPHEMERAL_FLAG
        });
      }

      // 6–9 & 11–12 & 14: UserSelectMenu actions
      const userSelectConfigs = {
        trust: {
          prompt: '✅ Chọn thành viên để **Tin cậy** (được tự do vào phòng **' + vc.name + '** kể cả khi khóa/ẩn):',
          placeholder: 'Chọn người bạn muốn Tin cậy...'
        },
        untrust: {
          prompt: '❎ Chọn thành viên để **Bỏ tin cậy** khỏi phòng **' + vc.name + '**:',
          placeholder: 'Chọn người muốn gỡ quyền Tin cậy...'
        },
        invite: {
          prompt: '📩 Chọn thành viên để **Mời** vào phòng **' + vc.name + '** (tự mở quyền vào + tạo link mời):',
          placeholder: 'Chọn người muốn mời vào phòng...'
        },
        kick: {
          prompt: '👢 Chọn thành viên đang ngồi trong **' + vc.name + '** để **Đá** ra ngoài:',
          placeholder: 'Chọn người cần đá khỏi phòng...'
        },
        block: {
          prompt: '🚫 Chọn thành viên để **Chặn** không cho vào phòng **' + vc.name + '**:',
          placeholder: 'Chọn người cần chặn khỏi phòng...'
        },
        unblock: {
          prompt: '🔓 Chọn thành viên để **Bỏ chặn** cho phòng **' + vc.name + '**:',
          placeholder: 'Chọn người muốn gỡ chặn...'
        },
        transfer: {
          prompt: '🔁 Chọn thành viên để **Chuyển giao** quyền chủ phòng **' + vc.name + '**:',
          placeholder: 'Chọn chủ phòng mới...'
        }
      };

      if (userSelectConfigs[action]) {
        const cfg = userSelectConfigs[action];
        const menu = new UserSelectMenuBuilder()
          .setCustomId('room:user:' + action + ':' + vc.id)
          .setPlaceholder(cfg.placeholder)
          .setMinValues(1)
          .setMaxValues(1);

        return interaction.reply({
          content: cfg.prompt,
          components: [new ActionRowBuilder().addComponents(menu)],
          flags: EPHEMERAL_FLAG
        });
      }

      // 10) 🌐 KHU VỰC -> StringSelectMenu
      if (action === 'region') {
        const select = new StringSelectMenuBuilder()
          .setCustomId('room:select:region:' + vc.id)
          .setPlaceholder('Chọn khu vực máy chủ voice (hiện tại: ' + (vc.rtcRegion || 'Tự động') + ')')
          .addOptions(
            { label: '⚡ Tự động (Automatic)', description: 'Discord tự chọn máy chủ gần nhất', value: 'auto' },
            { label: '🇸🇬 Singapore', description: 'Ping thấp nhất cho anh em ở Việt Nam', value: 'singapore' },
            { label: '🇭🇰 Hong Kong', description: 'Dự phòng cực mượt khi Singapore lag', value: 'hongkong' },
            { label: '🇯🇵 Japan', description: 'Ổn định, ít rớt gói', value: 'japan' },
            { label: '🇦🇺 Sydney', description: 'Khu vực Úc', value: 'sydney' },
            { label: '🇺🇸 US West', description: 'Khu vực Mỹ (Bờ Tây)', value: 'us-west' },
            { label: '🇳🇱 Rotterdam', description: 'Khu vực Châu Âu', value: 'rotterdam' }
          );

        return interaction.reply({
          content: '🌐 Chọn khu vực máy chủ voice cho **' + vc.name + '**:',
          components: [new ActionRowBuilder().addComponents(select)],
          flags: EPHEMERAL_FLAG
        });
      }

      // 15) 🗑️ XÓA -> Confirm buttons
      if (action === 'delete') {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('room:confirm:delete:' + vc.id)
            .setLabel('Xác nhận xóa phòng ngay')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('room:confirm:cancel')
            .setLabel('Hủy')
            .setStyle(ButtonStyle.Secondary)
        );

        return interaction.reply({
          content: '⚠️ Bạn có chắc muốn **xóa ngay lập tức** phòng **' + vc.name + '** không?',
          components: [row],
          flags: EPHEMERAL_FLAG
        });
      }

      return;
    }

    // ================= 2. MODAL SUBMITS =================
    if (interaction.isModalSubmit()) {
      const parts = cid.split(':'); // room:modal:<action>:<vcId>
      const action = parts[2];
      const vcId = parts[3];

      const check = resolveUserTempVc(interaction, vcId);
      if (check.error) {
        return interaction.reply({ content: check.error, flags: EPHEMERAL_FLAG });
      }
      const vc = check.vc;
      if (!canManageRoom(vc, interaction.member)) {
        return interaction.reply({
          content: '🚫 Bạn không còn quyền chủ phòng của **' + vc.name + '** nữa!',
          flags: EPHEMERAL_FLAG
        });
      }

      if (action === 'name') {
        const newName = interaction.fields.getTextInputValue('room_name_input').trim();
        if (!newName) {
          return interaction.reply({ content: '❌ Tên phòng không được để trống!', flags: EPHEMERAL_FLAG });
        }
        const oldName = vc.name;
        try {
          await vc.setName(newName, 'Chu phong doi ten qua bang dieu khien');
          logRoomAction(interaction, 'vừa **đổi tên phòng** từ `' + oldName + '` → `' + newName + '`', ctx);
          return interaction.reply({
            content: '✏️ Đã đổi tên phòng thành **' + newName + '**!',
            flags: EPHEMERAL_FLAG
          });
        } catch (err) {
          return interaction.reply({ content: formatPermError(err, 'name'), flags: EPHEMERAL_FLAG });
        }
      }

      if (action === 'limit') {
        const raw = interaction.fields.getTextInputValue('room_limit_input').trim();
        const num = Number(raw);
        if (!Number.isInteger(num) || num < 0 || num > 99) {
          return interaction.reply({
            content: '❌ Hãy nhập một số nguyên từ **0 đến 99** (`0` = không giới hạn)!',
            flags: EPHEMERAL_FLAG
          });
        }
        try {
          await vc.setUserLimit(num, 'Chu phong doi gioi han so nguoi');
          const label = num === 0 ? 'Không giới hạn' : num + ' người';
          logRoomAction(
            interaction,
            'vừa chỉnh **giới hạn phòng** **' + vc.name + '** thành `' + label + '`',
            ctx
          );
          return interaction.reply({
            content: '👥 Đã chỉnh giới hạn phòng **' + vc.name + '** thành **' + label + '**!',
            flags: EPHEMERAL_FLAG
          });
        } catch (err) {
          return interaction.reply({ content: formatPermError(err, 'limit'), flags: EPHEMERAL_FLAG });
        }
      }

      return;
    }

    // ================= 3. STRING SELECT MENUS =================
    if (interaction.isStringSelectMenu()) {
      const parts = cid.split(':'); // room:select:<action>:<vcId>
      const action = parts[2];
      const vcId = parts[3];
      const val = interaction.values && interaction.values[0];

      const check = resolveUserTempVc(interaction, vcId);
      if (check.error) {
        return interaction.update({ content: check.error, components: [] });
      }
      const vc = check.vc;
      if (!canManageRoom(vc, interaction.member)) {
        return interaction.update({
          content: '🚫 Bạn không phải chủ phòng của **' + vc.name + '**!',
          components: []
        });
      }

      const everyoneId = interaction.guild.roles.everyone.id;
      const ownerId = getRoomOwnerId(vc);

      if (action === 'privacy') {
        try {
          await ensureOwnerAndBotAccess(vc, ownerId);
          let msg = '';
          if (val === 'lock') {
            await vc.permissionOverwrites.edit(everyoneId, { Connect: false, ViewChannel: null });
            msg = '🔒 Đã **khóa phòng** **' + vc.name + '** — chỉ người được Tin cậy/Mời mới vào được!';
          } else if (val === 'unlock') {
            await vc.permissionOverwrites.edit(everyoneId, { Connect: null, ViewChannel: null });
            msg = '🔓 Đã **mở khóa phòng** **' + vc.name + '** — ai cũng vào tự do được rồi!';
          } else if (val === 'hide') {
            await vc.permissionOverwrites.edit(everyoneId, { ViewChannel: false, Connect: false });
            msg = '👻 Đã **ẩn phòng** **' + vc.name + '** khỏi danh sách kênh của server!';
          } else if (val === 'show') {
            await vc.permissionOverwrites.edit(everyoneId, { ViewChannel: null });
            msg = '👁️ Đã **hiện lại phòng** **' + vc.name + '** cho cả server thấy!';
          }
          logRoomAction(interaction, 'vừa chỉnh **quyền riêng tư** (`' + val + '`) phòng **' + vc.name + '**', ctx);
          return interaction.update({ content: msg, components: [] });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'privacy'), components: [] });
        }
      }

      if (action === 'waiting') {
        try {
          await ensureOwnerAndBotAccess(vc, ownerId);
          const cleanName = vc.name.replace(/^⏳\s*/, '').trim() || vc.name;
          if (val === 'on') {
            await vc.permissionOverwrites.edit(everyoneId, { ViewChannel: true, Connect: false });
            if (!vc.name.startsWith('⏳')) {
              await vc.setName(('⏳ ' + cleanName).slice(0, 90)).catch(() => {});
            }
            logRoomAction(interaction, 'vừa **bật Phòng Đợi** cho phòng **' + cleanName + '**', ctx);
            return interaction.update({
              content:
                '🕒 Đã **bật chế độ Phòng Đợi** cho **' +
                vc.name +
                '** — người ngoài thấy phòng nhưng phải được bạn bấm **✅ Tin cậy** hoặc **📩 Mời** mới vào được!',
              components: []
            });
          } else {
            await vc.permissionOverwrites.edit(everyoneId, { Connect: null, ViewChannel: null });
            if (vc.name.startsWith('⏳')) {
              await vc.setName(cleanName).catch(() => {});
            }
            logRoomAction(interaction, 'vừa **tắt Phòng Đợi** cho phòng **' + cleanName + '**', ctx);
            return interaction.update({
              content: '✅ Đã **tắt chế độ Phòng Đợi** — phòng **' + cleanName + '** đã mở cửa bình thường!',
              components: []
            });
          }
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'waiting'), components: [] });
        }
      }

      if (action === 'chat') {
        try {
          if (val === 'open') {
            await vc
              .send({
                content: '💬 <@' + interaction.user.id + '> vừa mở khung chat của phòng voice **' + vc.name + '**!'
              })
              .catch(() => {});
            return interaction.update({
              content: '💬 Bấm vào đây để mở nhanh khung chat của phòng: <#' + vc.id + '>!',
              components: []
            });
          }
          await ensureOwnerAndBotAccess(vc, ownerId);
          if (val === 'enable') {
            await vc.permissionOverwrites.edit(everyoneId, { SendMessages: null });
            logRoomAction(interaction, 'vừa **bật chat chữ** trong phòng **' + vc.name + '**', ctx);
            return interaction.update({
              content: '🔓 Đã **bật chat chữ** trong phòng <#' + vc.id + '>!',
              components: []
            });
          } else if (val === 'disable') {
            await vc.permissionOverwrites.edit(everyoneId, { SendMessages: false });
            logRoomAction(interaction, 'vừa **tắt chat chữ** trong phòng **' + vc.name + '**', ctx);
            return interaction.update({
              content: '🔇 Đã **tắt chat chữ** trong phòng <#' + vc.id + '> (chủ phòng vẫn nhắn được)!',
              components: []
            });
          }
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'chat'), components: [] });
        }
      }

      if (action === 'region') {
        try {
          const regionVal = val === 'auto' ? null : val;
          await vc.setRTCRegion(regionVal, 'Chu phong doi khu vuc may chu voice');
          logRoomAction(interaction, 'vừa đổi **khu vực voice** phòng **' + vc.name + '** sang `' + val + '`', ctx);
          return interaction.update({
            content:
              '🌐 Đã chuyển khu vực máy chủ voice của **' +
              vc.name +
              '** sang **' +
              (val === 'auto' ? 'Tự động (Auto)' : val.toUpperCase()) +
              '**!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'region'), components: [] });
        }
      }

      return;
    }

    // ================= 4. USER SELECT MENUS =================
    if (interaction.isUserSelectMenu()) {
      const parts = cid.split(':'); // room:user:<action>:<vcId>
      const action = parts[2];
      const vcId = parts[3];
      const targetId = interaction.values && interaction.values[0];

      const check = resolveUserTempVc(interaction, vcId);
      if (check.error) {
        return interaction.update({ content: check.error, components: [] });
      }
      const vc = check.vc;
      if (!canManageRoom(vc, interaction.member)) {
        return interaction.update({
          content: '🚫 Bạn không phải chủ phòng của **' + vc.name + '**!',
          components: []
        });
      }

      const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
      if (!targetMember) {
        return interaction.update({ content: '❌ Không tìm thấy thành viên này trong server!', components: [] });
      }

      const meId = interaction.guild.members.me && interaction.guild.members.me.id;

      // ✅ TIN CẬY
      if (action === 'trust') {
        try {
          await vc.permissionOverwrites.edit(targetId, {
            ViewChannel: true,
            Connect: true,
            Speak: true
          });
          logRoomAction(
            interaction,
            'vừa **Tin cậy** <@' + targetId + '> trong phòng **' + vc.name + '**',
            ctx
          );
          return interaction.update({
            content: '✅ Đã thêm <@' + targetId + '> vào danh sách **Tin cậy** của phòng **' + vc.name + '**!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'trust'), components: [] });
        }
      }

      // ❎ KHÔNG TIN CẬY
      if (action === 'untrust') {
        if (targetId === interaction.user.id || targetId === meId) {
          return interaction.update({
            content: '❌ Không thể gỡ quyền Tin cậy của chính bạn hoặc bot!',
            components: []
          });
        }
        try {
          await vc.permissionOverwrites.delete(targetId).catch(async () => {
            await vc.permissionOverwrites.edit(targetId, { ViewChannel: null, Connect: null, Speak: null });
          });
          logRoomAction(
            interaction,
            'vừa **Bỏ tin cậy** <@' + targetId + '> tại phòng **' + vc.name + '**',
            ctx
          );
          return interaction.update({
            content: '❎ Đã gỡ quyền **Tin cậy** của <@' + targetId + '> ở phòng **' + vc.name + '**!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'untrust'), components: [] });
        }
      }

      // 📩 MỜI
      if (action === 'invite') {
        try {
          await vc.permissionOverwrites.edit(targetId, {
            ViewChannel: true,
            Connect: true,
            Speak: true
          });
          const invite = await vc
            .createInvite({ maxAge: 86400, maxUses: 5, reason: 'Moi vao phong voice' })
            .catch(() => null);
          const inviteUrl = invite ? invite.url : '<#' + vc.id + '>';

          let dmSent = false;
          if (!targetMember.user.bot) {
            await targetMember
              .send(
                '📩 **' +
                  interaction.user.username +
                  '** vừa mời bạn vào phòng voice **' +
                  vc.name +
                  '** tại **' +
                  interaction.guild.name +
                  '**!\n👉 Vào ngay: ' +
                  inviteUrl
              )
              .then(() => {
                dmSent = true;
              })
              .catch(() => {
                dmSent = false;
              });
          }

          logRoomAction(interaction, 'vừa **mời** <@' + targetId + '> vào phòng **' + vc.name + '**', ctx);
          return interaction.update({
            content:
              '📩 Đã mở cửa phòng **' +
              vc.name +
              '** cho <@' +
              targetId +
              '>!' +
              (dmSent
                ? ' *(Đã gửi tin nhắn mời qua DM)*'
                : '\n*(Người này đang khóa DM — bạn copy link này gửi họ nhé: ' + inviteUrl + ')*'),
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'invite'), components: [] });
        }
      }

      // 👢 ĐÁ
      if (action === 'kick') {
        if (targetId === interaction.user.id) {
          return interaction.update({ content: '😅 Tự đá chính mình làm gì bro!', components: [] });
        }
        if (targetId === meId) {
          if (ctx && ctx.voiceSpeak) {
            ctx.voiceSpeak.leaveGuild(interaction.guild.id, vc.id);
          }
          return interaction.update({ content: '👋 Ok bot tự rời phòng **' + vc.name + '** ngay!', components: [] });
        }
        if (!targetMember.voice || targetMember.voice.channelId !== vc.id) {
          return interaction.update({
            content: '❌ <@' + targetId + '> hiện không ngồi trong phòng **' + vc.name + '**!',
            components: []
          });
        }
        try {
          await targetMember.voice.disconnect('Bi chu phong da khoi phong voice');
          logRoomAction(interaction, 'vừa **đá** <@' + targetId + '> khỏi phòng **' + vc.name + '**', ctx);
          return interaction.update({
            content: '👢 Đã đá <@' + targetId + '> khỏi phòng **' + vc.name + '**!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'kick'), components: [] });
        }
      }

      // 🚫 CHẶN
      if (action === 'block') {
        if (targetId === interaction.user.id || targetId === meId) {
          return interaction.update({
            content: '❌ Không thể chặn chính bạn hoặc bot **NotiPeople**!',
            components: []
          });
        }
        try {
          await vc.permissionOverwrites.edit(targetId, {
            Connect: false,
            ViewChannel: false
          });
          let kickedNote = '';
          if (targetMember.voice && targetMember.voice.channelId === vc.id) {
            await targetMember.voice
              .disconnect('Bi chu phong chan khoi phong voice')
              .then(() => {
                kickedNote = ' và đã đẩy ra khỏi phòng!';
              })
              .catch(() => {
                kickedNote =
                  ' *(Lưu ý: người này đang ngồi sẵn trong phòng — bật quyền **Move Members** cho bot để tự đẩy ra luôn nhé!)*';
              });
          }
          logRoomAction(interaction, 'vừa **chặn** <@' + targetId + '> khỏi phòng **' + vc.name + '**', ctx);
          return interaction.update({
            content: '🚫 Đã **chặn** <@' + targetId + '> vào phòng **' + vc.name + '**' + kickedNote,
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'block'), components: [] });
        }
      }

      // 🔓 BỎ CHẶN
      if (action === 'unblock') {
        try {
          await vc.permissionOverwrites.delete(targetId).catch(async () => {
            await vc.permissionOverwrites.edit(targetId, { Connect: null, ViewChannel: null });
          });
          logRoomAction(interaction, 'vừa **bỏ chặn** <@' + targetId + '> ở phòng **' + vc.name + '**', ctx);
          return interaction.update({
            content: '🔓 Đã **bỏ chặn** <@' + targetId + '> cho phòng **' + vc.name + '**!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'unblock'), components: [] });
        }
      }

      // 🔁 CHUYỂN GIAO
      if (action === 'transfer') {
        if (targetMember.user.bot) {
          return interaction.update({
            content: '❌ Không thể chuyển giao chủ phòng cho bot được!',
            components: []
          });
        }
        if (targetId === interaction.user.id) {
          return interaction.update({
            content: '👑 Bạn đang là chủ phòng sẵn rồi!',
            components: []
          });
        }
        try {
          roomOwners.set(vc.id, targetId);
          await ensureOwnerAndBotAccess(vc, targetId);
          logRoomAction(
            interaction,
            'vừa **chuyển giao chủ phòng** **' + vc.name + '** cho <@' + targetId + '>',
            ctx
          );
          return interaction.update({
            content: '🔁 Đã chuyển giao quyền **chủ phòng** **' + vc.name + '** cho <@' + targetId + '>!',
            components: []
          });
        } catch (err) {
          return interaction.update({ content: formatPermError(err, 'transfer'), components: [] });
        }
      }
    }
  } catch (err) {
    console.error('[roomPanel] Loi xu ly tuong tac:', err && err.message ? err.message : err);
    try {
      const errText = '⚠️ Có lỗi nhỏ khi xử lý bảng điều khiển phòng, thử lại nhé!';
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: errText, flags: EPHEMERAL_FLAG });
      } else {
        await interaction.reply({ content: errText, flags: EPHEMERAL_FLAG });
      }
    } catch (_) {}
  }
}

module.exports = {
  ROOM_PANEL_CHANNEL_ID,
  buildPanelPayload,
  ensurePanelInChannel,
  isRoomInteraction,
  handleInteraction,
  trackRoomJoin,
  clearRoom,
  seedExistingRooms
};
