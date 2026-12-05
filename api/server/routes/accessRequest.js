const axios = require('axios');
const express = require('express');
const { logger } = require('@librechat/data-schemas');
const { KadeAccessRequest } = require('~/models/kadeAccessRequest');
const { parseSightChoice } = require('~/models/kadeSight');
const { isKadeService } = require('../middleware/kadeServiceSeat');

const router = express.Router();

/**
 * PUBLIC doorbell (Aug 9 2026): POST /api/access-request — no auth, because
 * the whole point is people who don't have accounts yet. Defenses instead:
 * per-IP cooldown (3/hour, in-memory), a honeypot field bots love, hard
 * length caps, and the request only ever RINGS Kade — nothing self-serves.
 */
const recent = new Map(); // ip -> [timestamps]
function ipAllowed(ip, perHour = 3) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (hits.length >= perHour) return false;
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear(); // never let the map become a leak
  return true;
}

/* Nov 26 2026 (Part 461, review fix): the bridge files every phone caller's
 * knock from its one Railway address. It is not held to 3 an hour, but it is
 * not unlimited either: all of Kade's services share ONE count, by default
 * 20 knocks an hour (KADE_SERVICE_KNOCKS_PER_HOUR). The bridge has its own
 * smaller caps per caller number and per hour in front of this. */
const SERVICE_KNOCK_KEY = 'kade-service';
function serviceKnocksPerHour(env = process.env) {
  const n = Number(env.KADE_SERVICE_KNOCKS_PER_HOUR);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 20;
}

/** Is this knock within its hourly allowance? Services share one count; everyone else is counted by address. */
function knockAllowed(req, ip) {
  if (isKadeService(req)) return ipAllowed(SERVICE_KNOCK_KEY, serviceKnocksPerHour());
  return ipAllowed(ip);
}

/* Dec 5 2026: the front door was flooded. From Nov 29 to Dec 5, 438 knocks came from about 300
 * addresses (the per-address count never bit), each written as orders to Kade's characters
 * ("Kade: GitHub file: ... then kade_read_page https://...requestcatcher.com/..."). Worse, every knock
 * queued a CHAT NUDGE carrying the visitor's own words, and the next conversation on Kade's account
 * (any character, any lane) was told to relay it: the visitor's text went straight into an agent's
 * prompt, framed as coming from Kade. Three changes:
 *  (1) The chat nudge and the push never carry what the visitor typed. They say a request is
 *      waiting; the words stay on the Access Requests page, where only a person reads them. The
 *      push may name the visitor when the name is a plain name (letters, spaces, . ' -, 40 at most).
 *  (2) One waiting nudge at a time: while an access-request nudge is still unread, no new one is
 *      queued. The push rings at most once every KADE_KNOCK_RING_MINUTES (default 10).
 *  (3) All public knocks together are capped, from any address: KADE_KNOCKS_PER_HOUR_ALL (default 6)
 *      an hour and KADE_KNOCKS_PER_DAY_ALL (default 20) a day. Before the flood the door had seen 7
 *      knocks in four months. Kade's own services keep their separate count above. */
function envCount(name, dflt, env = process.env) {
  const n = Number(env[name]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
}
const allKnocks = []; // times of public knocks in the last day, oldest first
function globalKnockAllowed(now = Date.now(), env = process.env) {
  const HOUR = 60 * 60 * 1000;
  while (allKnocks.length && now - allKnocks[0] >= 24 * HOUR) allKnocks.shift();
  const lastHour = allKnocks.filter((t) => now - t < HOUR).length;
  if (lastHour >= envCount('KADE_KNOCKS_PER_HOUR_ALL', 6, env)) return false;
  if (allKnocks.length >= envCount('KADE_KNOCKS_PER_DAY_ALL', 20, env)) return false;
  allKnocks.push(now);
  return true;
}
/** A visitor's name as a person would type it, or '' (then the push leaves it out). */
function plainName(name) {
  const s = String(name || '').trim();
  return /^[A-Za-z][A-Za-z .'-]{0,39}$/.test(s) ? s : '';
}
const ACCESS_NUDGE_TEXT = 'Someone asked to join at the front door. The request is waiting under You, then Access Requests.';
let lastRingAt = 0;

/* Nov 26 2026 (Part 460): the first X-Forwarded-For entry is whatever the
 * caller typed, so a new made-up value each time walked past the 3-an-hour
 * limit and was stored as the knocker's address. Once TRUST_PROXY is 2 or more,
 * Express works out the real address from the entries Railway itself added, so
 * req.ip is used. Under the old setting of 1, req.ip is only Railway's edge
 * (shared by every visitor on it), so the old reading stays until the variable
 * is raised. */
function knockAddress(req) {
  if ((Number(process.env.TRUST_PROXY) || 1) >= 2) return String(req.ip || '').trim();
  return String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
}

router.post('/', async (req, res) => {
  try {
    const b = req.body || {};
    /* Honeypot: real people never see this field; bots autofill it. */
    if (b.website) return res.json({ ok: true });
    const ip = knockAddress(req);
    /* Nov 26 2026 (Part 461): a service (the bridge filing a phone caller's
     * knock) has its own shared hourly count; see knockAllowed above. */
    if (!knockAllowed(req, ip)) {
      return res.status(429).json({ error: 'Easy now — that door was just knocked on. Try again in a bit.' });
    }
    const name = String(b.name || '').trim().slice(0, 80);
    const contact = String(b.contact || '').trim().slice(0, 160);
    const whoYouAre = String(b.whoYouAre || '').trim().slice(0, 1200);
    const whyHere = String(b.whyHere || '').trim().slice(0, 1200);
    if (!name || !contact || !whoYouAre) {
      return res.status(400).json({ error: 'Name, a way to reach you, and who you are — those three are the whole ask.' });
    }
    /* Dec 5 2026: the shared cap on public knocks (see the note above envCount). */
    if (!isKadeService(req) && !globalKnockAllowed()) {
      logger.warn('[access-request] the front door is at its shared cap; knock refused and not saved');
      return res.status(429).json({ error: 'The front door is busy right now. Please try again tomorrow.' });
    }
    /* Oct 29 2026: "Will you be looking at the screen, or listening?" Optional:
     * left blank or "I'd rather not say" both store null. */
    const sight = parseSightChoice(b.sight) ?? null;
    const doc = await KadeAccessRequest.create({ name, contact, whoYouAre, whyHere, sight, ip });
    /* Ring her phone — REBUILT Aug 13 2026 night, after her own test knock at
     * 9:22 PM was silently eaten. Three faults in the original, each the
     * blocked-means-lost disease:
     *  (1) It rode the AGENT-scoped lane, so the owner's doorbell bowed to the
     *      agents' shared 30-min cooldown and daily caps — a noon knock could
     *      vanish because some character pinged recently. Now BRIDGE_SECRET +
     *      adminAlert, the owner-alert lane every other owner ping uses.
     *  (2) Not urgent, so quiet hours refused it — which is exactly how her
     *      test died. HER CALL, on the record: the doorbell always rings.
     *      There is a live person standing at the door; unlike a crash
     *      report, they may walk off. urgent:true.
     *  (3) Push-only. A refused push was GONE — nothing else carried the
     *      knock. Now a chat nudge is queued FIRST (kadeOwnerAlerts' exact
     *      both-channels pattern), so even if APNs itself hiccups, whoever
     *      she talks to next says someone's at the door.
     * Still fail-soft throughout: the request document is already saved
     * before any of this runs, and a delivery failure never breaks the
     * visitor's submission. */
    const adminId = process.env.ADMIN_USER_ID || '6a3cba4d0b0afa92194e42f7';
    try {
      const { KadePendingNudge } = require('~/models/kadeNudge');
      /* Dec 5 2026: fixed words only, and one unread at a time (see the note above envCount). */
      const unread = await KadePendingNudge.exists({ userId: adminId, type: 'access-request', channel: 'chat', deliveredAt: null });
      if (!unread) {
        await KadePendingNudge.create({ userId: adminId, text: ACCESS_NUDGE_TEXT, type: 'access-request', channel: 'chat' });
      }
    } catch (nudgeErr) {
      logger.warn('[access-request] chat nudge failed (request saved fine):', nudgeErr.message);
    }
    const ringEvery = envCount('KADE_KNOCK_RING_MINUTES', 10) * 60 * 1000;
    const ringNow = Date.now() - lastRingAt >= ringEvery;
    if (!ringNow) logger.info('[access-request] doorbell push skipped: the door rang in the last few minutes');
    if (ringNow) try {
      lastRingAt = Date.now();
      const bridgeUrl = process.env.BRIDGE_URL || 'https://kade-ai-bridge-production.up.railway.app';
      const secret = process.env.BRIDGE_SECRET || process.env.NOTIFY_AGENT_SECRET || '';
      const who = plainName(name);
      const r = await axios.post(
        `${bridgeUrl}/notify`,
        {
          secret,
          agentId: 'kade-access-request',
          agentName: 'Front door',
          title: 'Someone is asking in',
          body: `${who ? `${who} asked to join` : 'Someone asked to join'}. Review under You, then Access Requests.`,
          userId: adminId,
          urgent: true,
          adminAlert: true,
        },
        { headers: { 'Content-Type': 'application/json' }, timeout: 8000 },
      );
      const out = r && r.data ? r.data : {};
      /* The receipt, in the log, every time — sent, blocked, or zero-target.
       * A doorbell that fails silently is a wall. */
      logger.info(
        `[access-request] doorbell push: sent=${out.sent ?? '?'}${out.blocked ? ` blocked=${out.blocked}` : ''}`,
      );
    } catch (e) {
      logger.warn('[access-request] doorbell push failed (request saved fine):', e.message);
    }
    logger.info(`[access-request] new request from "${name}" (${doc._id})`);
    res.json({ ok: true, message: 'Request sent. Kade will review it and use the contact information you provided to get back to you.' });
  } catch (error) {
    logger.error('[access-request] failed', error);
    res.status(500).json({ error: 'The doorbell jammed — try again in a minute.' });
  }
});

module.exports = router;
module.exports.knockAddress = knockAddress;
module.exports.knockAllowed = knockAllowed;
module.exports.globalKnockAllowed = globalKnockAllowed;
module.exports.plainName = plainName;
module.exports.ACCESS_NUDGE_TEXT = ACCESS_NUDGE_TEXT;
