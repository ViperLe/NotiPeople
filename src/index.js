'use strict';

const http = require('http');
const { Client, GatewayIntentBits } = require('discord.js');
const { loadConfig } = require('./config');
const { classify, stripMarkdown, spokenNameOf, nameOf } = require('./voiceLogic');
const { sendVoiceNotify } = require('./notify');
const voiceSpeak = require('./voiceSpeak');
const voiceStats = require('./voiceStats');
const commands = require('./commands');
const wheelWeb = require('./wheelWeb');

const HYPE_MEMBER_THRESHOLD = 5;
const MARATHON_HOURS_STEP = 2;

const hypedChannels = new Set();
const voiceSessions = new Map();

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

function seedExistingVoiceSessions() {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    for (const channel of guild.channels.cache.values()) {
      if (!channel || typeof channel.isVoiceBased !== 'function' || !channel.isVoiceBased()) continue;
      if (config.ignoreAfkChannel && guild.afkChannelId === channel.id) continue;
      if (!channel.members) continue;

      const humans = countHumans(channel);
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
  if (config.stayInVoiceChannelId) {
    console.log(' Kenh voice truc 24/7: ' + config.stayInVoiceChannelId);
  } else {
    console.log(' Che do voice: Tu dong vao khi co nguoi, tu dong out khi phong trong');
  }
  console.log(
    ' Doc ten bang giong noi: ' +
      (config.voiceSpeak
        ? voiceSpeak.isAvailable()
          ? 'BAT (Nam mien Bac chuan VN: vi-VN-NamMinhNeural -> Google TTS vi)'
          : 'BAT nhung thieu thu vien -> tat'
        : 'TAT')
  );
  console.log(' Lenh Slash: /say, /quay (Wheel of Names), /khia, /sound, /topvoice');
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
    voiceSessions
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

    if (guild && memberId && isHuman) {
      const sessionKey = guild.id + ':' + memberId;
      const disp = nameOf(member, newState || oldState);
      const spoken = spokenNameOf(member, newState || oldState, config);

      if (!oldId && newId) {
        voiceSessions.set(sessionKey, {
          guildId: guild.id,
          userId: memberId,
          channelId: newId,
          joinedAt: Date.now(),
          nextRemindHours: MARATHON_HOURS_STEP,
          displayName: disp,
          spokenName: spoken
        });
        if (newState && newState.channel && countHumans(newState.channel) === 1) {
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
        if (newState && newState.channel && countHumans(newState.channel) === 1) {
          voiceStats.recordOpenRoom(guild.id, memberId, disp, spoken);
        }
      }
    }

    if (oldState && oldState.channel && oldId && oldId !== newId) {
      if (countHumans(oldState.channel) <= 2) {
        hypedChannels.delete(oldId);
      }
    }

    const result = classify(oldState, newState, config, member);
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

    if ((result.kind === 'join' || result.kind === 'move') && newState && newState.channel) {
      const vc = newState.channel;
      const humans = countHumans(vc);
      if (humans >= HYPE_MEMBER_THRESHOLD && !hypedChannels.has(vc.id)) {
        hypedChannels.add(vc.id);
        const hypeSpeech = 'Hí anh em, đông đủ ' + humans + ' người rồi, lên kèo thôi anh em ơi!';
        console.log('[hype] ' + hypeSpeech);
        await sendVoiceNotify({
          guild,
          member,
          result: {
            kind: 'hype',
            text: '🔥 Phòng **' + vc.name + '** đã đạt **' + humans + ' người** — lên kèo thôi anh em!',
            speechText: hypeSpeech,
            channelObject: vc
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

// Cong HTTP cho Render health-check + Vong Quay May Man (/wheel & /wheel/:id)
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
          uptimeSeconds: Math.floor(process.uptime())
        })
      );
    })
    .listen(port, '0.0.0.0', () => {
      console.log('[http] Server dang lang nghe tai cong ' + port + ' (Health-check + /wheel)');
    });
}
