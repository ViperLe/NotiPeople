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

// Loi chao VIP rieng cho tung thanh vien ({name}, {action})
const CUSTOM_VIP_GREETINGS = {
  qn_19: [
    'Công chúa {name} đã giá lâm, cả phòng đứng dậy chào ngay!',
    '{name} vừa bước vào kênh, thơm lừng cả phòng voice!'
  ],
  tomcuaochengaoso: [
    'Báo động đỏ, {name} lại ló mặt vào kênh đi {action} rồi!',
    '{name} {action} đã vào kênh, đề nghị anh em cất kỹ đồ đạc!'
  ],
  clone12388: [
    'Đại ca {name} {action} đã vào kênh, anh em xếp hàng điểm danh!',
    '{name} đã xuất hiện, hôm nay có kèo {action} gì mới không?'
  ],
  tank2072: [
    '{name} {action} đã vào kênh, chuẩn bị gánh team chưa đấy?',
    'Trùm cuối {name} đã vào kênh, cả phòng sẵn sàng chưa?'
  ],
  dmt_: [
    '{name} {action} đã vào kênh, hứa hôm nay không tấu hài nhé!',
    '{name} đã vào kênh, không khí sắp mặn hơn nước biển rồi!'
  ],
  nhonbonsai: [
    '{name} {action} đã vào kênh, nhớ tưới cây chưa đấy?',
    'Nghệ nhân {name} đã vào kênh, mời lên tiếng!'
  ],
  kniviet6775: [
    '{name} {action} đã vào kênh, nghe mùi mì tôm thơm lừng cả phòng!',
    '{name} đã vào kênh, hôm nay ăn mì tôm trứng hay mì tôm không?'
  ],
  hungviet3669: [
    '{name} {action} đã vào kênh, hôm nay có kèo gì ngon không?',
    '{name} đã có mặt tại phòng voice, anh em tiếp đón nồng nhiệt nào!'
  ],
  thmthm__: [
    '{name} {action} đã vào kênh, nghe tên thôi đã thấy uy tín rồi!',
    '{name} đã vào kênh, phòng voice vừa tăng thêm độ mặn!'
  ],
  lime8468: [
    '{name} {action} đã vào kênh, tươi mát cả phòng voice!',
    '{name} đã vào kênh, chào mừng lên sóng!'
  ],
  andynguyen1601: [
    '{name} {action} đã vào kênh, chào mừng về với bản làng!',
    '{name} đã vào kênh, sẵn sàng quẩy hết mình chưa?'
  ],
  alextran5999: [
    '{name} {action} đã vào kênh, chào mừng về với bản làng!',
    '{name} đã vào kênh, sẵn sàng quẩy hết mình chưa?'
  ],
  'null.zmins': [
    '{name} {action} đã vào kênh, nghe tên đã thấy buồn cười rồi!',
    '{name} đã vào kênh, mang tiếng cười tới cho anh em nào!'
  ]
};

// Theo doi cooldown bat stream va spam nut mic
const streamCooldowns = new Map(); // userId -> timestamp
const micToggleHistory = new Map(); // userId -> number[]
const micSpamCooldowns = new Map(); // userId -> timestamp

const STREAM_COOLDOWN_MS = 30_000;
const MIC_SPAM_WINDOW_MS = 8_000;
const MIC_SPAM_THRESHOLD = 4;
const MIC_SPAM_COOLDOWN_MS = 45_000;

let lastActionIndex = -1;

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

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

function memberKeyOf(member) {
  if (member && member.user && member.user.username) {
    return String(member.user.username).trim().toLowerCase();
  }
  if (member && member.displayName) {
    return String(member.displayName).trim().toLowerCase();
  }
  return '';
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

function getVietnamTime(nowMs = Date.now()) {
  const vn = new Date(nowMs + 7 * 3600 * 1000);
  return { hour: vn.getUTCHours(), minute: vn.getUTCMinutes() };
}

function buildTimeAwareGreeting(spokenName, action, nowMs) {
  const { hour, minute } = getVietnamTime(nowMs);
  const totalMin = hour * 60 + minute;

  // 00:00 - 04:59: Khuya
  if (hour >= 0 && hour < 5) {
    return pickRandom([
      spokenName + ' đã vào kênh, giờ này chưa ngủ lại lên đây ' + action + ' à?',
      spokenName + ' đã vào kênh lúc nửa đêm, cú đêm không chịu đi ngủ à?'
    ]);
  }
  // 05:00 - 08:30: Sang som
  if (totalMin >= 5 * 60 && totalMin <= 8 * 60 + 30) {
    return spokenName + ' đã vào kênh, sáng sớm tinh mơ đã lên voice ' + action + ' rồi à?';
  }
  // 11:30 - 13:00: Gio an trua
  if (totalMin >= 11 * 60 + 30 && totalMin <= 13 * 60) {
    return spokenName + ' đã vào kênh, ăn cơm trưa chưa mà đã lên hóng?';
  }
  // 18:00 - 19:30: Gio an toi
  if (totalMin >= 18 * 60 && totalMin <= 19 * 60 + 30) {
    return spokenName + ' đã vào kênh, ăn cơm tối chưa mà đã vội lên voice?';
  }

  return null;
}

function buildJoinSpeech(member, spokenName, action) {
  // 1. Ca khia theo khung gio Viet Nam (45% khi dung gio dac biet)
  const timeLine = buildTimeAwareGreeting(spokenName, action);
  if (timeLine && Math.random() < 0.45) {
    return timeLine;
  }

  // 2. Loi chao VIP rieng cho tung thanh vien (45%)
  const key = memberKeyOf(member);
  const vipList = CUSTOM_VIP_GREETINGS[key];
  if (vipList && vipList.length > 0 && Math.random() < 0.45) {
    return pickRandom(vipList)
      .replace(/\{name\}/g, spokenName)
      .replace(/\{action\}/g, action);
  }

  // 3. Cu phap chuan: Ten user + hanh dong ngau nhien + da vao kenh
  return spokenName + ' ' + action + ' đã vào kênh';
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
 * Phan loai 1 su kien voice:
 * join, leave, move, stream (bat Share Screen), mic_spam (bam tat/mo mic lien tuc).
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
      speechText: buildJoinSpeech(member, spokenName, action),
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

  // Cung 1 kenh: bat qua tang bat Share Screen (Stream) hoac spam nut Mic
  if (oldId && newId && oldId === newId) {
    const now = Date.now();
    const uid = user.id || (newState && newState.id) || '';

    // 1. Bat Stream (Share Screen)
    if (oldState && newState && !oldState.streaming && newState.streaming) {
      const lastStream = streamCooldowns.get(uid) || 0;
      if (now - lastStream >= STREAM_COOLDOWN_MS) {
        streamCooldowns.set(uid, now);
        const userName = nameOf(member, newState);
        const spokenName = spokenNameOf(member, newState, config);
        return {
          kind: 'stream',
          text: '📺 **' + userName + '** vừa bật stream trong kênh **' + channelName(newState) + '**',
          speechText: spokenName + ' vừa bật stream, cả phòng vào xem ngay!',
          channelObject: newState.channel
        };
      }
    }

    // 2. Spam tat/mo mic lien tuc (4 lan trong 8 giay)
    if (oldState && newState && oldState.selfMute !== newState.selfMute) {
      const history = (micToggleHistory.get(uid) || []).filter((t) => now - t <= MIC_SPAM_WINDOW_MS);
      history.push(now);
      micToggleHistory.set(uid, history);

      const lastSpam = micSpamCooldowns.get(uid) || 0;
      if (history.length >= MIC_SPAM_THRESHOLD && now - lastSpam >= MIC_SPAM_COOLDOWN_MS) {
        micSpamCooldowns.set(uid, now);
        micToggleHistory.set(uid, []);
        const userName = nameOf(member, newState);
        const spokenName = spokenNameOf(member, newState, config);
        return {
          kind: 'mic_spam',
          text: '🎙️ **' + userName + '** bấm mic liên tục trong kênh **' + channelName(newState) + '**',
          speechText: spokenName + ' bấm mic ít thôi, hỏng nút bây giờ!',
          channelObject: newState.channel
        };
      }
    }
  }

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
  getVietnamTime,
  buildTimeAwareGreeting,
  FUNNY_ACTIONS,
  CUSTOM_VOICE_NAMES,
  CUSTOM_VIP_GREETINGS
};
