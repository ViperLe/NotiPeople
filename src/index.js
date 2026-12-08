'use strict';

const http = require('http');
const { Client, GatewayIntentBits, ChannelType, PermissionsBitField } = require('discord.js');
const { loadConfig } = require('./config');
const { classify, stripMarkdown, spokenNameOf, nameOf } = require('./voiceLogic');
const { sendVoiceNotify, resolveNotifyChannel } = require('./notify');
const voiceSpeak = require('./voiceSpeak');
const voiceStats = require('./voiceStats');
const commands = require('./commands');
const wheelWeb = require('./wheelWeb');

const HYPE_MEMBER_THRESHOLD = 5;
const MARATHON_HOURS_STEP = 2;

// Kenh "Join to Create" (➕ Tạo Phòng Voice) ho tro tao NHIEU phong song song cho nhieu thanh vien
const DEFAULT_JTC_CHANNEL_ID = '1579543554160595046';
const TEMP_ROOM_PREFIX = '🔊 Phòng của ';

const hypedChannels = new Set();
const voiceSessions = new Map();
const tempVoiceChannels = new Map(); // channelId -> { ownerId, createdAt }
const tempCleanupTimers = new Map(); // channelId -> Timeout
const jtcCreatingUsers = new Set();

// Theo doi Thread Random Topic tu huy sau 24h (nhac truoc 15 phut, giong hooti-tamsu-bot)
const expiringThreads = new Map(); // threadId -> { guildId, expiresAt, warned }

function registerExpiringThread(threadId, guildId, expiresAt) {
  expiringThreads.set(threadId, { guildId, expiresAt, warned: false });
}

async function checkExpiringThreads() {
  const now = Date.now();
  for (const [threadId, info] of expiringThreads.entries()) {
    const remaining = info.expiresAt - now;
    try {
      const ch = await client.channels.fetch(threadId).catch(() => null);
      if (!ch) {
        expiringThreads.delete(threadId);
        continue;
      }
      if (remaining <= 0) {
        await ch.delete('Thread Random Topic het han 24h').catch(async () => {
          await ch.setArchived(true).catch(() => {});
        });
        expiringThreads.delete(threadId);
        console.log('[topic] Da don dep Thread Random Topic het han 24h: ' + threadId);
      } else if (!info.warned && remaining <= 15 * 60 * 1000) {
        info.warned = true;
        const expSec = Math.floor(info.expiresAt / 1000);
        await ch
          .send('⏳ Thread bàn luận này sẽ tự động đóng sau 15 phút nữa (<t:' + expSec + ':R>) nhé anh em!')
          .catch(() => {});
      }
    } catch (_) {
      expiringThreads.delete(threadId);
    }
  }
}

function die(message) {
  console.error('\n[X] ' + message + '\n');
  process.exit(1);
}

let config;
try {
  config = loadConfig();
} catch (err) {
  die(err && err.message ? err.message : String(err));
}

if (!config.token || config.token === 'DAN_TOKEN_BOT_CUA_BAN_VAO_DAY') {
  die(
    'Chua dien token bot.\n' +
      '  -> Mo file config.json, dan token bot cua ban vao dong "token".\n' +
      '  -> Lay token tai: Discord Developer Portal > Applications > (app cua ban) > Bot > Reset Token.'
  );
}

if (
  (!config.notifyChannelId || config.notifyChannelId === 'DAN_ID_KENH_THONG_BAO_VAO_DAY') &&
  !config.notifyChannelName
) {
  die(
    'Chua dien ID hoac ten kenh thong bao.\n' +
      '  -> Bat Developer Mode trong Discord (User Settings > Advanced > Developer Mode).\n' +
      '  -> Chuot phai vao kenh chu muon bot bao tin > Copy Channel ID.\n' +
      '  -> Dan vao "notifyChannelId" trong config.json.'
  );
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

function countHumans(channel) {
  if (!channel || !channel.members) return 0;
  return channel.members.filter((m) => m && m.user && !m.user.bot).size;
}

function isJoinToCreateChannel(channel) {
  if (!channel) return false;
  const jtcId = process.env.JOIN_TO_CREATE_CHANNEL_ID || DEFAULT_JTC_CHANNEL_ID;
  if (jtcId && channel.id === jtcId) return true;
  const n = String(channel.name || '').toLowerCase();
  return n.includes('tạo phòng') || n.includes('join to create');
}

function isTempVoiceChannel(channel) {
  if (!channel) return false;
  if (tempVoiceChannels.has(channel.id)) return true;
  return String(channel.name || '').startsWith(TEMP_ROOM_PREFIX);
}

function buildUniqueRoomName(guild, spokenName) {
  const base = (TEMP_ROOM_PREFIX + spokenName).slice(0, 88);
  const existingNames = new Set(
    Array.from(guild.channels.cache.values())
      .filter((c) => c && typeof c.isVoiceBased === 'function' && c.isVoiceBased())
      .map((c) => String(c.name || '').toLowerCase())
  );
  if (!existingNames.has(base.toLowerCase())) return base;
  for (let i = 2; i <= 50; i++) {
    const candidate = base + ' #' + i;
    if (!existingNames.has(candidate.toLowerCase())) return candidate;
  }
  return base + ' #' + Date.now().toString().slice(-3);
}

function cancelCleanupTempChannel(channelId) {
  const timer = tempCleanupTimers.get(channelId);
  if (timer) {
    clearTimeout(timer);
    tempCleanupTimers.delete(channelId);
  }
}

function scheduleCleanupTempChannel(channel, delayMs = 1500) {
  if (!channel || !isTempVoiceChannel(channel)) return;
  cancelCleanupTempChannel(channel.id);

  const timer = setTimeout(async () => {
    tempCleanupTimers.delete(channel.id);
    try {
      const fresh = channel.guild.channels.cache.get(channel.id);
      if (!fresh) {
        tempVoiceChannels.delete(channel.id);
        return;
      }
      if (countHumans(fresh) === 0) {
        voiceSpeak.leaveGuild(channel.guild.id, fresh.id);
        await fresh.delete('Phong Join-to-Create da trong').catch(() => {});
        tempVoiceChannels.delete(fresh.id);
        hypedChannels.delete(fresh.id);
        console.log('[jtc] Da xoa phong tam trong: ' + fresh.name + ' (con ' + tempVoiceChannels.size + ' phong dang mo)');
      }
    } catch (_) {}
  }, delayMs);

  tempCleanupTimers.set(channel.id, timer);
}

async function handleJoinToCreate(guild, member, jtcChannel) {
  if (!guild || !member || !jtcChannel) return;
  const lockKey = guild.id + ':' + member.id;
  if (jtcCreatingUsers.has(lockKey)) return;
  jtcCreatingUsers.add(lockKey);

  try {
    const spoken = spokenNameOf(member, null, config);
    const roomName = buildUniqueRoomName(guild, spoken);

    const overwrites = [
      {
        id: member.id,
        allow: [
          PermissionsBitField.Flags.ManageChannels,
          PermissionsBitField.Flags.MoveMembers,
          PermissionsBitField.Flags.Connect,
          PermissionsBitField.Flags.Speak,
          PermissionsBitField.Flags.ViewChannel
        ]
      }
    ];
    if (client.user) {
      overwrites.push({
        id: client.user.id,
        allow: [
          PermissionsBitField.Flags.ManageChannels,
          PermissionsBitField.Flags.MoveMembers,
          PermissionsBitField.Flags.Connect,
          PermissionsBitField.Flags.Speak,
          PermissionsBitField.Flags.ViewChannel
        ]
      });
    }

    const created = await guild.channels.create({
      name: roomName,
      type: ChannelType.GuildVoice,
      parent: jtcChannel.parentId || undefined,
      permissionOverwrites: overwrites,
      reason: 'Join to Create da phong boi ' + nameOf(member, null)
    });

    tempVoiceChannels.set(created.id, { ownerId: member.id, createdAt: Date.now() });
    console.log(
      '[jtc] Da tao phong rieng: ' +
        created.name +
        ' (' +
        created.id +
        ') | Tong phong tam dang mo: ' +
        tempVoiceChannels.size
    );

    try {
      await member.voice.setChannel(created);
    } catch (moveErr) {
      console.warn(
        '[jtc] Khong tu keo ' + spoken + ' sang phong moi (thieu quyen Move Members):',
        moveErr && moveErr.message ? moveErr.message : moveErr
      );
      const notifyCh = await resolveNotifyChannel(guild, config);
      if (notifyCh) {
        notifyCh
          .send(
            '✨ Đã tạo phòng riêng <#' +
              created.id +
              '> cho **' +
              spoken +
              '** — bấm vào phòng để dùng nhé! *(Mẹo: Bật quyền **Move Members** cho role `NotiPeople` để bot tự kéo sang ngay.)*'
          )
          .catch(() => {});
      }
      scheduleCleanupTempChannel(created, 45_000);
    }
  } catch (err) {
    console.error('[jtc] Loi tao phong Join-to-Create:', err && err.message ? err.message : err);
  } finally {
    setTimeout(() => jtcCreatingUsers.delete(lockKey), 1500);
  }
}

function seedExistingVoiceSessions() {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    for (const channel of guild.channels.cache.values()) {
      if (!channel || typeof channel.isVoiceBased !== 'function' || !channel.isVoiceBased()) continue;
      if (config.ignoreAfkChannel && guild.afkChannelId === channel.id) continue;
      if (!channel.members) continue;

      if (String(channel.name || '').startsWith(TEMP_ROOM_PREFIX)) {
        tempVoiceChannels.set(channel.id, { ownerId: null, createdAt: now });
        if (countHumans(channel) === 0) {
          scheduleCleanupTempChannel(channel, 3000);
          continue;
        }
      }

      const humans = countHumans(channel);
      if (humans >= HYPE_MEMBER_THRESHOLD) {
        hypedChannels.add(channel.id);
      }

      for (const member of channel.members.values()) {
        if (!member || !member.user || (config.ignoreBots && member.user.bot)) continue;
        if (isJoinToCreateChannel(channel)) {
          handleJoinToCreate(guild, member, channel).catch(() => {});
          continue;
        }
        const key = guild.id + ':' + member.id;
        if (!voiceSessions.has(key)) {
          voiceSessions.set(key, {
            guildId: guild.id,
            userId: member.id,
            channelId: channel.id,
            joinedAt: now,
            nextRemindHours: MARATHON_HOURS_STEP,
            displayName: nameOf(member, null),
            spokenName: spokenNameOf(member, null, config)
          });
        }
      }
    }
  }
}

async function checkVoiceMarathon() {
  const now = Date.now();
  for (const [key, session] of voiceSessions.entries()) {
    const elapsedMs = now - session.joinedAt;
    if (elapsedMs < session.nextRemindHours * 3600 * 1000) continue;

    const guild = client.guilds.cache.get(session.guildId);
    const channel = guild && guild.channels.cache.get(session.channelId);
    const member = channel && channel.members && channel.members.get(session.userId);

    if (!guild || !channel || !member) {
      voiceSessions.delete(key);
      continue;
    }

    const hours = session.nextRemindHours;
    session.nextRemindHours += MARATHON_HOURS_STEP;

    const userName = nameOf(member, null);
    const spokenName = spokenNameOf(member, null, config);
    const speechText =
      hours === 2
        ? 'Hí anh em, ' + spokenName + ' ngồi ' + hours + ' tiếng rồi, đứng dậy uống nước đi!'
        : 'Ê anh em, ' + spokenName + ' cắm rễ trong phòng voice được ' + hours + ' tiếng rồi, nghỉ mắt chút đi!';

    console.log('[marathon] ' + speechText);
    await sendVoiceNotify({
      guild,
      member,
      result: {
        kind: 'marathon',
        text: '⏰ **' + userName + '** đã cắm rễ ở **' + channel.name + '** được **' + hours + ' tiếng** rồi — nhớ đứng dậy uống nước nhé!',
        speechText,
        channelObject: channel
      },
      config,
      speak: voiceSpeak.speak,
      leave: voiceSpeak.leaveGuild
    });
  }
}

let readyLogged = false;
async function onReady() {
  if (readyLogged) return;
  readyLogged = true;
  console.log('=================================================');
  console.log(' Bot da online: ' + client.user.tag);
  console.log(' Dang o trong: ' + client.guilds.cache.size + ' server');
  console.log(' Kenh thong bao: ' + (config.notifyChannelId || '#' + config.notifyChannelName + ' (tu dong tim)'));
  console.log(' Join-to-Create (da phong): ' + (process.env.JOIN_TO_CREATE_CHANNEL_ID || DEFAULT_JTC_CHANNEL_ID));
  console.log(
    ' Doc ten bang giong noi: ' +
      (config.voiceSpeak
        ? voiceSpeak.isAvailable()
          ? 'BAT (Nam mien Bac chuan VN: vi-VN-NamMinhNeural -> Google TTS vi)'
          : 'BAT nhung thieu thu vien -> tat'
        : 'TAT')
  );
  console.log(' Lenh Slash: /say, /quay, /khia, /sound, /topvoice, /tod, /topic');
  console.log('-------------------------------------------------');
  console.log(' San sang. Vao/ra kenh voice de xem ket qua.');
  console.log(' Nhan Ctrl + C de tat bot.');
  console.log('=================================================');

  seedExistingVoiceSessions();
  await commands.registerCommands(client);

  setInterval(() => {
    checkVoiceMarathon().catch((err) => {
      console.error('[marathon] Loi kiem tra:', err && err.message ? err.message : err);
    });
    checkExpiringThreads().catch(() => {});
  }, 60_000);

  if (config.stayInVoiceChannelId && voiceSpeak.isAvailable()) {
    try {
      const vc = await client.channels.fetch(config.stayInVoiceChannelId);
      if (vc && typeof vc.isVoiceBased === 'function' && vc.isVoiceBased()) {
        await voiceSpeak.joinAndStay(vc);
      } else {
        console.warn('[voice] Khong tim thay kenh voice truc co ID ' + config.stayInVoiceChannelId);
      }
    } catch (err) {
      console.error('[voice] Loi khi vao kenh voice truc:', err && err.message ? err.message : err);
    }
  }
}

client.once('clientReady', onReady);

client.on('interactionCreate', (interaction) => {
  commands.handleInteraction(interaction, {
    config,
    voiceSpeak,
    voiceSessions,
    registerExpiringThread
  });
});

client.on('error', (err) => {
  console.error('[bot] Loi ket noi:', err && err.message ? err.message : err);
});

client.on('shardError', (err) => {
  console.error('[bot] Loi shard:', err && err.message ? err.message : err);
});

process.on('unhandledRejection', (err) => {
  console.error('[bot] Loi khong bat duoc:', err && err.message ? err.message : err);
});

client.on('rateLimit', (info) => {
  console.warn('[bot] Bi gioi han toc do, doi ' + info.timeout + 'ms');
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  try {
    const guild = (newState && newState.guild) || (oldState && oldState.guild);
    const memberId = (newState && newState.id) || (oldState && oldState.id);

    let member = (newState && newState.member) || (oldState && oldState.member) || null;
    if (!member && guild && memberId) {
      member = await guild.members.fetch(memberId).catch(() => null);
    }

    const isHuman = Boolean(member && member.user && (!config.ignoreBots || !member.user.bot));
    const oldId = (oldState && oldState.channelId) || null;
    const newId = (newState && newState.channelId) || null;
    const oldCh = oldState && oldState.channel;
    const newCh = newState && newState.channel;

    if (isHuman && newCh && isTempVoiceChannel(newCh)) {
      cancelCleanupTempChannel(newCh.id);
    }

    if (oldCh && oldId && oldId !== newId && isTempVoiceChannel(oldCh)) {
      if (countHumans(oldCh) === 0) {
        scheduleCleanupTempChannel(oldCh, 1500);
      }
    }

    if (isHuman && newCh && newId !== oldId && isJoinToCreateChannel(newCh)) {
      handleJoinToCreate(guild, member, newCh);
      return;
    }

    if (oldCh && isJoinToCreateChannel(oldCh) && !newCh) {
      return;
    }

    let effectiveOldState = oldState;
    if (oldCh && isJoinToCreateChannel(oldCh) && newCh) {
      effectiveOldState = { ...oldState, channelId: null, channel: null };
    }

    if (guild && memberId && isHuman) {
      const sessionKey = guild.id + ':' + memberId;
      const disp = nameOf(member, newState || oldState);
      const spoken = spokenNameOf(member, newState || oldState, config);

      if ((!oldId || (oldCh && isJoinToCreateChannel(oldCh))) && newId) {
        voiceSessions.set(sessionKey, {
          guildId: guild.id,
          userId: memberId,
          channelId: newId,
          joinedAt: Date.now(),
          nextRemindHours: MARATHON_HOURS_STEP,
          displayName: disp,
          spokenName: spoken
        });
        if (newCh && countHumans(newCh) === 1) {
          voiceStats.recordOpenRoom(guild.id, memberId, disp, spoken);
        }
      } else if (oldId && !newId) {
        const prev = voiceSessions.get(sessionKey);
        if (prev) {
          voiceStats.recordSessionTime(guild.id, memberId, Date.now() - prev.joinedAt, disp, spoken);
          voiceSessions.delete(sessionKey);
        }
      } else if (oldId && newId && oldId !== newId) {
        const existing = voiceSessions.get(sessionKey);
        if (existing) {
          existing.channelId = newId;
          existing.displayName = disp;
          existing.spokenName = spoken;
        } else {
          voiceSessions.set(sessionKey, {
            guildId: guild.id,
            userId: memberId,
            channelId: newId,
            joinedAt: Date.now(),
            nextRemindHours: MARATHON_HOURS_STEP,
            displayName: disp,
            spokenName: spoken
          });
        }
        if (newCh && countHumans(newCh) === 1) {
          voiceStats.recordOpenRoom(guild.id, memberId, disp, spoken);
        }
      }
    }

    if (oldCh && oldId && oldId !== newId) {
      if (countHumans(oldCh) <= 2) {
        hypedChannels.delete(oldId);
      }
    }

    const result = classify(effectiveOldState, newState, config, member);
    if (!result || !result.text) return;

    console.log('[' + result.kind + '] ' + stripMarkdown(result.text));

    await sendVoiceNotify({
      guild,
      member,
      result,
      config,
      speak: voiceSpeak.speak,
      leave: voiceSpeak.leaveGuild
    });

    if ((result.kind === 'join' || result.kind === 'move') && newCh) {
      const humans = countHumans(newCh);
      if (humans >= HYPE_MEMBER_THRESHOLD && !hypedChannels.has(newCh.id)) {
        hypedChannels.add(newCh.id);
        const hypeSpeech = 'Hí anh em, đông đủ ' + humans + ' người rồi, lên kèo thôi anh em ơi!';
        console.log('[hype] ' + hypeSpeech);
        await sendVoiceNotify({
          guild,
          member,
          result: {
            kind: 'hype',
            text: '🔥 Phòng **' + newCh.name + '** đã đạt **' + humans + ' người** — lên kèo thôi anh em!',
            speechText: hypeSpeech,
            channelObject: newCh
          },
          config,
          speak: voiceSpeak.speak,
          leave: voiceSpeak.leaveGuild
        });
      }
    }
  } catch (err) {
    console.error('[bot] Loi xu ly voiceStateUpdate:', err && err.message ? err.message : err);
  }
});

client.login(config.token).catch((err) => {
  const msg = err && err.message ? err.message : String(err);
  if (msg.includes('An invalid token was provided') || msg.includes('TOKEN_INVALID')) {
    die('Token sai hoac da bi Reset. Vao Developer Portal > Bot > Reset Token roi dan lai vao config.json.');
  }
  die('Khong dang nhap duoc bot: ' + msg);
});

if (process.env.PORT) {
  const port = Number(process.env.PORT) || 10000;
  http
    .createServer((req, res) => {
      if (wheelWeb.handleHttpRequest(req, res)) return;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          status: 'ok',
          bot: client.user ? client.user.tag : 'starting',
          activeTempRooms: tempVoiceChannels.size,
          uptimeSeconds: Math.floor(process.uptime())
        })
      );
    })
    .listen(port, '0.0.0.0', () => {
      console.log('[http] Server dang lang nghe tai cong ' + port + ' (Health-check + /wheel)');
    });
}
