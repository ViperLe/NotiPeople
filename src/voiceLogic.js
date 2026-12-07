'use strict';

const { render, short } = require('./messages');

function nameOf(member, state) {
  if (member && member.displayName) return short(member.displayName, 60);
  if (member && member.user && member.user.username) return short(member.user.username, 60);
  return 'Ai do (' + (state && state.id) + ')';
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
 * Tra ve { kind: 'join'|'leave'|'move', text: '...' } hoac null neu khong can bao.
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
    return {
      kind: 'join',
      text: render(config.messages.join, {
        user: nameOf(member, newState),
        channel: channelName(newState)
      }),
      channelObject: newState.channel
    };
  }

  if (oldId && !newId) {
    return {
      kind: 'leave',
      text: render(config.messages.leave, {
        user: nameOf(member, oldState),
        channel: channelName(oldState)
      }),
      channelObject: oldState.channel
    };
  }

  if (oldId && newId && oldId !== newId) {
    if (!config.notifyOnMove) return null;
    return {
      kind: 'move',
      text: render(config.messages.move, {
        user: nameOf(member, newState),
        from: channelName(oldState),
        to: channelName(newState)
      }),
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

module.exports = { classify, stripMarkdown, displayName, channelName, nameOf };
