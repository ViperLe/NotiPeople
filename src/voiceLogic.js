'use strict';

const { render, short } = require('./messages');

const FUNNY_ACTIONS = [
  'bốc cứt',
  'húp nước cống',
  'ngửi tất thối',
  'cạp đất',
  'chui ống cống',
  'liếm gầm giày',
  'uống nước rửa bát',
  'gặm dép lào',
  'hít mùi nách',
  'bới thùng rác'
];

// Anh xa username Discord (chu thuong) -> ten doc ro bang giong noi
const CUSTOM_VOICE_NAMES = {
  qn_19: 'Quỳnh Như',
  tank2072: 'Bùi Lê Tuấn Anh',
  clone12388: 'Vai Bơ',
  kniviet6775: 'Việt Tôm mì',
  hungviet3669: 'Nguyễn Đỗ Việt Hưng',
  dmt_: 'Triết',
  nhonbonsai: 'Ánh Bonsai',
  tomcuaochengaoso: 'con chó Toàn',
  thmthm__: 'Gót ít',
  lime8468: 'Li me',
  andynguyen1601: 'Alex',
  'null.zmins': 'hehe',
  alextran5999: 'Alex'
};

let lastActionIndex = -1;

function pickRandomAction(customActions) {
  const list =
    Array.isArray(customActions) && customActions.length > 0
      ? customActions
      : FUNNY_ACTIONS;
  if (list.length === 1) return list[0];
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastActionIndex) {
    idx = (idx + 1) % list.length;
  }
  lastActionIndex = idx;
  return list[idx];
}

function nameOf(member, state) {
  if (member && member.displayName) return short(member.displayName, 60);
  if (member && member.user && member.user.username) return short(member.user.username, 60);
  return 'Ai do (' + (state && state.id) + ')';
}

function spokenNameOf(member, state, config) {
  const map = Object.assign(
    {},
    CUSTOM_VOICE_NAMES,
    (config && config.customVoiceNames) || {}
  );
  const candidates = [
    member && member.user && member.user.username,
    member && member.displayName,
    member && member.user && member.user.globalName
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const key = String(raw).trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      return map[key];
    }
  }
  return nameOf(member, state);
}

function displayName(state) {
  return nameOf(state && state.member, state);
}

function channelName(state) {
  const channel = state && state.channel;
  if (channel && channel.name) return short(channel.name, 60);
  return 'kenh khong xac dinh';
}

/**
 * Phan loai 1 su kien voice.
 * Tra ve { kind: 'join'|'leave'|'move', text: '...', speechText: '...' } hoac null neu khong can bao.
 */
function classify(oldState, newState, config, prefetchedMember) {
  const member =
    prefetchedMember ||
    (newState && newState.member) ||
    (oldState && oldState.member);
  const user = member && member.user ? member.user : null;

  if (!user) return null;
  if (config.ignoreBots && user.bot) return null;

  const guild = (newState && newState.guild) || (oldState && oldState.guild);
  if (!guild) return null;

  if (config.ignoreAfkChannel && guild.afkChannelId) {
    if (newState && newState.channelId === guild.afkChannelId) return null;
    if (oldState && oldState.channelId === guild.afkChannelId) return null;
  }

  const oldId = (oldState && oldState.channelId) || null;
  const newId = (newState && newState.channelId) || null;

  if (!oldId && newId) {
    const userName = nameOf(member, newState);
    const spokenName = spokenNameOf(member, newState, config);
    const action = pickRandomAction(config.funnyActions);
    return {
      kind: 'join',
      text: render(config.messages.join, {
        user: userName,
        channel: channelName(newState)
      }),
      speechText: spokenName + ' ' + action + ' đã vào kênh',
      channelObject: newState.channel
    };
  }

  if (oldId && !newId) {
    const userName = nameOf(member, oldState);
    const spokenName = spokenNameOf(member, oldState, config);
    const action = pickRandomAction(config.funnyActions);
    return {
      kind: 'leave',
      text: render(config.messages.leave, {
        user: userName,
        channel: channelName(oldState)
      }),
      speechText: spokenName + ' ' + action + ' đã out kênh',
      channelObject: oldState.channel
    };
  }

  if (oldId && newId && oldId !== newId) {
    if (!config.notifyOnMove) return null;
    const userName = nameOf(member, newState);
    const spokenName = spokenNameOf(member, newState, config);
    const action = pickRandomAction(config.funnyActions);
    return {
      kind: 'move',
      text: render(config.messages.move, {
        user: userName,
        from: channelName(oldState),
        to: channelName(newState)
      }),
      speechText: spokenName + ' ' + action + ' đã chuyển kênh',
      channelObject: newState.channel
    };
  }

  // Chi mute / deafen / camera -> khong bao
  return null;
}

function stripMarkdown(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '');
}

module.exports = {
  classify,
  stripMarkdown,
  displayName,
  channelName,
  nameOf,
  spokenNameOf,
  pickRandomAction,
  FUNNY_ACTIONS,
  CUSTOM_VOICE_NAMES
};
