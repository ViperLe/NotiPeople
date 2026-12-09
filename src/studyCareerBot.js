'use strict';

/**
 * Bot rieng "Hooti Study & Career" — Chay 24/7 song song tren cung Render qua bien STUDY_BOT_TOKEN:
 *  1) #📚│tài-liệu-và-khóa-học (1580216295436320768):
 *      - Bai hoc tap & tai lieu sinh vien tu Threads (site:threads.com 14 ngay + tai khoan ruot)
 *      - Khoa hoc Udemy 100% Free Coupon (DiscUdemy English — dung nganh, trai nganh, ky nang song)
 *      - Bai ky nang & hoc tap tu YBOX.vn
 *      - Dong gop cua thanh vien qua /hoc share
 *  2) #💼│săn-job-kinh-tế-mkt (1580216297461911714):
 *      - Tap trung HA NOI, moi hinh thuc (Remote / Hybrid / Part-time / Full-time)
 *      - Linh vuc: Kinh te, Kinh doanh, Marketing, Brand
 *      - Uu tien TIER 1 (Intern / MT quyen loi ngon) -> TIER 2 (Executive / Junior)
 *      - Da nguon: LinkedIn Hanoi + YBOX Tuyen Dung [HN] + Threads Jobs Ha Noi!
 *  3) Nut "💾 Lưu về DM" duoi MOI bai dang + Lenh tong duy nhat /hoc!
 */

const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActivityType,
  SlashCommandBuilder,
  MessageFlags
} = require('discord.js');

const EPHEMERAL_FLAG = (MessageFlags && MessageFlags.Ephemeral) || 64;

const STUDY_CHANNEL_ID = process.env.STUDY_CHANNEL_ID || '1580216295436320768'; // 📚│tài-liệu-và-khóa-học
const JOBS_CHANNEL_ID = process.env.JOBS_CHANNEL_ID || '1580216297461911714'; // 💼│săn-job-kinh-tế-mkt
const POLL_INTERVAL_MS = Math.max(20 * 60 * 1000, Number(process.env.STUDY_POLL_INTERVAL_MS) || 90 * 60 * 1000); // 90 phut/lan

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'study-career-state.json');

let studyClient = null;
let pollTimer = null;
let isScanning = false;

let state = {
  seenStudy: [], // array of normalized keys (max 400)
  seenJobs: [], // array of normalized keys (max 400)
  studyArchive: [], // recent 120 items for /hoc tim
  jobArchive: [], // recent 120 items for /hoc job
  customThreadsAccounts: [] // user-added @handles
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        state.seenStudy = Array.isArray(parsed.seenStudy) ? parsed.seenStudy : [];
        state.seenJobs = Array.isArray(parsed.seenJobs) ? parsed.seenJobs : [];
        state.studyArchive = Array.isArray(parsed.studyArchive) ? parsed.studyArchive : [];
        state.jobArchive = Array.isArray(parsed.jobArchive) ? parsed.jobArchive : [];
        state.customThreadsAccounts = Array.isArray(parsed.customThreadsAccounts) ? parsed.customThreadsAccounts : [];
      }
    }
  } catch (_) {}
}

function saveState() {
  try {
    state.seenStudy = state.seenStudy.slice(-400);
    state.seenJobs = state.seenJobs.slice(-400);
    state.studyArchive = state.studyArchive.slice(0, 120);
    state.jobArchive = state.jobArchive.slice(0, 120);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (_) {}
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, d) => {
      try {
        return String.fromCodePoint(Number(d));
      } catch (_) {
        return '';
      }
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/https?:\/\/(www\.)?/g, '')
    .replace(/[^a-z0-9\u00c0-\u1ef9]+/g, '')
    .slice(0, 80);
}

async function fetchTextSafe(url, timeoutMs = 11_000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8'
      }
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.text();
  } catch (_) {
    clearTimeout(timer);
    return null;
  }
}

function parseGoogleNewsRss(xml) {
  if (!xml) return [];
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = decodeHtml((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const link = decodeHtml((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '');
    const pubDate = decodeHtml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
    const source = decodeHtml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '');
    if (!title || !link) continue;
    items.push({
      title: title.replace(/\s*-\s*Threads$/i, '').trim(),
      link,
      pubDate,
      pubTs: pubDate ? Date.parse(pubDate) || Date.now() : Date.now(),
      source
    });
  }
  items.sort((a, b) => b.pubTs - a.pubTs);
  return items;
}

// ============================================================================
// NGUON 1: TAI LIEU HOC TAP & KHOA HOC (THREADS + UDEMY FREE + YBOX)
// ============================================================================

function classifyStudyTopic(title) {
  const t = String(title || '').toLowerCase();
  if (/marketing|brand|seo|ads|business|kinh tế|kinh doanh|excel|finance|tài chính|sales|commercial|ecommerce|power bi|sql|accounting|freelanc/.test(t)) {
    return { tag: '🎯 Đúng ngành (Kinh tế / MKT / Business)', color: 0x00f5d4 };
  }
  if (/python|javascript|node|react|php|java|code|ai |chatgpt|prompt|data|figma|ui\/ux|design|canva|photoshop|api|dev|lập trình|web/.test(t)) {
    return { tag: '🔀 Trái ngành (IT / Data / AI / Design)', color: 0x5865f2 };
  }
  return { tag: '🌱 Kỹ năng sống & Học tập', color: 0xffb800 };
}

async function fetchThreadsStudyItems() {
  const queries = [
    'site:threads.com ("khóa học" OR "tài liệu" OR "drive" OR "notion" OR "udemy") ("sinh viên" OR "học tập" OR "miễn phí" OR "chia sẻ") when:14d',
    'site:threads.com ("kỹ năng sống" OR "tự học" OR "ielts" OR "excel" OR "marketing") ("tài liệu" OR "link" OR "khóa học") when:14d'
  ];

  // Bo sung cac tai khoan Threads ruot neu user da them bang /hoc them_threads
  if (state.customThreadsAccounts.length > 0) {
    const handles = state.customThreadsAccounts.slice(0, 6).map((h) => '"@' + h + '"').join(' OR ');
    queries.unshift('site:threads.com (' + handles + ') when:14d');
  }

  const out = [];
  for (const q of queries) {
    const xml = await fetchTextSafe(
      'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=vi&gl=VN&ceid=VN:vi'
    );
    const items = parseGoogleNewsRss(xml);
    for (const it of items.slice(0, 12)) {
      // Loc bo bai qua ngan hoac spam khong lien quan
      if (!it.title || it.title.length < 6) continue;
      if (/cá độ|lô đề|casino|18\+|sex/i.test(it.title)) continue;
      const cls = classifyStudyTopic(it.title);
      out.push({
        key: normKey('threads_study_' + it.title + '_' + (it.pubDate || '').slice(0, 16)),
        sourceLabel: '🧵 Threads Học Tập',
        tag: cls.tag,
        color: 0xa855f7,
        title: it.title,
        summary:
          'Bài chia sẻ học tập / tài liệu mới phát hiện trên **Threads** *(tài liệu Drive, Notion, lộ trình tự học hoặc kỹ năng cho sinh viên)*.\n👉 Bấm nút bên dưới để mở thẳng bài viết gốc trên Threads hoặc lưu về DM!',
        url: it.link,
        pubTs: it.pubTs
      });
    }
  }
  return out;
}

async function fetchUdemyFreeCourses() {
  const html = await fetchTextSafe('https://www.discudemy.com/language/English');
  if (!html) return [];

  const out = [];
  const cards = [...html.matchAll(/<a[^>]+class="card-header"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
  for (const m of cards.slice(0, 15)) {
    const url = decodeHtml(m[1]);
    const title = decodeHtml(m[2].replace(/<[^>]+>/g, ''));
    if (!title || !url || !url.startsWith('http')) continue;
    const cls = classifyStudyTopic(title);
    out.push({
      key: normKey('udemy_' + title),
      sourceLabel: '🎓 Udemy 100% Free Coupon',
      tag: cls.tag,
      color: cls.color,
      title: '[UDEMY FREE 100%] ' + title,
      summary:
        'Khóa học online trên **Udemy** đang mở **mã miễn phí 100%** (có giới hạn thời gian / lượt đăng ký).\n💡 *Mẹo: Bấm mở ngay → đăng ký vào tài khoản Udemy để sở hữu trọn đời!*',
      url,
      pubTs: Date.now()
    });
  }
  return out;
}

async function fetchYboxStudyItems() {
  const html = await fetchTextSafe('https://ybox.vn/ky-nang');
  if (!html) return [];

  const out = [];
  const links = [...html.matchAll(/href="(\/ky-nang\/[^"]+)"[^>]*>([^<]{18,160})<\/a>/gi)];
  const seen = new Set();
  for (const m of links) {
    const rel = m[1];
    const title = decodeHtml(m[2]);
    if (!title || seen.has(rel)) continue;
    seen.add(rel);
    const cls = classifyStudyTopic(title);
    out.push({
      key: normKey('ybox_study_' + rel),
      sourceLabel: '📖 YBOX Kỹ Năng & Học Tập',
      tag: cls.tag,
      color: 0xffb800,
      title,
      summary: 'Bài viết chia sẻ kỹ năng sống, tư duy học tập & phát triển bản thân dành cho sinh viên trên **YBOX.vn**.',
      url: 'https://ybox.vn' + rel,
      pubTs: Date.now()
    });
    if (out.length >= 10) break;
  }
  return out;
}

// ============================================================================
// NGUON 2: SAN JOB HA NOI (KINH TE / KINH DOANH / MARKETING / BRAND)
// UU TIEN: INTERN QUYEN LOI NGON (TIER 1) -> EXECUTIVE (TIER 2) + THREADS JOBS
// ============================================================================

const DOMAIN_REGEX =
  /marketing|brand|nhãn hàng|truyền thông|content|social|digital|seo|ads|performance|media|pr |trade|event|agency|kinh doanh|kinh tế|business|sales b2b|account|commercial|e-?commerce|thương mại điện tử|analyst|tài chính|finance|operations|growth|crm|management trainee|quản trị viên tập sự/i;

const BLACKLIST_JOB_REGEX =
  /mua bán nợ|nhắc phí|tín dụng đen|đa cấp|bảo vệ|tài xế|shipper|phục vụ bàn|tạp vụ|giáo viên tiếng trung|giáo viên mầm non|lập trình c\+\+|embedded/i;

const HANOI_OR_REMOTE_REGEX = /hà nội|ha noi|hanoi|\[hn\]|\(hn\)|\bhn\b|remote|online|tại nhà|toàn quốc|hybrid/i;
const ONLY_OTHER_CITY_REGEX = /^\[?(hcm|tp\.?\s*hcm|sài gòn|đà nẵng|cần thơ|bình dương|đồng nai)\]?/i;

function detectWorkMode(text) {
  const s = String(text || '').toLowerCase();
  const modes = [];
  if (/remote|từ xa|online|work from home|wfh/.test(s)) modes.push('🏠 Remote');
  if (/hybrid|linh hoạt/.test(s)) modes.push('🔄 Hybrid');
  if (/part[\s-]?time|bán thời gian/.test(s)) modes.push('⏰ Part-time');
  if (/full[\s-]?time|toàn thời gian/.test(s)) modes.push('🏢 Full-time');
  return modes.length > 0 ? modes.join(' • ') : '🏢 Full-time / Linh hoạt';
}

function detectIndustry(text) {
  const s = String(text || '').toLowerCase();
  if (/brand|nhãn hàng|abm/.test(s)) return '✨ Brand';
  if (/marketing|digital|content|social|seo|ads|trade|pr |media|growth|crm/.test(s)) return '📣 Marketing';
  if (/kinh tế|economics|finance|tài chính|analyst|bi |ba /.test(s)) return '📊 Kinh tế / Analyst';
  return '💼 Kinh doanh / Business';
}

/**
 * Cham diem uu tien Job:
 *  - Tier 1 (Intern / Thuc tap / Fresher / MT quyen loi ngon): score >= 70
 *  - Tier 2 (Executive / Junior / Chuyen vien): score 40..69
 */
function scoreJob(title, company, extraText, isThreads = false) {
  const full = (title + ' ' + company + ' ' + extraText).toLowerCase();
  if (BLACKLIST_JOB_REGEX.test(full)) return null;

  const isIntern = /intern|thực tập|tts\b|fresher|management trainee|quản trị viên tập sự|\bmt\b|trainee/.test(full);
  const isExec = /executive|specialist|chuyên viên|nhân viên kinh doanh|junior|associate|coordinator|account|analyst/.test(full);

  if (!isIntern && !isExec && !isThreads) return null;

  let score = isIntern ? 75 : 48;
  const perks = [];

  if (/trợ cấp|lương|allowance|paid|triệu|\d+m\b|\d+tr/.test(full)) {
    score += 12;
    perks.push('💰 Có lương / trợ cấp');
  }
  if (/remote|hybrid|linh hoạt/.test(full)) {
    score += 8;
    perks.push('🏠 Remote / Hybrid');
  }
  if (/part[\s-]?time/.test(full)) {
    score += 6;
    perks.push('⏰ Hỗ trợ Part-time sinh viên');
  }
  if (/chính thức|full-time|lên nhân viên|mentor|đào tạo/.test(full)) {
    score += 7;
    perks.push('🚀 Cơ hội lên chính thức / Đào tạo');
  }
  if (/capitaland|unilever|p&g|nestl|l'or|shopee|grab|masan|heineken|ogilvy|dentsu|fpt|vingroup|viettel|momo|vnpay|techcombank|vpbank|suntory|pepsi|kpmg|deloitte|pwc|ey|mckinsey|bcg|coca|samsung|lg /.test(full)) {
    score += 12;
    perks.push('🏢 Tập đoàn / MNC / Agency lớn');
  }

  const tier = isIntern ? 1 : 2;
  return {
    tier,
    score: Math.min(100, score),
    tierBadge: isThreads
      ? isIntern
        ? '🧵 THREADS • 🔥 INTERN HÀ NỘI'
        : '🧵 THREADS • ⭐ JOB HÀ NỘI'
      : isIntern
        ? '🔥 TIER 1 — INTERN / MT ƯU TIÊN'
        : '⭐ TIER 2 — EXECUTIVE / JUNIOR',
    color: isThreads ? 0xa855f7 : isIntern ? 0x00f5d4 : 0xffb800,
    industry: detectIndustry(full),
    workMode: detectWorkMode(full),
    perks: perks.length > 0 ? perks.join(' • ') : isIntern ? '✨ Cơ hội thực tập đúng ngành tại Hà Nội' : '✨ Vị trí Executive / Chuyên viên tại Hà Nội'
  };
}

async function fetchLinkedInHanoiJobs() {
  const queries = [
    'Marketing Intern OR Brand Intern',
    'Business Development Intern OR Business Analyst Intern',
    'Marketing Executive OR Brand Executive'
  ];
  const out = [];
  const seenLocal = new Set();

  for (const kw of queries) {
    const url =
      'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=' +
      encodeURIComponent(kw) +
      '&location=' +
      encodeURIComponent('Hanoi, Vietnam') +
      '&start=0';
    const html = await fetchTextSafe(url);
    if (!html) continue;

    const cards = html.split('<li>').slice(1);
    for (const c of cards.slice(0, 8)) {
      const title = decodeHtml((c.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '');
      const company = decodeHtml((c.match(/base-search-card__subtitle[^>]*>[\s\S]*?>([^<]+)<\/a>/) || [])[1] || '');
      const loc = decodeHtml((c.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/) || [])[1] || 'Hà Nội');
      const hrefRaw = (c.match(/base-card__full-link[^>]*href="([^"]+)"/) || [])[1] || '';
      const link = hrefRaw.split('?')[0];
      if (!title || !link || seenLocal.has(link)) continue;
      if (!DOMAIN_REGEX.test(title + ' ' + company)) continue;
      if (/ho chi minh|hồ chí minh|da nang|đà nẵng/i.test(loc) && !/hanoi|hà nội|remote/i.test(loc)) continue;

      const scored = scoreJob(title, company, loc, false);
      if (!scored) continue;
      seenLocal.add(link);

      out.push({
        key: normKey('li_' + link),
        sourceLabel: '💼 LinkedIn Hà Nội',
        title,
        company: company || 'Doanh nghiệp tại Hà Nội',
        location: loc || 'Hà Nội',
        url: link,
        ...scored,
        pubTs: Date.now()
      });
    }
  }
  return out;
}

async function fetchYboxHanoiJobs() {
  const html = await fetchTextSafe('https://ybox.vn/tuyen-dung');
  if (!html) return [];

  const out = [];
  const seen = new Set();
  const links = [...html.matchAll(/href="(\/tuyen-dung\/[^"]+)"[^>]*>([^<]{18,180})<\/a>/gi)];
  for (const m of links) {
    const rel = m[1];
    const title = decodeHtml(m[2]);
    if (!title || seen.has(rel)) continue;
    seen.add(rel);

    // Bat buoc Ha Noi / Remote & dung nganh Kinh te / Kinh doanh / Marketing / Brand
    if (ONLY_OTHER_CITY_REGEX.test(title) && !HANOI_OR_REMOTE_REGEX.test(title)) continue;
    if (!HANOI_OR_REMOTE_REGEX.test(title)) continue;
    if (!DOMAIN_REGEX.test(title)) continue;

    const scored = scoreJob(title, '', title, false);
    if (!scored) continue;

    out.push({
      key: normKey('ybox_job_' + rel),
      sourceLabel: '🇻🇳 YBOX Tuyển Dụng',
      title,
      company: 'Xem chi tiết trên YBOX',
      location: /remote|online/i.test(title) ? 'Hà Nội / Remote' : 'Hà Nội',
      url: 'https://ybox.vn' + rel,
      ...scored,
      pubTs: Date.now()
    });
  }
  return out;
}

async function fetchThreadsHanoiJobs() {
  const q =
    'site:threads.com ("tuyển" OR "intern" OR "thực tập" OR "tuyển dụng") ("marketing" OR "brand" OR "kinh doanh" OR "kinh tế" OR "content") ("Hà Nội" OR "HN" OR "remote" OR "hybrid") when:14d';
  const xml = await fetchTextSafe(
    'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=vi&gl=VN&ceid=VN:vi'
  );
  const items = parseGoogleNewsRss(xml);
  const out = [];

  for (const it of items.slice(0, 10)) {
    if (!it.title || it.title.length < 6) continue;
    if (ONLY_OTHER_CITY_REGEX.test(it.title) && !HANOI_OR_REMOTE_REGEX.test(it.title)) continue;
    const scored = scoreJob(it.title, 'Threads HR / Recruiter', 'Hà Nội intern marketing brand', true);
    if (!scored) continue;

    out.push({
      key: normKey('threads_job_' + it.title + '_' + (it.pubDate || '').slice(0, 16)),
      sourceLabel: '🧵 Threads Jobs Hà Nội',
      title: it.title,
      company: 'Bài đăng tuyển dụng trên Threads',
      location: 'Hà Nội (Remote / Hybrid / Part-time / Full-time)',
      url: it.link,
      ...scored,
      pubTs: it.pubTs
    });
  }
  return out;
}

// ============================================================================
// EMBED BUILDERS + NUT "💾 LƯU VỀ DM"
// ============================================================================

function buildStudyPayload(item) {
  const embed = new EmbedBuilder()
    .setColor(item.color || 0x00f5d4)
    .setTitle(item.title.slice(0, 240))
    .setURL(item.url)
    .setDescription(
      '🏷️ **Phân loại:** ' +
        item.tag +
        '\n📡 **Nguồn:** ' +
        item.sourceLabel +
        '\n\n' +
        item.summary
    )
    .setFooter({ text: 'Hooti Study & Career • Bấm 💾 Lưu về DM để giữ lại học dần không lo trôi!' })
    .setTimestamp(item.pubTs || Date.now());

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel('Mở tài liệu / Khóa học').setEmoji('🔗').setStyle(ButtonStyle.Link).setURL(item.url),
    new ButtonBuilder().setCustomId('study:save_dm').setLabel('Lưu về DM').setEmoji('💾').setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

function buildJobPayload(job) {
  const embed = new EmbedBuilder()
    .setColor(job.color || 0x00f5d4)
    .setTitle(job.title.slice(0, 240))
    .setURL(job.url)
    .setDescription(
      '**' +
        job.tierBadge +
        '** *(Điểm ưu tiên: `' +
        job.score +
        '/100`)*\n\n' +
        '🏢 **Công ty / Nguồn:** ' +
        job.company +
        '\n📍 **Khu vực:** ' +
        job.location +
        '\n🧭 **Hình thức:** ' +
        job.workMode +
        '\n🏷️ **Lĩnh vực:** ' +
        job.industry +
        '\n✨ **Điểm nổi bật:** ' +
        job.perks +
        '\n📡 **Kênh quét:** ' +
        job.sourceLabel
    )
    .setFooter({ text: 'Hooti Careers Hà Nội • Ưu tiên Intern quyền lợi ngon → Executive • Bấm 💾 Lưu về DM!' })
    .setTimestamp(job.pubTs || Date.now());

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel('Xem & Ứng tuyển ngay').setEmoji('🔗').setStyle(ButtonStyle.Link).setURL(job.url),
    new ButtonBuilder().setCustomId('study:save_dm').setLabel('Lưu Job về DM').setEmoji('💾').setStyle(ButtonStyle.Success)
  );

  return { embeds: [embed], components: [row] };
}

// ============================================================================
// SYNC CHONG TRUNG TU DISCORD + SCANNER LOOP
// ============================================================================

async function hydrateSeenFromChannel(channelId, targetArray) {
  try {
    const ch = await studyClient.channels.fetch(channelId).catch(() => null);
    if (!ch) return 0;
    const msgs = await ch.messages.fetch({ limit: 40 }).catch(() => null);
    if (!msgs) return 0;
    let added = 0;
    for (const m of msgs.values()) {
      const emb = m.embeds && m.embeds[0];
      if (!emb) continue;
      const k1 = emb.url ? normKey(emb.url) : '';
      const k2 = emb.title ? normKey(emb.title) : '';
      if (k1 && !targetArray.includes(k1)) {
        targetArray.push(k1);
        added++;
      }
      if (k2 && !targetArray.includes(k2)) {
        targetArray.push(k2);
        added++;
      }
    }
    return added;
  } catch (_) {
    return 0;
  }
}

function isSeen(seenList, item) {
  const k1 = item.key;
  const k2 = normKey(item.url);
  const k3 = normKey(item.title);
  return seenList.includes(k1) || seenList.includes(k2) || seenList.includes(k3);
}

function markSeen(seenList, item) {
  seenList.push(item.key, normKey(item.url), normKey(item.title));
}

async function runStudyAndJobScan(isFirstBoot = false) {
  if (isScanning || !studyClient || !studyClient.isReady()) return { studySent: 0, jobsSent: 0 };
  isScanning = true;
  let studySent = 0;
  let jobsSent = 0;

  try {
    const studyCh = await studyClient.channels.fetch(STUDY_CHANNEL_ID).catch(() => null);
    const jobsCh = await studyClient.channels.fetch(JOBS_CHANNEL_ID).catch(() => null);

    // 1. QUET TAI LIEU & KHOA HOC (Threads + Udemy Free + YBOX)
    if (studyCh && typeof studyCh.send === 'function') {
      const [thStudy, udemy, yboxStudy] = await Promise.all([
        fetchThreadsStudyItems().catch(() => []),
        fetchUdemyFreeCourses().catch(() => []),
        fetchYboxStudyItems().catch(() => [])
      ]);

      // Tron xen ke de kenh luon da dang: 1 Threads + 2 Udemy + 1 YBOX
      const freshThreads = thStudy.filter((x) => !isSeen(state.seenStudy, x));
      const freshUdemy = udemy.filter((x) => !isSeen(state.seenStudy, x));
      const freshYbox = yboxStudy.filter((x) => !isSeen(state.seenStudy, x));

      const maxStudy = isFirstBoot ? 4 : 3;
      const pickedStudy = [];
      if (freshThreads[0]) pickedStudy.push(freshThreads[0]);
      if (freshUdemy[0]) pickedStudy.push(freshUdemy[0]);
      if (freshUdemy[1] && pickedStudy.length < maxStudy) pickedStudy.push(freshUdemy[1]);
      if (freshYbox[0] && pickedStudy.length < maxStudy) pickedStudy.push(freshYbox[0]);
      for (const extra of [...freshThreads.slice(1), ...freshUdemy.slice(2), ...freshYbox.slice(1)]) {
        if (pickedStudy.length >= maxStudy) break;
        pickedStudy.push(extra);
      }

      for (const item of pickedStudy) {
        await studyCh.send(buildStudyPayload(item)).catch(() => {});
        markSeen(state.seenStudy, item);
        state.studyArchive.unshift({
          title: item.title,
          tag: item.tag,
          source: item.sourceLabel,
          url: item.url,
          at: Date.now()
        });
        studySent++;
        await sleep(1000);
      }
    }

    // 2. QUET JOB HA NOI (LinkedIn + YBOX + Threads — Uu tien Intern -> Executive)
    if (jobsCh && typeof jobsCh.send === 'function') {
      const [liJobs, ybJobs, thJobs] = await Promise.all([
        fetchLinkedInHanoiJobs().catch(() => []),
        fetchYboxHanoiJobs().catch(() => []),
        fetchThreadsHanoiJobs().catch(() => [])
      ]);

      const freshLi = liJobs.filter((x) => !isSeen(state.seenJobs, x)).sort((a, b) => b.score - a.score);
      const freshYb = ybJobs.filter((x) => !isSeen(state.seenJobs, x)).sort((a, b) => b.score - a.score);
      const freshTh = thJobs.filter((x) => !isSeen(state.seenJobs, x));

      const maxJobs = isFirstBoot ? 5 : 4;
      const pickedJobs = [];

      // Uu tien Tier 1 Intern truoc, luon kem it nhat 1 bai tu Threads & 1 bai tu YBOX/LinkedIn
      const allMain = [...freshLi, ...freshYb].sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : b.score - a.score));
      if (allMain[0]) pickedJobs.push(allMain[0]);
      if (allMain[1]) pickedJobs.push(allMain[1]);
      if (freshTh[0]) pickedJobs.push(freshTh[0]);
      for (const j of [...allMain.slice(2), ...freshTh.slice(1)]) {
        if (pickedJobs.length >= maxJobs) break;
        if (!pickedJobs.some((p) => p.key === j.key)) pickedJobs.push(j);
      }

      for (const job of pickedJobs) {
        await jobsCh.send(buildJobPayload(job)).catch(() => {});
        markSeen(state.seenJobs, job);
        state.jobArchive.unshift({
          title: job.title,
          company: job.company,
          tier: job.tier,
          workMode: job.workMode,
          industry: job.industry,
          source: job.sourceLabel,
          url: job.url,
          at: Date.now()
        });
        jobsSent++;
        await sleep(1000);
      }
    }

    saveState();
    console.log('[studyBot] Hoan tat quet: +' + studySent + ' tai lieu/khoa hoc, +' + jobsSent + ' job Ha Noi.');
    return { studySent, jobsSent };
  } catch (err) {
    console.error('[studyBot] Loi quet du lieu:', err && err.message ? err.message : err);
    return { studySent, jobsSent, error: err && err.message ? err.message : String(err) };
  } finally {
    isScanning = false;
  }
}

// ============================================================================
// SLASH COMMAND /hoc (TREN RIENG BOT HOOTI STUDY & CAREER)
// ============================================================================

function buildStudySlashCommands() {
  return [
    new SlashCommandBuilder()
      .setName('hoc')
      .setDescription('🎓 Phòng Học & Sự Nghiệp: Quét tài liệu/Udemy/Threads, lọc Job Hà Nội & chia sẻ tài liệu!')
      .addSubcommand((sc) =>
        sc.setName('quet').setDescription('🔄 Quét ngay tài liệu (Threads/Udemy/YBOX) & Job Hà Nội mới nhất!')
      )
      .addSubcommand((sc) =>
        sc
          .setName('tim')
          .setDescription('🔍 Tìm nhanh tài liệu / khóa học trong kho đã quét')
          .addStringOption((o) =>
            o.setName('tu_khoa').setDescription('Từ khóa cần tìm (VD: excel, marketing, python, ielts, threads)').setRequired(true)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('job')
          .setDescription('💼 Lọc nhanh Job Kinh tế / Kinh doanh / Marketing / Brand tại Hà Nội')
          .addStringOption((o) =>
            o
              .setName('cap_bac')
              .setDescription('Lọc theo cấp bậc')
              .setRequired(false)
              .addChoices(
                { name: '🔥 Intern / Fresher / MT (Ưu tiên)', value: 'intern' },
                { name: '⭐ Executive / Junior / Chuyên viên', value: 'exec' }
              )
          )
          .addStringOption((o) =>
            o
              .setName('hinh_thuc')
              .setDescription('Lọc hình thức làm việc')
              .setRequired(false)
              .addChoices(
                { name: '🏠 Remote', value: 'remote' },
                { name: '🔄 Hybrid', value: 'hybrid' },
                { name: '⏰ Part-time', value: 'part-time' },
                { name: '🏢 Full-time', value: 'full-time' }
              )
          )
          .addStringOption((o) =>
            o.setName('tu_khoa').setDescription('Từ khóa thêm (VD: brand, digital, content, analyst)').setRequired(false)
          )
      )
      .addSubcommand((sc) =>
        sc
          .setName('share')
          .setDescription('📤 Chia sẻ link bài Threads / Drive / Khóa học hay vào kênh Tài Liệu')
          .addStringOption((o) => o.setName('link').setDescription('Link Drive / Threads / Khóa học').setRequired(true))
          .addStringOption((o) => o.setName('tieu_de').setDescription('Tiêu đề ngắn gọn dễ hiểu').setRequired(true).setMaxLength(150))
          .addStringOption((o) =>
            o
              .setName('nhom')
              .setDescription('Phân loại tài liệu')
              .setRequired(false)
              .addChoices(
                { name: '🎯 Đúng ngành (Kinh tế / MKT / Business)', value: '🎯 Đúng ngành (Kinh tế / MKT / Business)' },
                { name: '🔀 Trái ngành (IT / Data / AI / Design)', value: '🔀 Trái ngành (IT / Data / AI / Design)' },
                { name: '🌱 Kỹ năng sống & Học tập', value: '🌱 Kỹ năng sống & Học tập' }
              )
          )
          .addStringOption((o) => o.setName('mo_ta').setDescription('Ghi chú ngắn nội dung tài liệu').setRequired(false).setMaxLength(300))
      )
      .addSubcommand((sc) =>
        sc
          .setName('them_threads')
          .setDescription('🧵 Thêm username tài khoản Threads học tập/tuyển dụng vào danh sách ưu tiên')
          .addStringOption((o) =>
            o.setName('username').setDescription('Username Threads (VD: _studywithmit_9 — không cần dấu @)').setRequired(true)
          )
      )
      .toJSON()
  ];
}

// ============================================================================
// KHOI DONG BOT RIENG "HOOTI STUDY & CAREER"
// ============================================================================

async function startStudyCareerBot() {
  const token = String(process.env.STUDY_BOT_TOKEN || '').trim();
  if (!token) {
    console.log('[studyBot] Chua cau hinh STUDY_BOT_TOKEN — bo qua khoi dong bot Hooti Study & Career.');
    return null;
  }

  loadState();

  studyClient = new Client({
    intents: [GatewayIntentBits.Guilds]
  });

  studyClient.once('clientReady', async () => {
    console.log('=================================================');
    console.log(' [studyBot] Bot online: ' + studyClient.user.tag);
    console.log(' [studyBot] Kenh Tai Lieu: ' + STUDY_CHANNEL_ID);
    console.log(' [studyBot] Kenh Job Ha Noi: ' + JOBS_CHANNEL_ID);
    console.log(' [studyBot] Chu ky quet: ' + Math.round(POLL_INTERVAL_MS / 60000) + ' phut');
    console.log('=================================================');

    try {
      studyClient.user.setPresence({
        activities: [{ name: 'khóa học & Job Hà Nội 🎓', type: ActivityType.Watching }],
        status: 'online'
      });
    } catch (_) {}

    // Tu dong gan Avatar Neon neu bot moi tao chua co avatar
    try {
      const avPath = path.join(__dirname, 'avatar-study.jpg');
      if (!studyClient.user.avatar && fs.existsSync(avPath)) {
        await studyClient.user.setAvatar(avPath);
        console.log('[studyBot] Da tu dong cap nhat Avatar Neon cho Hooti Study & Career!');
      }
    } catch (err) {
      console.warn('[studyBot] Khong doi duoc avatar tu dong:', err && err.message ? err.message : err);
    }

    const cmds = buildStudySlashCommands();
    for (const guild of studyClient.guilds.cache.values()) {
      await guild.commands.set(cmds).catch(() => {});
    }

    const h1 = await hydrateSeenFromChannel(STUDY_CHANNEL_ID, state.seenStudy);
    const h2 = await hydrateSeenFromChannel(JOBS_CHANNEL_ID, state.seenJobs);
    const isFresh = h1 === 0 && h2 === 0;
    console.log('[studyBot] Da dong bo chong trung tu Discord (' + h1 + ' tai lieu, ' + h2 + ' job).');

    await runStudyAndJobScan(isFresh);

    if (!pollTimer) {
      pollTimer = setInterval(() => {
        runStudyAndJobScan(false).catch(() => {});
      }, POLL_INTERVAL_MS);
    }
  });

  studyClient.on('interactionCreate', async (interaction) => {
    try {
      // 1. NUT "💾 LƯU VỀ DM"
      if (interaction.isButton() && interaction.customId === 'study:save_dm') {
        const origEmbed = interaction.message && interaction.message.embeds && interaction.message.embeds[0];
        if (!origEmbed) {
          return interaction.reply({ content: '⚠️ Không tìm thấy nội dung bài để lưu!', flags: EPHEMERAL_FLAG });
        }
        const savedEmbed = EmbedBuilder.from(origEmbed).setFooter({
          text: '💾 Đã lưu từ Phòng Học Hooti Fruitti • Bấm tiêu đề để mở link gốc'
        });

        const urlBtn = origEmbed.url
          ? [
              new ActionRowBuilder().addComponents(
                new ButtonBuilder().setLabel('Mở link gốc').setEmoji('🔗').setStyle(ButtonStyle.Link).setURL(origEmbed.url)
              )
            ]
          : [];

        try {
          await interaction.user.send({
            content: '💾 **Bạn vừa lưu mục này từ Hooti Fruitti:**',
            embeds: [savedEmbed],
            components: urlBtn
          });
          return interaction.reply({
            content: '✅ Đã gửi lưu thẳng vào **Tin nhắn riêng (DM)** của bạn rồi nhé!',
            flags: EPHEMERAL_FLAG
          });
        } catch (_) {
          return interaction.reply({
            content:
              '⚠️ Bot không gửi được DM do bạn đang khóa tin nhắn từ thành viên server! *(Bật Privacy Settings → Allow Direct Messages from Server Members)*\n🔗 Link gốc: ' +
              (origEmbed.url || '(xem trên bài viết)'),
            flags: EPHEMERAL_FLAG
          });
        }
      }

      // 2. LENH SLASH /hoc
      if (!interaction.isChatInputCommand() || interaction.commandName !== 'hoc') return;
      const sub = interaction.options.getSubcommand();

      if (sub === 'quet') {
        await interaction.deferReply({ flags: EPHEMERAL_FLAG });
        const res = await runStudyAndJobScan(false);
        return interaction.editReply(
          '✅ Đã quét xong nguồn **Threads + Udemy Free + YBOX + LinkedIn Hà Nội**!\n' +
            '• 📚 Tài liệu & Khóa học mới: **`+' +
            res.studySent +
            '`** tại <#' +
            STUDY_CHANNEL_ID +
            '>\n' +
            '• 💼 Job Hà Nội mới: **`+' +
            res.jobsSent +
            '`** tại <#' +
            JOBS_CHANNEL_ID +
            '>'
        );
      }

      if (sub === 'tim') {
        const kw = interaction.options.getString('tu_khoa', true).trim().toLowerCase();
        const found = state.studyArchive
          .filter((x) => (x.title + ' ' + x.tag + ' ' + x.source).toLowerCase().includes(kw))
          .slice(0, 8);
        if (!found.length) {
          return interaction.reply({
            content: '🔎 Chưa thấy tài liệu nào khớp từ khóa `' + kw + '` trong kho gần đây — thử gõ `/hoc quet` hoặc từ khóa ngắn hơn nhé!',
            flags: EPHEMERAL_FLAG
          });
        }
        const lines = found.map((x, i) => '**' + (i + 1) + '.** [' + x.title.slice(0, 95) + '](' + x.url + ')\n↳ ' + x.tag + ' • ' + x.source);
        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x00f5d4)
              .setTitle('🔎 Kết quả tìm tài liệu: "' + kw + '"')
              .setDescription(lines.join('\n\n'))
          ],
          flags: EPHEMERAL_FLAG
        });
      }

      if (sub === 'job') {
        const tierOpt = interaction.options.getString('cap_bac');
        const modeOpt = interaction.options.getString('hinh_thuc');
        const kwOpt = (interaction.options.getString('tu_khoa') || '').trim().toLowerCase();

        const found = state.jobArchive
          .filter((j) => {
            if (tierOpt === 'intern' && j.tier !== 1) return false;
            if (tierOpt === 'exec' && j.tier !== 2) return false;
            if (modeOpt && !String(j.workMode || '').toLowerCase().includes(modeOpt)) return false;
            if (kwOpt && !(j.title + ' ' + j.company + ' ' + j.industry).toLowerCase().includes(kwOpt)) return false;
            return true;
          })
          .slice(0, 8);

        if (!found.length) {
          return interaction.reply({
            content: '🔎 Chưa có job Hà Nội nào khớp bộ lọc này trong kho gần đây — bấm `/hoc quet` để kéo thêm job mới nhé!',
            flags: EPHEMERAL_FLAG
          });
        }

        const lines = found.map(
          (j, i) =>
            '**' +
            (i + 1) +
            '.** ' +
            (j.tier === 1 ? '🔥' : '⭐') +
            ' [' +
            j.title.slice(0, 90) +
            '](' +
            j.url +
            ')\n↳ 🏢 ' +
            j.company +
            ' • ' +
            j.workMode +
            ' • ' +
            j.source
        );

        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xffb800)
              .setTitle('💼 Lọc Job Hà Nội (Kinh tế / Kinh doanh / Marketing / Brand)')
              .setDescription(lines.join('\n\n'))
          ],
          flags: EPHEMERAL_FLAG
        });
      }

      if (sub === 'share') {
        const link = interaction.options.getString('link', true).trim();
        const title = interaction.options.getString('tieu_de', true).trim();
        const group = interaction.options.getString('nhom') || classifyStudyTopic(title).tag;
        const desc = (interaction.options.getString('mo_ta') || '').trim();
        if (!/^https?:\/\//i.test(link)) {
          return interaction.reply({ content: '❌ Link phải bắt đầu bằng `http://` hoặc `https://` nhé!', flags: EPHEMERAL_FLAG });
        }

        const item = {
          key: normKey('share_' + link),
          sourceLabel: '🤝 Chia sẻ từ <@' + interaction.user.id + '>',
          tag: group,
          color: 0x57f287,
          title,
          summary: (desc ? desc + '\n\n' : '') + 'Cảm ơn <@' + interaction.user.id + '> đã đóng góp tài liệu cho Phòng Học Hooti Fruitti! 🎉',
          url: link,
          pubTs: Date.now()
        };

        const studyCh = await studyClient.channels.fetch(STUDY_CHANNEL_ID).catch(() => null);
        if (studyCh) {
          await studyCh.send(buildStudyPayload(item));
        }
        markSeen(state.seenStudy, item);
        state.studyArchive.unshift({ title, tag: group, source: 'Thành viên chia sẻ', url: link, at: Date.now() });
        saveState();

        return interaction.reply({
          content: '✅ Đã đăng tài liệu **' + title + '** vào <#' + STUDY_CHANNEL_ID + '> kèm nút **💾 Lưu về DM**!',
          flags: EPHEMERAL_FLAG
        });
      }

      if (sub === 'them_threads') {
        const handle = interaction.options.getString('username', true).replace(/^@/, '').trim().toLowerCase();
        if (!/^[a-z0-9._]{2,35}$/.test(handle)) {
          return interaction.reply({ content: '❌ Username Threads không hợp lệ!', flags: EPHEMERAL_FLAG });
        }
        if (!state.customThreadsAccounts.includes(handle)) {
          state.customThreadsAccounts.push(handle);
          saveState();
        }
        return interaction.reply({
          content:
            '🧵 Đã thêm **`@' +
            handle +
            '`** vào danh sách theo dõi ưu tiên trên Threads! *(Hiện đang theo dõi thêm: ' +
            state.customThreadsAccounts.map((x) => '`@' + x + '`').join(', ') +
            ')*',
          flags: EPHEMERAL_FLAG
        });
      }
    } catch (err) {
      console.error('[studyBot] Loi interaction:', err && err.message ? err.message : err);
    }
  });

  studyClient.on('error', (err) => {
    console.error('[studyBot] Loi ket noi:', err && err.message ? err.message : err);
  });

  studyClient.login(token).catch((err) => {
    console.error('[studyBot] Khong dang nhap duoc STUDY_BOT_TOKEN:', err && err.message ? err.message : err);
  });

  return studyClient;
}

function getStudyBotStatus() {
  return {
    configured: Boolean(process.env.STUDY_BOT_TOKEN),
    tag: studyClient && studyClient.user ? studyClient.user.tag : null,
    studySaved: state.studyArchive.length,
    jobsSaved: state.jobArchive.length
  };
}

module.exports = {
  STUDY_CHANNEL_ID,
  JOBS_CHANNEL_ID,
  startStudyCareerBot,
  getStudyBotStatus
};
