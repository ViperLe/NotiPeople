'use strict';

const http = require('http');
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { loadConfig } = require('./config');
const { classify, stripMarkdown, spokenNameOf, nameOf } = require('./voiceLogic');
const { sendVoiceNotify } = require('./notify');
const voiceSpeak = require('./voiceSpeak');
const voiceStats = require('./voiceStats');
const commands = require('./commands');
const wheelWeb = require('./wheelWeb');
const roomPanel = require('./roomPanel');
const casinoStore = require('./casinoStore');
const casino = require('./casino');
const gtaCity = require('./gtaCity');
const messageAudit = require('./messageAudit');
const dealWatcher = require('./dealWatcher');
const studyCareerBot = require('./studyCareerBot');

const HYPE_MEMBER_THRESHOLD = 5;
const MARATHON_HOURS_STEP = 2;

// Cac kenh voice co dinh KHONG BAO GIO bi xoa tu dong
const PROTECTED_VC_IDS = new Set([
  '1558759182973403139', // General
  '1579791314432692286', // Join to Create (ChannelBot)
  '1579797850194448515' // AFK
]);
const JTC_VOICE_CATEGORY_ID = '1558759182973403137'; // Voice Channels category

const hypedChannels = new Set();
const voiceSessions = new Map();
const tempVcDeleteTimers = new Map(); // channelId -> Timeout

// Theo doi Thread Random Topic tu huy sau 24h (nhac truoc 15 phut)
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

let client = null;
let hasMessageContentIntent = false;

async function detectMessageContentIntent(token) {
  try {
    const res = await fetch('https://discord.com/api/v10/applications/@me', {
      headers: { Authorization: 'Bot ' + token }
    });
    if (!res.ok) return false;
    const app = await res.json();
    const flags = Number(app && app.flags ? app.flags : 0);
    return Boolean(flags & (1 << 18)) || Boolean(flags & (1 << 19));
  } catch (_) {
    return false;
  }
}

function countHumans(channel) {
  if (!channel || !channel.members) return 0;
  return channel.members.filter((m) => m && m.user && !m.user.bot).size;
}

function isJtcLobbyChannel(channel) {
  if (!channel) return false;
  if (channel.id === '1579791314432692286') return true;
  if (process.env.JOIN_TO_CREATE_CHANNEL_ID && channel.id === process.env.JOIN_TO_CREATE_CHANNEL_ID) {
    return true;
  }
  const n = String(channel.name || '').toLowerCase();
  return (
    n.includes('join to create') ||
    n.includes('tạo phòng') ||
    n.includes('create channel') ||
    n.includes('create vc')
  );
}

function isProtectedVoiceChannel(channel) {
  if (!channel) return true;
  if (PROTECTED_VC_IDS.has(channel.id)) return true;
  if (isJtcLobbyChannel(channel)) return true;
  if (config.stayInVoiceChannelId && channel.id === config.stayInVoiceChannelId) return true;
  if (channel.guild && channel.guild.afkChannelId === channel.id) return true;
  const lower = String(channel.name || '').trim().toLowerCase();
  if (lower === 'general' || lower === 'afk') return true;
  return false;
}

function isAutoDeletableTempVc(channel) {
  if (!channel || typeof channel.isVoiceBased !== 'function' || !channel.isVoiceBased()) return false;
  if (isProtectedVoiceChannel(channel)) return false;
  // Phong tam tao boi ChannelBot trong category Voice Channels (hoac co ten "'s channel" / "Phòng của")
  const lower = String(channel.name || '').toLowerCase();
  if (channel.parentId === JTC_VOICE_CATEGORY_ID) return true;
  if (lower.includes("'s channel") || lower.includes('phòng của')) return true;
  return false;
}

function cancelDeleteTempVc(channelId) {
  const timer = tempVcDeleteTimers.get(channelId);
  if (timer) {
    clearTimeout(timer);
    tempVcDeleteTimers.delete(channelId);
  }
}

function scheduleDeleteEmptyTempVc(channel, delayMs = 2500) {
  if (!isAutoDeletableTempVc(channel)) return;
  cancelDeleteTempVc(channel.id);

  const timer = setTimeout(async () => {
    tempVcDeleteTimers.delete(channel.id);
    try {
      const fresh = channel.guild && channel.guild.channels.cache.get(channel.id);
      if (!fresh) return;
      if (countHumans(fresh) === 0) {
        // Dam bao bot da roi khoi dung kenh nay truoc khi xoa
        voiceSpeak.leaveGuild(fresh.guild.id, fresh.id);
        await fresh.delete('Tu dong xoa phong voice tam khi khong con nguoi dung nao').catch(() => {});
        hypedChannels.delete(fresh.id);
        roomPanel.clearRoom(fresh.id);
        console.log('[cleanup] Da tu dong xoa phong voice trong: ' + fresh.name + ' (' + fresh.id + ')');
      }
    } catch (_) {}
  }, delayMs);

  tempVcDeleteTimers.set(channel.id, timer);
}

function sweepEmptyTempVoiceChannels() {
  for (const guild of client.guilds.cache.values()) {
    for (const channel of guild.channels.cache.values()) {
      if (!isAutoDeletableTempVc(channel)) continue;
      if (countHumans(channel) === 0 && !tempVcDeleteTimers.has(channel.id)) {
        scheduleDeleteEmptyTempVc(channel, 2000);
      }
    }
  }
}

function seedExistingVoiceSessions() {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    for (const channel of guild.channels.cache.values()) {
      if (!channel || typeof channel.isVoiceBased !== 'function' || !channel.isVoiceBased()) continue;
      if (config.ignoreAfkChannel && guild.afkChannelId === channel.id) continue;
      if (isJtcLobbyChannel(channel)) continue;
      if (!channel.members) continue;

      const humans = countHumans(channel);
      if (humans === 0 && isAutoDeletableTempVc(channel)) {
        scheduleDeleteEmptyTempVc(channel, 2500);
        continue;
      }

      if (humans >= HYPE_MEMBER_THRESHOLD) {
        hypedChannels.add(channel.id);
      }

      for (const member of channel.members.values()) {
        if (!member || !member.user || (config.ignoreBots && member.user.bot)) continue;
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
  console.log(' Che do Join-to-Create: Tuong thich ChannelBot + tu dong xoa phong tam trong');
  console.log(
    ' Doc ten bang giong noi: ' +
      (config.voiceSpeak
        ? voiceSpeak.isAvailable()
          ? 'BAT (Nam mien Bac chuan VN: vi-VN-NamMinhNeural -> Google TTS vi)'
          : 'BAT nhung thieu thu vien -> tat'
        : 'TAT')
  );
  console.log(' Lenh Slash (6 lenh tong sieu gon): /danhbac, /gta, /voice, /game, /checkxoa, /chinhxu');
  console.log(' Theo doi xoa tin nhan & media: ' + (hasMessageContentIntent ? 'BAT DAY DU (Message Content Intent ON)' : 'CHE DO CO BAN (Bat Message Content Intent trong Developer Portal de doc full text/file)'));
  console.log('-------------------------------------------------');
  console.log(' San sang. Vao/ra kenh voice de xem ket qua.');
  console.log(' Nhan Ctrl + C de tat bot.');
  console.log('=================================================');

  seedExistingVoiceSessions();
  roomPanel.seedExistingRooms(client);
  await casinoStore.initStore(client);
  await commands.registerCommands(client);
  await roomPanel.ensurePanelInChannel(client);
  await casino.ensureLobbyInChannel(client);
  await gtaCity.ensureGtaLobby(client);

  setInterval(() => {
    checkVoiceMarathon().catch((err) => {
      console.error('[marathon] Loi kiem tra:', err && err.message ? err.message : err);
    });
    checkExpiringThreads().catch(() => {});
    sweepEmptyTempVoiceChannels();
    casinoStore.tickBankMarketAndCompounding(client);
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

function attachClientListeners() {
  client.once('clientReady', onReady);

  client.on('messageCreate', (msg) => {
    messageAudit.trackMessageCreate(msg);
  });

  client.on('messageUpdate', (oldMsg, newMsg) => {
    messageAudit.trackMessageUpdate(oldMsg, newMsg);
  });

  client.on('messageDelete', (msg) => {
    messageAudit.handleMessageDelete(msg, client, hasMessageContentIntent);
  });

  client.on('messageDeleteBulk', (messages, channel) => {
    messageAudit.handleMessageDeleteBulk(messages, channel, client);
  });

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

  client.on('rateLimit', (info) => {
    console.warn('[bot] Bi gioi han toc do, doi ' + info.timeout + 'ms');
  });

  client.on('voiceStateUpdate', handleVoiceStateUpdate);
}

process.on('unhandledRejection', (err) => {
  console.error('[bot] Loi khong bat duoc:', err && err.message ? err.message : err);
});

async function handleVoiceStateUpdate(oldState, newState) {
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

    // Neu co nguoi vao lai phong tam -> huy lenh hen gio xoa & theo doi chu phong
    if (isHuman && newCh && isAutoDeletableTempVc(newCh)) {
      cancelDeleteTempVc(newCh.id);
      roomPanel.trackRoomJoin(newCh, member);
    }

    // Neu nguoi cuoi cung vua roi khoi 1 phong tam -> bot out ngay lap tuc & tu dong xoa phong sau 2.5s neu van trong!
    if (oldCh && oldId && oldId !== newId && isAutoDeletableTempVc(oldCh)) {
      if (countHumans(oldCh) === 0) {
        voiceSpeak.leaveGuild(guild.id, oldCh.id);
        scheduleDeleteEmptyTempVc(oldCh, 2500);
      }
    }

    // Bo qua kenh cho Join-to-Create cua ChannelBot
    if (newCh && isJtcLobbyChannel(newCh)) {
      return;
    }
    if (oldCh && isJtcLobbyChannel(oldCh) && !newCh) {
      return;
    }

    let effectiveOldState = oldState;
    if (oldCh && isJtcLobbyChannel(oldCh) && newCh) {
      effectiveOldState = { ...oldState, channelId: null, channel: null };
    }

    // Cap nhat thoi gian cam re voice & BXH tuan (/topvoice)
    if (guild && memberId && isHuman) {
      const sessionKey = guild.id + ':' + memberId;
      const disp = nameOf(member, newState || oldState);
      const spoken = spokenNameOf(member, newState || oldState, config);

      if ((!oldId || (oldCh && isJtcLobbyChannel(oldCh))) && newId) {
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
}

(async () => {
  hasMessageContentIntent = await detectMessageContentIntent(config.token);
  const intents = [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages
  ];
  if (hasMessageContentIntent) {
    intents.push(GatewayIntentBits.MessageContent);
  }
  client = new Client({
    intents,
    partials: [Partials.Message, Partials.Channel]
  });
  attachClientListeners();

  client.login(config.token).catch((err) => {
    const msg = err && err.message ? err.message : String(err);
    if (msg.includes('An invalid token was provided') || msg.includes('TOKEN_INVALID')) {
      die('Token sai hoac da bi Reset. Vao Developer Portal > Bot > Reset Token roi dan lai vao config.json.');
    }
    die('Khong dang nhap duoc bot: ' + msg);
  });

  // Khoi dong song song bot rieng "Deal soc moi ngay" (neu co bien moi truong DEAL_BOT_TOKEN)
  dealWatcher.startDealWatcher().catch((err) => {
    console.error('[dealBot] Loi khoi dong:', err && err.message ? err.message : err);
  });

  // Khoi dong song song bot rieng "Hooti Study & Career" (neu co bien moi truong STUDY_BOT_TOKEN)
  studyCareerBot.startStudyCareerBot().catch((err) => {
    console.error('[studyBot] Loi khoi dong:', err && err.message ? err.message : err);
  });
})();

if (process.env.PORT) {
  const port = Number(process.env.PORT) || 10000;
  http
    .createServer((req, res) => {
      if (wheelWeb.handleHttpRequest(req, res)) return;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          status: 'ok',
          bot: client && client.user ? client.user.tag : 'starting',
          dealBot: dealWatcher.getDealBotStatus(),
          studyBot: studyCareerBot.getStudyBotStatus(),
          uptimeSeconds: Math.floor(process.uptime())
        })
      );
    })
    .listen(port, '0.0.0.0', () => {
      console.log('[http] Server dang lang nghe tai cong ' + port + ' (Health-check + /wheel)');
    });
}
