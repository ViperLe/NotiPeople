'use strict';

/**
 * Bang xep hang "Nghien Voice" hang tuan (theo gio Viet Nam UTC+7).
 * Ghi nhan tong thoi gian ngoi voice + so lan "mo bat" phong trong.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const STATS_FILE = path.join(os.tmpdir(), 'notipeople-voice-stats.json');

function getVietnamWeekKey(nowMs = Date.now()) {
  // Dich sang UTC+7 de tinh tuan Viet Nam (Thu 2 -> Chu Nhat)
  const vn = new Date(nowMs + 7 * 3600 * 1000);
  const d = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // 1 = Mon .. 7 = Sun
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(weekNo).padStart(2, '0');
}

function loadStore() {
  try {
    if (fs.existsSync(STATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.weekKey === getVietnamWeekKey()) {
        return parsed;
      }
    }
  } catch (_) {}
  return { weekKey: getVietnamWeekKey(), guilds: {} };
}

let store = loadStore();

function ensureCurrentWeek() {
  const current = getVietnamWeekKey();
  if (store.weekKey !== current) {
    store = { weekKey: current, guilds: {} };
    saveStore();
  }
}

function saveStore() {
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify(store), 'utf8');
  } catch (_) {
    /* bo qua neu he thong khong cho ghi */
  }
}

function ensureUser(guildId, userId, displayName, spokenName) {
  ensureCurrentWeek();
  if (!store.guilds[guildId]) store.guilds[guildId] = {};
  if (!store.guilds[guildId][userId]) {
    store.guilds[guildId][userId] = {
      userId,
      displayName: displayName || userId,
      spokenName: spokenName || displayName || userId,
      totalMs: 0,
      openCount: 0
    };
  } else {
    if (displayName) store.guilds[guildId][userId].displayName = displayName;
    if (spokenName) store.guilds[guildId][userId].spokenName = spokenName;
  }
  return store.guilds[guildId][userId];
}

function recordOpenRoom(guildId, userId, displayName, spokenName) {
  const entry = ensureUser(guildId, userId, displayName, spokenName);
  entry.openCount += 1;
  saveStore();
}

function recordSessionTime(guildId, userId, durationMs, displayName, spokenName) {
  if (!durationMs || durationMs < 1000) return;
  const entry = ensureUser(guildId, userId, displayName, spokenName);
  entry.totalMs += Math.min(durationMs, 24 * 3600 * 1000); // chan an toan 24h/phien
  saveStore();
}

function getLeaderboard(guildId, activeSessionsMap, limit = 10) {
  ensureCurrentWeek();
  const saved = store.guilds[guildId] || {};
  const merged = new Map();

  for (const [uid, rec] of Object.entries(saved)) {
    merged.set(uid, {
      userId: uid,
      displayName: rec.displayName || uid,
      spokenName: rec.spokenName || rec.displayName || uid,
      totalMs: rec.totalMs || 0,
      openCount: rec.openCount || 0,
      isOnlineNow: false
    });
  }

  // Cong them thoi gian dang ngoi truc tiep trong phong hien tai
  const now = Date.now();
  if (activeSessionsMap && typeof activeSessionsMap.values === 'function') {
    for (const s of activeSessionsMap.values()) {
      if (s.guildId !== guildId) continue;
      const elapsed = Math.max(0, now - s.joinedAt);
      const existing = merged.get(s.userId);
      if (existing) {
        existing.totalMs += elapsed;
        existing.isOnlineNow = true;
        if (s.displayName) existing.displayName = s.displayName;
        if (s.spokenName) existing.spokenName = s.spokenName;
      } else {
        merged.set(s.userId, {
          userId: s.userId,
          displayName: s.displayName || s.userId,
          spokenName: s.spokenName || s.displayName || s.userId,
          totalMs: elapsed,
          openCount: 0,
          isOnlineNow: true
        });
      }
    }
  }

  return {
    weekKey: store.weekKey,
    rows: Array.from(merged.values())
      .filter((r) => r.totalMs >= 1000 || r.openCount > 0)
      .sort((a, b) => b.totalMs - a.totalMs || b.openCount - a.openCount)
      .slice(0, limit)
  };
}

function formatDuration(ms) {
  const totalSec = Math.floor((ms || 0) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return h + 'g ' + m + 'p';
  if (m > 0) return m + 'p ' + s + 's';
  return s + 's';
}

module.exports = {
  getVietnamWeekKey,
  recordOpenRoom,
  recordSessionTime,
  getLeaderboard,
  formatDuration
};
