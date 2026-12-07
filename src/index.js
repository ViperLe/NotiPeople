'use strict';

const http = require('http');
const { Client, GatewayIntentBits } = require('discord.js');
const { loadConfig } = require('./config');
const { classify, stripMarkdown } = require('./voiceLogic');
const { sendVoiceNotify } = require('./notify');
const voiceSpeak = require('./voiceSpeak');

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

let readyLogged = false;
async function onReady() {
  if (readyLogged) return;
  readyLogged = true;
  console.log('=================================================');
  console.log(' Bot da online: ' + client.user.tag);
  console.log(' Dang o trong: ' + client.guilds.cache.size + ' server');
  console.log(' Kenh thong bao: ' + (config.notifyChannelId || ('#' + config.notifyChannelName + ' (tu dong tim)')));
  if (config.stayInVoiceChannelId) {
    console.log(' Kenh voice truc 24/7: ' + config.stayInVoiceChannelId);
  } else {
    console.log(' Che do voice: Tu dong vao khi co nguoi, tu dong out khi phong trong');
  }
  console.log(
    ' Doc ten bang giong noi: ' +
      (config.voiceSpeak
        ? voiceSpeak.isAvailable()
          ? 'BAT (' + (voiceSpeak.hasEdgeNeural() ? 'Edge Neural: ' + config.edgeVoice : 'Google TTS') + ')'
          : 'BAT nhung thieu thu vien -> tat'
        : 'TAT')
  );
  console.log('-------------------------------------------------');
  console.log(' San sang. Vao/ra kenh voice de xem ket qua.');
  console.log(' Nhan Ctrl + C de tat bot.');
  console.log('=================================================');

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

    // Khong bat intent dac quyen => neu chua co member thi lay qua REST
    let member = (newState && newState.member) || (oldState && oldState.member) || null;
    if (!member && guild && memberId) {
      member = await guild.members.fetch(memberId).catch(() => null);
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

// Mo cong HTTP health-check khi chay tren Render.com (hoac cloud co bien PORT)
if (process.env.PORT) {
  const port = Number(process.env.PORT) || 10000;
  http
    .createServer((req, res) => {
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
      console.log('[http] Health-check server dang lang nghe tai cong ' + port);
    });
}
