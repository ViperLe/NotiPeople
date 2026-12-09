'use strict';

const { render, short } = require('./messages');

// Cum dong tu bua duyen 18+ cho /voice khia & fallback (khong con may cum cringe cu)
const FUNNY_ACTIONS = [
  'bật tab ẩn danh',
  'đi tăng ba',
  'nhắn tin người yêu cũ',
  'thả thính trượt',
  'trốn người yêu đánh lẻ',
  'đi mát xa thư giãn',
  'đi ăn vụng',
  'chạy về nộp thuế',
  'nạp cồn',
  'dọn hiện trường'
];

// Bo 12 cau VAO VOICE bua duyen 18+ (doc tinh bo cuc hai)
const JOIN_PHRASES = [
  '{name} mới tắt tab ẩn danh rồi mò vào phòng',
  '{name} vừa kéo quần lên xong mới bật mic',
  '{name} mới rửa tay xong rồi vào kênh',
  '{name} vừa trốn người yêu đi đánh lẻ với anh em',
  '{name} vừa giấu điện thoại người yêu xong mới dám lên sóng',
  '{name} mới thả thính trượt nên quay về với anh em',
  '{name} vừa đi mát xa thư giãn về rồi ghé phòng',
  '{name} mới đi tăng ba về rồi chui vào voice',
  '{name} vừa dọn hiện trường xong mới ló mặt vào',
  '{name} vừa đi ăn vụng về rồi mò lên hóng biến',
  '{name} vừa nạp đủ cồn rồi đổ bộ vào phòng',
  '{name} mới bỏ dở chuyện đại sự để vào góp vui'
];

// Bo 12 cau OUT VOICE bua duyen 18+
const LEAVE_PHRASES = [
  '{name} vừa sủi đi bật tab ẩn danh rồi',
  '{name} vừa rời phòng đi giải quyết nhu cầu cá nhân',
  '{name} mới chuồn đi hẹn hò kèo đêm rồi anh em ơi',
  '{name} vừa lủi đi vệ sinh cầm theo điện thoại rồi',
  '{name} mới cúp đuôi chạy về nộp thuế rồi',
  '{name} vừa chuồn đi nhắn tin với người yêu cũ rồi',
  '{name} mới bị nóc nhà gọi về gấp rồi',
  '{name} vừa tắt mic đi đắp chăn nằm một mình rồi',
  '{name} mới bay màu sang kèo thơm hơn rồi',
  '{name} vừa sủi nhanh như cách người yêu cũ quay lưng',
  '{name} mới rút lui đi nạp lại thể lực rồi',
  '{name} vừa tắt máy đi ngủ chay một mình rồi'
];

// Bo 3 cau CHUYEN PHONG
const MOVE_PHRASES = [
  '{name} vừa đánh lẻ sang phòng này hóng biến',
  '{name} mới dạt sang phòng bên đây tìm kèo thơm hơn',
  '{name} vừa chạy sang đây tránh mặt ai đó'
];

// Anh xa username Discord (chu thuong) -> ten doc ro bang giong noi (giu nguyen 100%)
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

// Loi chao VIP gon gang, khong cringe (dong bo tong bua duyen)
const CUSTOM_VIP_GREETINGS = {
  qn_19: [
    'Công chúa {name} vừa ghé phòng, cả hội trật tự ngay!',
    '{name} vừa bước vào kênh, không khí bỗng sang hẳn lên!'
  ],
  tomcuaochengaoso: [
    'Báo động đỏ, {name} lại ló mặt vào phòng, anh em cất kỹ ví tiền!',
    '{name} vừa mò vào kênh, nghi là mới {action} xong!'
  ],
  clone12388: [
    'Đại ca {name} vừa đổ bộ vào phòng, anh em xếp hàng điểm danh!',
    '{name} vừa lên sóng, hôm nay có kèo gì cháy không sếp?'
  ],
  tank2072: [
    '{name} vừa kéo ghế vào phòng, chuẩn bị gánh team chưa đấy?',
    'Trùm cuối {name} đã có mặt, lên kèo thôi anh em!'
  ],
  dmt_: [
    '{name} vừa mò vào kênh, hứa hôm nay không tấu hài nhé!',
    '{name} mới lên mic, phòng sắp mặn hơn nước biển rồi!'
  ],
  nhonbonsai: [
    'Nghệ nhân {name} vừa ghé phòng, nhớ tưới cây chưa đấy?',
    '{name} vừa bỏ dở việc cắt tỉa cây để lên hóng biến!'
  ],
  kniviet6775: [
    '{name} vừa vào phòng, nghe mùi mì tôm thơm lừng cả kênh!',
    '{name} mới lên sóng, hôm nay ăn mì tôm trứng hay mì tôm không?'
  ],
  hungviet3669: [
    '{name} vừa xuất hiện tại phòng voice, hôm nay có kèo gì thơm không?',
    '{name} mới ghé phòng, anh em tiếp đón nồng nhiệt nào!'
  ],
  thmthm__: [
    '{name} vừa lên mic, nghe tên thôi đã thấy uy tín rồi!',
    '{name} mới vào kênh, độ mặn của phòng vừa tăng gấp đôi!'
  ],
  lime8468: [
    '{name} vừa ghé phòng, tươi mát cả cái kênh voice!',
    '{name} vừa lên sóng, chào mừng nhập hội!'
  ],
  andynguyen1601: [
    '{name} vừa trở về bản làng, sẵn sàng quẩy chưa?',
    '{name} vừa hạ cánh xuống phòng, lên kèo thôi!'
  ],
  alextran5999: [
    '{name} vừa trở về bản làng, sẵn sàng quẩy chưa?',
    '{name} vừa hạ cánh xuống phòng, lên kèo thôi!'
  ],
  'null.zmins': [
    '{name} vừa mò vào kênh, mang tiếng cười tới cho cả phòng nào!',
    '{name} mới lên sóng, nghe tên đã thấy mùi tấu hài rồi!'
  ]
};

const streamCooldowns = new Map();
const micToggleHistory = new Map();
const micSpamCooldowns = new Map();

const STREAM_COOLDOWN_MS = 30_000;
const MIC_SPAM_WINDOW_MS = 8_000;
const MIC_SPAM_THRESHOLD = 4;
const MIC_SPAM_COOLDOWN_MS = 45_000;

let lastActionIndex = -1;
let lastJoinIndex = -1;
let lastLeaveIndex = -1;
let lastMoveIndex = -1;

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function pickNonRepeating(list, lastIdx) {
  if (!Array.isArray(list) || list.length === 0) return { item: '', idx: -1 };
  if (list.length === 1) return { item: list[0], idx: 0 };
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastIdx) idx = (idx + 1) % list.length;
  return { item: list[idx], idx };
}

function pickRandomAction(customActions) {
  const list =
    Array.isArray(customActions) && customActions.length > 0
      ? customActions
      : FUNNY_ACTIONS;
  const res = pickNonRepeating(list, lastActionIndex);
  lastActionIndex = res.idx;
  return res.item;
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

  if (hour >= 0 && hour < 5) {
    return pickRandom([
      spokenName + ' vừa mò lên voice lúc nửa đêm, giờ này chưa ngủ lại định ' + action + ' à?',
      'Cú đêm ' + spokenName + ' vừa ló mặt vào phòng, mất ngủ hay mới đi tăng ba về đấy?'
    ]);
  }
  if (totalMin >= 5 * 60 && totalMin <= 8 * 60 + 30) {
    return spokenName + ' vừa lên voice từ sáng sớm tinh mơ, dậy sớm hay là chưa ngủ đấy?';
  }
  if (totalMin >= 11 * 60 + 30 && totalMin <= 13 * 60) {
    return spokenName + ' vừa ghé phòng, ăn cơm trưa chưa mà đã vội lên hóng biến?';
  }
  if (totalMin >= 18 * 60 && totalMin <= 19 * 60 + 30) {
    return spokenName + ' vừa vào phòng, ăn cơm tối xong chưa mà đã trốn lên voice rồi?';
  }

  return null;
}

function buildJoinSpeech(member, spokenName, action) {
  // 20% doc theo khung gio dac biet (dem khuya, sang som, gio an)
  const timeLine = buildTimeAwareGreeting(spokenName, action);
  if (timeLine && Math.random() < 0.2) {
    return timeLine;
  }

  // 20% doc loi chao VIP rieng (neu co)
  const key = memberKeyOf(member);
  const vipList = CUSTOM_VIP_GREETINGS[key];
  if (vipList && vipList.length > 0 && Math.random() < 0.2) {
    return pickRandom(vipList)
      .replace(/\{name\}/g, spokenName)
      .replace(/\{action\}/g, action);
  }

  // 60-80% uu tien bo 12 cau VAO VOICE bua duyen 18+ moi!
  const res = pickNonRepeating(JOIN_PHRASES, lastJoinIndex);
  lastJoinIndex = res.idx;
  return res.item.replace(/\{name\}/g, spokenName);
}

function buildLeaveSpeech(spokenName) {
  const res = pickNonRepeating(LEAVE_PHRASES, lastLeaveIndex);
  lastLeaveIndex = res.idx;
  return res.item.replace(/\{name\}/g, spokenName);
}

function buildMoveSpeech(spokenName) {
  const res = pickNonRepeating(MOVE_PHRASES, lastMoveIndex);
  lastMoveIndex = res.idx;
  return res.item.replace(/\{name\}/g, spokenName);
}

function displayName(state) {
  return nameOf(state && state.member, state);
}

function channelName(state) {
  const channel = state && state.channel;
  if (channel && channel.name) return short(channel.name, 60);
  return 'kenh khong xac dinh';
}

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
    return {
      kind: 'leave',
      text: render(config.messages.leave, {
        user: userName,
        channel: channelName(oldState)
      }),
      speechText: buildLeaveSpeech(spokenName),
      channelObject: oldState.channel
    };
  }

  if (oldId && newId && oldId !== newId) {
    if (!config.notifyOnMove) return null;
    const userName = nameOf(member, newState);
    const spokenName = spokenNameOf(member, newState, config);
    return {
      kind: 'move',
      text: render(config.messages.move, {
        user: userName,
        from: channelName(oldState),
        to: channelName(newState)
      }),
      speechText: buildMoveSpeech(spokenName),
      channelObject: newState.channel
    };
  }

  if (oldId && newId && oldId === newId) {
    const now = Date.now();
    const uid = user.id || (newState && newState.id) || '';

    if (oldState && newState && !oldState.streaming && newState.streaming) {
      const lastStream = streamCooldowns.get(uid) || 0;
      if (now - lastStream >= STREAM_COOLDOWN_MS) {
        streamCooldowns.set(uid, now);
        const userName = nameOf(member, newState);
        const spokenName = spokenNameOf(member, newState, config);
        return {
          kind: 'stream',
          text: '📺 **' + userName + '** vừa bật stream trong kênh **' + channelName(newState) + '**',
          speechText: spokenName + ' vừa bật chia sẻ màn hình, anh em vào soi ngay!',
          channelObject: newState.channel
        };
      }
    }

    if (oldState && newState && oldState.selfMute !== newState.selfMute) {
      const history = (micToggleHistory.get(uid) || []).filter((t) => now - t <= MIC_SPAM_WINDOW_MS);
      history.push(now);
      micToggleHistory.set(uid, history);

      const lastSpam = micSpamCooldowns.get(uid) || 0;
      if (history.length >= MIC_SPAM_THRESHOLD && now - lastSpam >= MIC_SPAM_COOLDOWN_MS) {
        micSpamCooldowns.set(uid, now);
        const userName = nameOf(member, newState);
        const spokenName = spokenNameOf(member, newState, config);
        return {
          kind: 'mic_spam',
          text: '🎙️ **' + userName + '** bấm mic liên tục trong kênh **' + channelName(newState) + '**',
          speechText: 'Ơ kìa ' + spokenName + ', bấm mic ít thôi, hỏng nút bây giờ!',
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
  JOIN_PHRASES,
  LEAVE_PHRASES,
  MOVE_PHRASES,
  CUSTOM_VOICE_NAMES,
  CUSTOM_VIP_GREETINGS
};
