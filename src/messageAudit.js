'use strict';

/**
 * He thong theo doi tin nhan bi xoa (Message Delete Audit + Media/File Recovery):
 *  - Luu dem tin nhan gan day trong RAM (toi da 800 tin) + tai truoc Buffer anh/video/file text (<= 10MB, tong RAM <= 45MB)
 *  - Khi tin nhan bi xoa (don le hoac xoa hang loat):
 *      1) Tra cuu Guild Audit Log (AuditLogEvent.MessageDelete) de biet AI XOA (Tu xoa hay Mod/Admin xoa)
 *      2) Re-upload truc tiep file text, anh, video, am thanh da xoa vao #🗑️│log-xóa-tin-nhắn de KHONG BI 404
 *      3) Hien thi trich doan noi dung file text (.txt/.json/.md/.js/.py/...) ngay trong Embed
 *  - Ho tro lenh /checkxoa [kenh] [so_luong] de tra cuu nhanh lich su xoa gan nhat!
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  AttachmentBuilder,
  AuditLogEvent,
  PermissionFlagsBits,
  MessageFlags
} = require('discord.js');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;
const DELETE_LOG_CHANNEL_ID = process.env.DELETE_LOG_CHANNEL_ID || '1579892889108881550';

const MAX_CACHED_MESSAGES = 800;
const MAX_DELETED_HISTORY = 60;
const MAX_SINGLE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FALLBACK_FETCH_BYTES = 18 * 1024 * 1024;
const MAX_TOTAL_MEDIA_BYTES = 45 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.json', '.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.cs',
  '.html', '.css', '.scss', '.xml', '.csv', '.log', '.yml', '.yaml', '.ini', '.env', '.sql', '.sh', '.bat'
]);

const msgCache = new Map();
const mediaQueue = [];
let totalMediaBytes = 0;

const deletedHistory = new Map();
const auditCountTracker = new Map();

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function extOf(filename) {
  const s = String(filename || '').toLowerCase();
  const idx = s.lastIndexOf('.');
  return idx >= 0 ? s.slice(idx) : '';
}

function classifyAttachment(name, contentType) {
  const ct = String(contentType || '').toLowerCase();
  const ext = extOf(name);
  if (ct.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'].includes(ext)) {
    return { kind: 'image', icon: '🖼️', label: 'Ảnh' };
  }
  if (ct.startsWith('video/') || ['.mp4', '.mov', '.webm', '.mkv', '.avi'].includes(ext)) {
    return { kind: 'video', icon: '🎬', label: 'Video' };
  }
  if (ct.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.m4a', '.flac'].includes(ext)) {
    return { kind: 'audio', icon: '🎵', label: 'Âm thanh' };
  }
  if (ct.startsWith('text/') || ct.includes('json') || TEXT_EXTENSIONS.has(ext)) {
    return { kind: 'text', icon: '📄', label: 'File văn bản' };
  }
  return { kind: 'file', icon: '📦', label: 'Tệp đính kèm' };
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / (1024 * 1024)).toFixed(2) + ' MB';
}

function evictMediaIfNeeded(incomingBytes) {
  while (totalMediaBytes + incomingBytes > MAX_TOTAL_MEDIA_BYTES && mediaQueue.length > 0) {
    const oldest = mediaQueue.shift();
    const entry = msgCache.get(oldest.msgId);
    if (entry && entry.attachments && entry.attachments[oldest.attIdx]) {
      entry.attachments[oldest.attIdx].buffer = null;
    }
    totalMediaBytes = Math.max(0, totalMediaBytes - oldest.bytes);
  }
}

function trimMsgCache() {
  while (msgCache.size > MAX_CACHED_MESSAGES) {
    const oldestKey = msgCache.keys().next().value;
    const oldEntry = msgCache.get(oldestKey);
    if (oldEntry && Array.isArray(oldEntry.attachments)) {
      for (const a of oldEntry.attachments) {
        if (a.buffer) {
          totalMediaBytes = Math.max(0, totalMediaBytes - a.buffer.length);
          a.buffer = null;
        }
      }
    }
    msgCache.delete(oldestKey);
  }
}

async function fetchBufferSafe(url, maxBytes) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const cl = Number(res.headers.get('content-length') || 0);
    if (cl > maxBytes) return null;
    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength > maxBytes) return null;
    return Buffer.from(arrBuf);
  } catch (_) {
    return null;
  }
}

function extractTextPreview(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length === 0) return '';
  try {
    const sample = buf.subarray(0, Math.min(buf.length, 1024));
    if (sample.includes(0)) return '';
    const txt = buf.toString('utf8').replace(/```/g, "'''").trim();
    if (!txt) return '';
    return txt.length > 650 ? txt.slice(0, 650) + '\n... (đã rút gọn, tải file gốc đính kèm để xem đủ)' : txt;
  } catch (_) {
    return '';
  }
}

function trackMessageCreate(message) {
  try {
    if (!message || !message.guild || !message.id) return;
    if (message.channelId === DELETE_LOG_CHANNEL_ID) return;
    if (message.author && message.author.bot) return;

    const attachments = [];
    if (message.attachments && message.attachments.size > 0) {
      for (const att of message.attachments.values()) {
        const meta = classifyAttachment(att.name, att.contentType);
        attachments.push({
          name: att.name || 'file',
          contentType: att.contentType || '',
          size: att.size || 0,
          url: att.url,
          kind: meta.kind,
          icon: meta.icon,
          label: meta.label,
          buffer: null,
          textPreview: ''
        });
      }
    }

    const stickers = [];
    if (message.stickers && message.stickers.size > 0) {
      for (const st of message.stickers.values()) {
        stickers.push(st.name || 'Sticker');
      }
    }

    const entry = {
      id: message.id,
      guildId: message.guild.id,
      channelId: message.channelId,
      authorId: message.author ? message.author.id : null,
      authorTag: message.author ? message.author.tag || message.author.username : 'Không rõ',
      authorAvatar:
        message.author && typeof message.author.displayAvatarURL === 'function'
          ? message.author.displayAvatarURL({ size: 128 })
          : null,
      content: message.content || '',
      createdTimestamp: message.createdTimestamp || Date.now(),
      attachments,
      stickers
    };

    msgCache.set(message.id, entry);
    trimMsgCache();

    attachments.forEach((att, idx) => {
      if (att.size > 0 && att.size <= MAX_SINGLE_FILE_BYTES && att.url) {
        fetchBufferSafe(att.url, MAX_SINGLE_FILE_BYTES)
          .then((buf) => {
            if (!buf) return;
            const current = msgCache.get(message.id);
            if (!current || !current.attachments[idx]) return;
            evictMediaIfNeeded(buf.length);
            current.attachments[idx].buffer = buf;
            if (att.kind === 'text') {
              current.attachments[idx].textPreview = extractTextPreview(buf);
            }
            totalMediaBytes += buf.length;
            mediaQueue.push({ msgId: message.id, attIdx: idx, bytes: buf.length });
          })
          .catch(() => {});
      }
    });
  } catch (err) {
    console.warn('[audit] Loi cache tin nhan:', err && err.message ? err.message : err);
  }
}

function trackMessageUpdate(oldMessage, newMessage) {
  try {
    if (!newMessage || !newMessage.id) return;
    const cached = msgCache.get(newMessage.id);
    if (cached && typeof newMessage.content === 'string') {
      cached.content = newMessage.content;
    }
  } catch (_) {}
}

async function resolveDeleter(guild, authorId, channelId) {
  if (!guild) return { status: 'unknown', label: 'Không rõ' };

  const me = guild.members && guild.members.me;
  if (me && me.permissions && !me.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
    return {
      status: 'no_perm',
      label: authorId
        ? '<@' + authorId + '> *(hoặc Mod — bật quyền **View Audit Log** cho bot để phân biệt chính xác)*'
        : 'Không rõ *(cần bật quyền View Audit Log)*'
    };
  }

  try {
    await sleep(650);
    const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.MessageDelete, limit: 6 });
    const now = Date.now();

    for (const entry of logs.entries.values()) {
      const targetId = entry.target && entry.target.id;
      const extraChannelId = entry.extra && entry.extra.channel && entry.extra.channel.id;
      const count = (entry.extra && entry.extra.count) || 1;
      const trackKey = guild.id + ':' + entry.id;
      const prevCount = auditCountTracker.get(trackKey) || 0;
      const isRecent = now - entry.createdTimestamp < 8000;
      const countIncreased = count > prevCount;

      if (
        (!authorId || targetId === authorId) &&
        (!extraChannelId || extraChannelId === channelId) &&
        (isRecent || countIncreased)
      ) {
        auditCountTracker.set(trackKey, count);
        if (auditCountTracker.size > 200) {
          auditCountTracker.delete(auditCountTracker.keys().next().value);
        }
        const exec = entry.executor;
        if (exec) {
          return {
            status: 'mod',
            executorId: exec.id,
            executorTag: exec.tag || exec.username,
            label: '<@' + exec.id + '> *(Mod/Admin xóa)*'
          };
        }
      }
    }
  } catch (_) {
    return {
      status: 'no_perm',
      label: authorId ? '<@' + authorId + '> *(không đọc được Audit Log)*' : 'Không rõ'
    };
  }

  if (authorId) {
    return {
      status: 'self',
      executorId: authorId,
      label: '<@' + authorId + '> *(Tự xóa tin nhắn của mình)*'
    };
  }
  return { status: 'unknown', label: 'Không rõ người xóa' };
}

function recordDeleted(guildId, rec) {
  let list = deletedHistory.get(guildId);
  if (!list) {
    list = [];
    deletedHistory.set(guildId, list);
  }
  list.unshift(rec);
  if (list.length > MAX_DELETED_HISTORY) {
    list.length = MAX_DELETED_HISTORY;
  }
}

async function handleMessageDelete(message, client, hasMessageContentIntent) {
  try {
    if (!message || !message.guild) return;
    if (message.channelId === DELETE_LOG_CHANNEL_ID) return;
    if (message.author && message.author.bot) return;

    const guild = message.guild;
    const cached = msgCache.get(message.id) || null;
    if (cached) {
      msgCache.delete(message.id);
    }

    const authorId = (cached && cached.authorId) || (message.author && message.author.id) || null;
    const authorTag =
      (cached && cached.authorTag) ||
      (message.author && (message.author.tag || message.author.username)) ||
      'Không rõ (tin nhắn cũ trước lúc bot bật)';
    const authorAvatar =
      (cached && cached.authorAvatar) ||
      (message.author && typeof message.author.displayAvatarURL === 'function'
        ? message.author.displayAvatarURL({ size: 128 })
        : null);

    const content = (cached && cached.content) || message.content || '';
    const createdTs = (cached && cached.createdTimestamp) || message.createdTimestamp || Date.now();
    const deletedTs = Date.now();

    const atts =
      cached && cached.attachments && cached.attachments.length > 0
        ? cached.attachments
        : message.attachments && message.attachments.size > 0
          ? Array.from(message.attachments.values()).map((a) => {
              const meta = classifyAttachment(a.name, a.contentType);
              return {
                name: a.name || 'file',
                contentType: a.contentType || '',
                size: a.size || 0,
                url: a.url,
                kind: meta.kind,
                icon: meta.icon,
                label: meta.label,
                buffer: null,
                textPreview: ''
              };
            })
          : [];

    const stickers = (cached && cached.stickers) || [];

    for (const a of atts) {
      if (!a.buffer && a.url && a.size <= MAX_FALLBACK_FETCH_BYTES) {
        const buf = await fetchBufferSafe(a.url, MAX_FALLBACK_FETCH_BYTES);
        if (buf) {
          a.buffer = buf;
          if (a.kind === 'text' && !a.textPreview) {
            a.textPreview = extractTextPreview(buf);
          }
        }
      }
      if (a.buffer) {
        totalMediaBytes = Math.max(0, totalMediaBytes - a.buffer.length);
      }
    }

    const deleter = await resolveDeleter(guild, authorId, message.channelId);

    const uploadFiles = [];
    let uploadSum = 0;
    const textPreviews = [];
    const attLines = [];

    for (const a of atts) {
      attLines.push(a.icon + ' **' + a.label + ':** `' + a.name + '` (' + formatBytes(a.size) + ')');
      if (a.textPreview) {
        textPreviews.push('📄 **Nội dung `' + a.name + '`:**\n```\n' + a.textPreview + '\n```');
      }
      if (a.buffer && uploadFiles.length < 10 && uploadSum + a.buffer.length <= 22 * 1024 * 1024) {
        uploadFiles.push(new AttachmentBuilder(a.buffer, { name: a.name }));
        uploadSum += a.buffer.length;
      }
    }

    let bodyText = content
      ? content.length > 1800
        ? content.slice(0, 1800) + '… *(đã rút gọn)*'
        : content
      : !hasMessageContentIntent && !cached && atts.length === 0
        ? '*(⚠️ Chưa bật **Message Content Intent** trong Discord Developer Portal nên bot chưa đọc được nội dung chữ/file!)*'
        : atts.length > 0 || stickers.length > 0
          ? '*(Không có chữ — chỉ gửi tệp/media bên dưới)*'
          : '*(Tin nhắn gửi trước khi bot khởi động nên không có trong bộ nhớ đệm)*';

    const descLines = [
      '👤 **Người gửi:** ' + (authorId ? '<@' + authorId + '> (`' + authorTag + '`)' : '`' + authorTag + '`'),
      '🗑️ **Người xóa:** ' + deleter.label,
      '📍 **Kênh:** <#' +
        message.channelId +
        '> • 🕒 Gửi <t:' +
        Math.floor(createdTs / 1000) +
        ':R> • Xóa <t:' +
        Math.floor(deletedTs / 1000) +
        ':T>',
      '',
      '💬 **Nội dung tin nhắn:**',
      '>>> ' + bodyText
    ];

    if (stickers.length > 0) {
      descLines.push('', '🏷️ **Sticker:** ' + stickers.map((s) => '`' + s + '`').join(', '));
    }
    if (attLines.length > 0) {
      descLines.push('', '📎 **Tệp đính kèm (' + attLines.length + '):**', ...attLines);
    }
    if (textPreviews.length > 0) {
      descLines.push('', textPreviews.slice(0, 2).join('\n'));
    }

    const embed = new EmbedBuilder()
      .setColor(deleter.status === 'mod' ? 0xe67e22 : 0xed4245)
      .setTitle('🗑️ PHÁT HIỆN TIN NHẮN BỊ XÓA')
      .setDescription(descLines.join('\n').slice(0, 4050))
      .setFooter({ text: 'ID tin nhắn: ' + message.id + ' • Gõ /checkxoa để tra cứu lại bất cứ lúc nào' })
      .setTimestamp(deletedTs);

    if (authorAvatar) {
      embed.setThumbnail(authorAvatar);
    }

    const firstImg = atts.find((a) => a.kind === 'image' && a.buffer);
    if (firstImg) {
      embed.setImage('attachment://' + firstImg.name);
    }

    let logMsgUrl = null;
    let savedUrls = [];

    const logCh = await client.channels.fetch(DELETE_LOG_CHANNEL_ID).catch(() => null);
    if (logCh && typeof logCh.send === 'function') {
      const sent = await logCh
        .send({
          embeds: [embed],
          files: uploadFiles,
          allowedMentions: { parse: [] }
        })
        .catch(async () => {
          return logCh
            .send({
              embeds: [embed],
              allowedMentions: { parse: [] }
            })
            .catch(() => null);
        });

      if (sent) {
        logMsgUrl = sent.url;
        if (sent.attachments && sent.attachments.size > 0) {
          savedUrls = Array.from(sent.attachments.values()).map((a) => ({
            name: a.name,
            url: a.url,
            kind: classifyAttachment(a.name, a.contentType).icon
          }));
        }
      }
    }

    recordDeleted(guild.id, {
      id: message.id,
      channelId: message.channelId,
      authorId,
      authorTag,
      deleterLabel: deleter.label,
      content: content || '',
      attSummary: attLines,
      textPreview: textPreviews[0] || '',
      savedUrls,
      logMsgUrl,
      deletedTs
    });

    console.log(
      '[audit] Tin nhan bi xoa tai #' +
        message.channelId +
        ' boi ' +
        (deleter.executorTag || authorTag) +
        ' (' +
        atts.length +
        ' file)'
    );
  } catch (err) {
    console.error('[audit] Loi xu ly messageDelete:', err && err.message ? err.message : err);
  }
}

async function handleMessageDeleteBulk(messages, channel, client) {
  try {
    if (!messages || !channel || !channel.guild) return;
    if (channel.id === DELETE_LOG_CHANNEL_ID) return;

    const lines = [];
    for (const msg of messages.values()) {
      const cached = msgCache.get(msg.id);
      if (cached) {
        msgCache.delete(msg.id);
        const attTag = cached.attachments.length > 0 ? ' [' + cached.attachments.length + ' file]' : '';
        lines.push(
          '• <@' +
            cached.authorId +
            '>: ' +
            (cached.content ? cached.content.slice(0, 100) : '*(file/media)*') +
            attTag
        );
      }
    }

    const logCh = await client.channels.fetch(DELETE_LOG_CHANNEL_ID).catch(() => null);
    if (!logCh) return;

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle('🧹 XÓA HÀNG LOẠT ' + messages.size + ' TIN NHẮN')
      .setDescription(
        '📍 **Kênh:** <#' +
          channel.id +
          '> • ⏰ <t:' +
          Math.floor(Date.now() / 1000) +
          ':T>\n\n' +
          (lines.length > 0
            ? lines.slice(0, 15).join('\n')
            : '*(Các tin nhắn này được gửi trước khi bot bật nên không nằm trong bộ nhớ đệm)*')
      )
      .setTimestamp();

    await logCh.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
  } catch (_) {}
}

function buildAuditCommands() {
  return [
    new SlashCommandBuilder()
      .setName('checkxoa')
      .setDescription('Kiểm tra tin nhắn, file text, ảnh, video vừa bị xóa và xem ai đã xóa!')
      .addChannelOption((opt) =>
        opt.setName('kenh').setDescription('Lọc theo 1 kênh cụ thể (để trống = toàn server)').setRequired(false)
      )
      .addIntegerOption((opt) =>
        opt
          .setName('so_luong')
          .setDescription('Số tin nhắn bị xóa gần nhất cần xem (1–5, mặc định: 3)')
          .setMinValue(1)
          .setMaxValue(5)
          .setRequired(false)
      )
  ];
}

async function handleCheckXoa(interaction) {
  const guild = interaction.guild;
  if (!guild) {
    return interaction.reply({ content: '❌ Lệnh này chỉ dùng trong server!', flags: EPHEMERAL_FLAG });
  }

  const filterCh = interaction.options.getChannel('kenh');
  const limit = interaction.options.getInteger('so_luong') || 3;

  const all = deletedHistory.get(guild.id) || [];
  const list = filterCh ? all.filter((r) => r.channelId === filterCh.id) : all;

  if (list.length === 0) {
    return interaction.reply({
      content:
        '✨ Chưa ghi nhận tin nhắn nào bị xóa' +
        (filterCh ? ' tại <#' + filterCh.id + '>' : '') +
        ' kể từ lúc bot khởi động! *(Mọi tin nhắn xóa mới sẽ tự lưu tại <#' +
        DELETE_LOG_CHANNEL_ID +
        '>)*',
      flags: EPHEMERAL_FLAG
    });
  }

  const slice = list.slice(0, limit);
  const blocks = slice.map((r, idx) => {
    const textPart = r.content
      ? '> ' + (r.content.length > 260 ? r.content.slice(0, 260) + '…' : r.content).replace(/\n/g, '\n> ')
      : '> *(Không có chữ — chỉ gửi file/media)*';
    const filePart =
      r.savedUrls && r.savedUrls.length > 0
        ? '\n📎 **File đã khôi phục:** ' + r.savedUrls.map((f) => f.kind + ' [' + f.name + '](' + f.url + ')').join(' • ')
        : r.attSummary && r.attSummary.length > 0
          ? '\n' + r.attSummary.join('\n')
          : '';
    const jump = r.logMsgUrl ? ' • [Xem bản đầy đủ](' + r.logMsgUrl + ')' : '';

    return (
      '**#' +
      (idx + 1) +
      '** tại <#' +
      r.channelId +
      '> (<t:' +
      Math.floor(r.deletedTs / 1000) +
      ':R>)' +
      jump +
      '\n👤 Gửi: ' +
      (r.authorId ? '<@' + r.authorId + '>' : '`' + r.authorTag + '`') +
      ' • 🗑️ Xóa: ' +
      r.deleterLabel +
      '\n' +
      textPart +
      filePart
    );
  });

  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setTitle('🕵️ TRA CỨU TIN NHẮN BỊ XÓA' + (filterCh ? ' — #' + filterCh.name : ' — TOÀN SERVER'))
    .setDescription(blocks.join('\n\n────────────────\n\n').slice(0, 4050))
    .setFooter({ text: 'Toàn bộ ảnh, video và file gốc đã được lưu lại tại #🗑️│log-xóa-tin-nhắn' });

  return interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
}

module.exports = {
  DELETE_LOG_CHANNEL_ID,
  trackMessageCreate,
  trackMessageUpdate,
  handleMessageDelete,
  handleMessageDeleteBulk,
  buildAuditCommands,
  handleCheckXoa
};
