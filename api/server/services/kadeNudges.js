/**
 * KADE NUDGE ENGINE — delivery + the due-reminder/birthday sweep.
 * See api/models/kadeNudge.js for the channel model. Reminder cards are just
 * memory entries with type:'reminder' + dueAt (fields shipped June 30 2026);
 * the memory writer sets them when someone says "remind me ..." in any chat.
 * Server-side only, no Cowork/Claude dependency (Kade's July 1 rule).
 */
const mongoose = require('mongoose');
const { logger } = require('@librechat/data-schemas');
const { turnReadOptions } = require('~/server/utils/kadeTurnRead');
const {
  KadePushSub,
  KadeNudgePref,
  KadePendingNudge,
  KadeNudgeState,
} = require('~/models/kadeNudge');

let webpush = null;
let pushConfigured = false;
try {
  // Optional dep: everything falls back to the free 'chat' channel without it.
  // eslint-disable-next-line import/no-extraneous-dependencies
  webpush = require('web-push');
  const pub = process.env.KADE_VAPID_PUBLIC_KEY;
  const priv = process.env.KADE_VAPID_PRIVATE_KEY;
  if (pub && priv) {
    webpush.setVapidDetails(
      process.env.KADE_VAPID_SUBJECT || 'mailto:kademurdock@gmail.com',
      pub,
      priv,
    );
    pushConfigured = true;
  }
} catch (e) {
  logger.warn('[kadeNudges] web-push not available; push channel disabled:', e.message);
}

function isPushConfigured() {
  return pushConfigured;
}

/* Nov 29 2026, after the break-in: the web-push key pair was replaced. A browser subscription only
 * works with the server key it was made with, so each row keeps that key (vapidKey). Rows made
 * with another key, or before rows kept one, can never deliver again: sending skips them, and
 * pruneStalePushSubs (once, shortly after boot) removes them. */
function currentVapidKey() {
  return String(process.env.KADE_VAPID_PUBLIC_KEY || '').trim();
}

async function pruneStalePushSubs() {
  const key = currentVapidKey();
  if (!pushConfigured || !key) {
    return 0;
  }
  const r = await KadePushSub.deleteMany({ vapidKey: { $ne: key } });
  const n = (r && r.deletedCount) || 0;
  if (n) {
    logger.info(`[kadeNudges] removed ${n} push subscription(s) made with an older server key`);
  }
  return n;
}

// Keep review/demo seats isolated even when a browser or phone registers them.
// The bridge enforces the same list at its native push dispatcher.
function isTestUser(userId) {
  return ['6a6125d73939d20b95251078', '6a69074cc74d975de21f5b2a', '6a572e3be680dcdaadca0f04',
    ...String(process.env.NOTIFY_TEST_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean)]
    .includes(String(userId || ''));
}

/** ---- US Central time helpers (whole family is Missouri; DST-safe) ---- */
function chicagoParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    hh: Number(parts.hour === '24' ? 0 : parts.hour),
    mm: Number(parts.minute),
  };
}

/** "YYYY-MM-DD HH:mm" Central wall time -> UTC Date (tries both CST/CDT offsets, picks the one that round-trips). */
function chicagoToUtc(y, m, d, hh, mm) {
  for (const offsetHours of [5, 6]) {
    const candidate = new Date(Date.UTC(y, m - 1, d, hh + offsetHours, mm));
    const back = chicagoParts(candidate);
    if (back.y === y && back.m === m && back.d === d && back.hh === hh && back.mm === mm) {
      return candidate;
    }
  }
  // DST gap edge (2:30am on spring-forward night): just use CST
  return new Date(Date.UTC(y, m - 1, d, hh + 6, mm));
}

function parseCentralDateTime(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) {
    return null;
  }
  const dt = chicagoToUtc(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** ---- channels ---- */
async function sendPushToUser(userId, { title, body, url }) {
  if (isTestUser(userId)) return 0;
  if (!pushConfigured) {
    return 0;
  }
  const subs = await KadePushSub.find({ userId, vapidKey: currentVapidKey() }).lean();
  let delivered = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        sub.subscription,
        JSON.stringify({ title: title || 'Kade-AI', body: body || '', url: url || '/' }),
        { TTL: 60 * 60 * 24 },
      );
      delivered += 1;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        // subscription expired/revoked — prune it
        await KadePushSub.deleteOne({ _id: sub._id }).catch(() => {});
      } else {
        logger.warn(`[kadeNudges] push send failed (${err.statusCode}): ${err.message}`);
      }
    }
  }
  return delivered;
}

/* Nov 11 2026: `agentId` keeps a note for one character (a reminder that could not reach the
 * person's phone is told by the character who set it). Without it, any character may tell it. */
async function queueChatNudge(userId, text, type, agentId) {
  if (isTestUser(userId)) return;
  await KadePendingNudge.create({ userId, text, type, channel: 'chat', ...(agentId ? { agentId: String(agentId) } : {}) });
}

async function placeNudgeCall(userId, userName, phone, text) {
  if (isTestUser(userId)) return false;
  const bridgeUrl = (process.env.BRIDGE_URL || 'https://kade-ai-bridge-production.up.railway.app').replace(/\/$/, '');
  const secret = process.env.BRIDGE_SECRET;
  if (!secret || !phone) {
    return false;
  }
  const resp = await fetch(`${bridgeUrl}/outbound-call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: phone,
      secret,
      userId: String(userId),
      userName: userName || undefined,
      calleeName: userName || undefined,
      purpose: text,
      context: 'This is a friendly scheduled nudge call the person opted into on the website. Deliver the message conversationally, chat briefly if they want, keep it short.',
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    logger.warn(`[kadeNudges] nudge call failed (${resp.status}): ${errBody.slice(0, 200)}`);
    return false;
  }
  return true;
}

/**
 * Delivers one nudge to one user via their chosen channel for that type,
 * falling back to the free 'chat' channel when the fancier one can't work
 * (no push subscription / no phone number / bridge says no). Always records
 * the nudge in KadePendingNudge — for 'chat' as the actual carrier, for
 * push/call as an already-delivered history row (so /notifications can show
 * "what has nudged me lately" either way).
 */
async function deliverNudge(userId, text, { type = 'reminder', userName = '' } = {}) {
  if (isTestUser(userId)) return 'off';
  const prefs = (await KadeNudgePref.findOne({ userId }).lean()) || {};
  const channel = prefs[type === 'birthday' ? 'birthday' : 'reminders'] || 'chat';
  if (channel === 'off') {
    return 'off';
  }
  if (channel === 'push') {
    const sent = await sendPushToUser(userId, { title: 'Kade-AI', body: text, url: '/' });
    if (sent > 0) {
      await KadePendingNudge.create({ userId, text, type, channel: 'push', deliveredAt: new Date() });
      return 'push';
    }
    await queueChatNudge(userId, text, type);
    return 'chat';
  }
  if (channel === 'call') {
    const ok = await placeNudgeCall(userId, userName, prefs.phone, text).catch(() => false);
    if (ok) {
      await KadePendingNudge.create({ userId, text, type, channel: 'call', deliveredAt: new Date() });
      return 'call';
    }
    await queueChatNudge(userId, text, type);
    return 'chat';
  }
  await queueChatNudge(userId, text, type);
  return 'chat';
}

/** ---- next-chat pickup (called from the agent controller) ----
 * exceptTypes leaves those notes waiting (the phone lane skips the Library
 * digest, which is for Kade's chat only).
 * Nov 11 2026: a note kept for one character (agentId) is taken only on a turn
 * with that character; a pickup that names no character takes only notes kept
 * for nobody, which is every note made before this. */
async function takePendingChatNudges(userId, limit = 5, { exceptTypes, agentId } = {}) {
  const filter = { userId, channel: 'chat', deliveredAt: null };
  if (Array.isArray(exceptTypes) && exceptTypes.length) {
    filter.type = { $nin: exceptTypes };
  }
  filter.agentId = agentId ? { $in: [null, String(agentId)] } : null;
  /* DB-2: a turn waits on this read; it gives up after KADE_TURN_READ_MAX_MS (3 s). */
  const pending = await KadePendingNudge.find(filter, null, turnReadOptions())
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
  if (pending.length === 0) {
    return [];
  }
  /* TURN-9 (turn audit, Nov 12 2026): two turns at once could both read the same notes. The mark
   * now only touches notes still waiting, so each note goes to one turn: all marked = all ours,
   * none marked = another turn has them, some marked = keep the ones carrying our own stamp. */
  const ids = pending.map((p) => p._id);
  const at = new Date();
  const marked = await KadePendingNudge.updateMany(
    { _id: { $in: ids }, deliveredAt: null },
    { $set: { deliveredAt: at } },
  );
  const count = marked && typeof marked.modifiedCount === 'number' ? marked.modifiedCount : pending.length;
  if (count === 0) {
    return [];
  }
  if (count < pending.length) {
    const mine = await KadePendingNudge.find({ _id: { $in: ids }, deliveredAt: at }).select('_id').lean();
    const kept = new Set(mine.map((n) => String(n._id)));
    return pending.filter((p) => kept.has(String(p._id)));
  }
  return pending;
}

/** TURN-9 (turn audit, Nov 12 2026): put back notes a turn picked up but never got to say (stopped,
 * failed, replaced). Better said twice than never, but not forever: a note goes back at most
 * MAX_NOTE_RELEASES times, so stopping a reply that already said it cannot repeat it without end.
 * Never throws. */
const MAX_NOTE_RELEASES = 2;
async function releaseChatNudges(ids) {
  try {
    const list = (Array.isArray(ids) ? ids : []).filter(Boolean);
    if (!list.length) return 0;
    const r = await KadePendingNudge.updateMany(
      {
        _id: { $in: list },
        channel: 'chat',
        deliveredAt: { $ne: null },
        releases: { $not: { $gte: MAX_NOTE_RELEASES } },
      },
      { $set: { deliveredAt: null }, $inc: { releases: 1 } },
    );
    const n = (r && r.modifiedCount) || 0;
    logger.info(`[kadeNudges] released ${n} waiting note(s) from an unfinished turn`);
    return n;
  } catch (e) {
    logger.warn('[kadeNudges] release failed: ' + e.message);
    return 0;
  }
}

/** ---- the sweep ---- */
/* Nov 11 2026 (home agent cards 6 and 7): reminders, check-backs, timers and medicine times set
 * through kade_notify are rows of their own (services/kadeEveryday.js) and ride this same sweep:
 * posted in the person's chat with that character, then a push. Never reach-out. A failure here
 * never stops the memory-card reminders below. */
async function sweepEverydayDue() {
  try {
    return await require('./kadeEveryday').sweepDue();
  } catch (err) {
    logger.error('[kadeNudges] everyday reminder sweep failed:', err.message);
    return 0;
  }
}

async function sweepDueReminders() {
  const everyday = await sweepEverydayDue();
  const MemoryEntry = mongoose.models.MemoryEntry;
  if (!MemoryEntry) {
    return everyday;
  }
  const now = new Date();
  const due = await MemoryEntry.find({
    type: 'reminder',
    completed: { $ne: true },
    status: { $ne: 'superseded' },
    dueAt: { $ne: null, $lte: now },
  })
    .limit(50)
    .lean();
  let fired = 0;
  for (const entry of due) {
    try {
      const excluded = await require('@librechat/data-schemas').excludedMemoryConversations(String(entry.userId));
      if (entry.sourceConversationIds?.some((id) => excluded.includes(id))) continue;
      /* Nov 11 2026 review fix: "remind me at 8" can set a site reminder (kade_notify) AND the
       * keeper's own reminder card. When a site reminder sits within 30 minutes of this one, the
       * card's time is skipped so the person hears it once. KADE_REMIND_ALL=0 turns this off. */
      const twin = await require('./kadeEveryday')
        .hasSiteReminderNear(String(entry.userId), entry.dueAt)
        .catch(() => false);
      const staleDays = (now - new Date(entry.dueAt)) / 86400000;
      const suffix = staleDays > 1 ? ' (this one was scheduled a while back — the server may have been asleep)' : '';
      if (twin) {
        logger.info(`[kadeNudges] keeper reminder card skipped: a site reminder is set for the same time (user ${String(entry.userId).slice(0, 8)})`);
      } else {
        await deliverNudge(entry.userId, `Reminder: ${entry.value}${suffix}`, { type: 'reminder' });
      }
      const rec = String(entry.recurrence || '').toLowerCase();
      if (['daily', 'weekly', 'monthly', 'yearly'].includes(rec)) {
        const next = new Date(entry.dueAt);
        // advance PAST now so a long outage can't machine-gun every missed occurrence
        while (next <= now) {
          if (rec === 'daily') { next.setUTCDate(next.getUTCDate() + 1); }
          if (rec === 'weekly') { next.setUTCDate(next.getUTCDate() + 7); }
          if (rec === 'monthly') { next.setUTCMonth(next.getUTCMonth() + 1); }
          if (rec === 'yearly') { next.setUTCFullYear(next.getUTCFullYear() + 1); }
        }
        await MemoryEntry.updateOne({ _id: entry._id }, { $set: { dueAt: next } });
      } else {
        await MemoryEntry.updateOne({ _id: entry._id }, { $set: { completed: true } });
      }
      fired += 1;
    } catch (err) {
      logger.error('[kadeNudges] reminder delivery failed:', err.message);
    }
  }
  return fired + everyday;
}

async function sweepBirthdays() {
  const nowCentral = chicagoParts();
  if (nowCentral.hh < 9) {
    return 0; // birthdays fire from 9am Central, never earlier
  }
  const today = `${String(nowCentral.m).padStart(2, '0')}-${String(nowCentral.d).padStart(2, '0')}`;
  const todayFull = `${nowCentral.y}-${today}`;
  const state =
    (await KadeNudgeState.findById('singleton')) || new KadeNudgeState({ _id: 'singleton' });
  if (state.lastBirthdayDay === todayFull) {
    return 0;
  }
  state.lastBirthdayDay = todayFull;
  await state.save();
  const celebrants = await KadeNudgePref.find({
    birthdayDate: today,
    birthday: { $nin: ['off', '', null] },
  }).lean();
  let fired = 0;
  for (const prefs of celebrants) {
    try {
      await deliverNudge(
        prefs.userId,
        'Happy birthday!! Everybody at Kade-AI hopes it is a great one. Come say hi — your favorite character has been told and wants to celebrate.',
        { type: 'birthday' },
      );
      fired += 1;
    } catch (err) {
      logger.error('[kadeNudges] birthday delivery failed:', err.message);
    }
  }
  return fired;
}

/** July 12 2026 (Kade: "people need to be prompted to add a number"):
 * ONE-TIME chat nudge for users with no phone on file — daily pass from 10am
 * Central, marks promptedPhone so nobody ever hears it twice. Chat channel
 * only (zero permission, lands at the start of their next conversation). */
async function sweepPhonePrompts() {
  const nowCentral = chicagoParts();
  if (nowCentral.hh < 10) {
    return 0;
  }
  const today = `${nowCentral.y}-${String(nowCentral.m).padStart(2, '0')}-${String(nowCentral.d).padStart(2, '0')}`;
  const state =
    (await KadeNudgeState.findById('singleton')) || new KadeNudgeState({ _id: 'singleton' });
  if (state.lastPhonePromptDay === today) {
    return 0;
  }
  state.lastPhonePromptDay = today;
  await state.save();
  const User = mongoose.models.User;
  if (!User) {
    return 0;
  }
  const users = await User.find({}, '_id').lean();
  let fired = 0;
  for (const u of users) {
    try {
      const pref = await KadeNudgePref.findOne({ userId: u._id }).lean();
      if (pref && (pref.promptedPhone || (pref.phone && pref.phone.trim()))) {
        continue;
      }
      await KadeNudgePref.updateOne(
        { userId: u._id },
        { $set: { promptedPhone: true } },
        { upsert: true },
      );
      await queueChatNudge(
        u._id,
        'One-time tip from the platform: if you add your phone number on the Notifications & Reminders page (account menu), reminders can CALL you, and the Kade-AI phone line can know it\'s you when you call in. Totally optional — mention it casually and move on.',
        'reminder',
      );
      fired += 1;
    } catch (err) {
      logger.warn('[kadeNudges] phone prompt failed for a user: ' + err.message);
    }
  }
  return fired;
}

/* One sweep pass — extracted (July 18 2026, clock migration) so the bridge's
 * clock service can run it via POST /api/kade/clock/nudges. Identical work to
 * what the interval below always did. */
async function runNudgeSweepOnce() {
  const reminders = await sweepDueReminders();
  const birthdays = await sweepBirthdays();
  const phonePrompts = await sweepPhonePrompts();
  if (reminders || birthdays || phonePrompts) {
    logger.info(`[kadeNudges] sweep fired ${reminders} reminder(s), ${birthdays} birthday nudge(s), ${phonePrompts} phone prompt(s)`);
  }
  return { reminders, birthdays, phonePrompts };
}

let sweepTimer = null;
function startNudgeSweep() {
  const intervalMs = Number(process.env.KADE_NUDGE_SWEEP_INTERVAL_MS || 60000);
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    logger.info('[kadeNudges] sweep disabled (KADE_NUDGE_SWEEP_INTERVAL_MS=0)');
    return;
  }
  sweepTimer = setInterval(async () => {
    try {
      await runNudgeSweepOnce();
    } catch (err) {
      logger.error('[kadeNudges] sweep error:', err.message);
    }
  }, intervalMs);
  if (sweepTimer.unref) {
    sweepTimer.unref();
  }
  logger.info(`[kadeNudges] Nudge sweep started — every ${Math.round(intervalMs / 1000)}s (push ${pushConfigured ? 'CONFIGURED' : 'not configured — chat/call only'})`);
}


/** ---- Phase 2 (App Sleeping, July 18 2026): next-due reporting ----
 * While the app is awake it TELLS the bridge when the next reminder is due,
 * so the bridge's clock can stop poking every 60s and only wake the app when
 * something actually needs delivering. New reminders can only be created
 * while the app is awake (they come from live chats), so a 60s reporter
 * always gets the word out before Railway's idle-sleep window closes. */
async function computeNextDueAt() {
  /* Nov 11 2026: the soonest kade_notify reminder or medicine time counts too, so a sleeping
   * site is woken for a timer the same as for a memory-card reminder. */
  let everyday = null;
  try {
    everyday = await require('./kadeEveryday').nextDueAt();
  } catch (_) {
    everyday = null;
  }
  const MemoryEntry = mongoose.models.MemoryEntry;
  if (!MemoryEntry) {
    return everyday ? new Date(everyday).toISOString() : null;
  }
  const next = await MemoryEntry.findOne({
    type: 'reminder',
    completed: { $ne: true },
    status: { $ne: 'superseded' },
    dueAt: { $ne: null },
  })
    .sort({ dueAt: 1 })
    .select('dueAt')
    .lean();
  const times = [next && next.dueAt, everyday].filter(Boolean).map((d) => new Date(d).getTime());
  return times.length ? new Date(Math.min(...times)).toISOString() : null;
}

let dueReportTimer = null;
let lastReportedDue = 'unreported'; // sentinel: always report once on boot
function startDueTimeReporter() {
  const bridgeUrl = (process.env.BRIDGE_URL || 'https://kade-ai-bridge-production.up.railway.app').replace(/\/$/, '');
  const secret = process.env.BRIDGE_SECRET;
  if (!secret) {
    logger.warn('[kadeNudges] due-time reporter disabled — no BRIDGE_SECRET');
    return;
  }
  const intervalMs = Number(process.env.KADE_DUE_REPORT_INTERVAL_MS || 60000);
  dueReportTimer = setInterval(async () => {
    try {
      const nextDueAt = await computeNextDueAt();
      const key = nextDueAt || 'none';
      if (key === lastReportedDue) {
        return;
      }
      const resp = await fetch(`${bridgeUrl}/clock/next-due`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-kade-secret': secret },
        body: JSON.stringify({ nextDueAt }),
      });
      if (resp.ok) {
        lastReportedDue = key; // only mark reported on success — failures retry next tick
      }
    } catch (err) {
      logger.warn('[kadeNudges] due-time report failed (will retry): ' + err.message);
    }
  }, intervalMs);
  if (dueReportTimer.unref) {
    dueReportTimer.unref();
  }
  logger.info(`[kadeNudges] Due-time reporter started — every ${Math.round(intervalMs / 1000)}s (App Sleeping phase 2)`);
}

if (pushConfigured && process.env.NODE_ENV !== 'test') {
  const cleanup = setTimeout(() => {
    pruneStalePushSubs().catch((e) => logger.warn('[kadeNudges] stale push cleanup failed:', e.message));
  }, 30 * 1000);
  if (cleanup.unref) {
    cleanup.unref();
  }
}

module.exports = {
  isTestUser,
  isPushConfigured,
  currentVapidKey,
  pruneStalePushSubs,
  deliverNudge,
  sendPushToUser,
  queueChatNudge,
  takePendingChatNudges,
  releaseChatNudges,
  startNudgeSweep,
  runNudgeSweepOnce,
  computeNextDueAt,
  startDueTimeReporter,
  parseCentralDateTime,
  chicagoParts,
};
