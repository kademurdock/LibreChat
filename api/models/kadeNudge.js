/**
 * KADE NUDGE ENGINE (July 11 2026) — proactive, opt-in notifications.
 *
 * Three delivery channels, chosen PER PERSON per nudge type on /notifications:
 *   'chat' (default) — the nudge is queued and the next conversation opens with
 *           it, relayed naturally by whatever character they talk to. Zero
 *           permissions, zero cost, works for every user from day one.
 *   'push' — real Web Push to their installed PWA (iOS 16.4+ Home Screen app,
 *           any Android/desktop browser). Free per message.
 *   'call' — the bridge phones them and a character says it out loud
 *           (existing /outbound-call machinery: AI disclosure, caps,
 *           allowlist, cooldowns all apply). Pennies per call.
 *   'off'  — that nudge type never fires for them.
 */
const mongoose = require('mongoose');

const pushSubSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true },
    subscription: { type: mongoose.Schema.Types.Mixed, required: true },
    /** Nov 29 2026: the server's public push key this subscription was made with. A browser
     * subscription only works with that key, so rows made with another one are stale. */
    vapidKey: { type: String, default: '' },
    userAgent: { type: String },
  },
  { timestamps: true },
);
pushSubSchema.index({ userId: 1, endpoint: 1 }, { unique: true });

const CHANNELS = ['off', 'chat', 'push', 'call'];

const nudgePrefSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    /** channel for "remind me ..." reminder cards */
    reminders: { type: String, enum: CHANNELS, default: 'chat' },
    /** channel for the yearly birthday nudge */
    birthday: { type: String, enum: CHANNELS, default: 'off' },
    /** "MM-DD" (their birthday, US Central reckoning) */
    birthdayDate: { type: String, default: '' },
    /** 10-digit US number used only for the 'call' channel */
    phone: { type: String, default: '' },
    /** July 12 2026: the once-ever "add your number" chat nudge fired */
    promptedPhone: { type: Boolean, default: false },
    /**
     * Aug 13 2026 — LONG-TASK PING (her ask: "you know how claude sends you a
     * notification when it's been thinking a long time"). OPT-IN, per person,
     * DEFAULT OFF: a notification nobody asked for is spam, and this fires on
     * ordinary conversation rather than on something the user scheduled.
     *
     * Deliberately NOT a channel enum like the fields above. Those pick HOW a
     * scheduled nudge reaches you; this is a yes/no on one mechanical event,
     * and it only has one sensible delivery (a push — a chat-queued "your
     * reply is ready" would be read at the exact moment it stopped being
     * true).
     */
    longTaskPing: { type: Boolean, default: false },
    /** Last long-task ping delivered — the per-user cooldown's memory. */
    longTaskPingAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const pendingNudgeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    text: { type: String, required: true },
    type: { type: String, default: 'reminder' },
    deliveredAt: { type: Date, default: null, index: true },
    /** which channel actually delivered it (chat/push/call), for the page history */
    channel: { type: String, default: 'chat' },
    /** Nov 11 2026: kept for this one character (a reminder it could not deliver); null = any */
    agentId: { type: String, default: null },
    /** TURN-9 (Nov 12 2026): times an unfinished turn put this note back; capped in kadeNudges.js */
    releases: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const nudgeStateSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'singleton' },
    lastBirthdayDay: { type: String, default: '' },
    lastPhonePromptDay: { type: String, default: '' },
  },
  { timestamps: true },
);

const KadePushSub = mongoose.models.KadePushSub || mongoose.model('KadePushSub', pushSubSchema);
const KadeNudgePref = mongoose.models.KadeNudgePref || mongoose.model('KadeNudgePref', nudgePrefSchema);
const KadePendingNudge =
  mongoose.models.KadePendingNudge || mongoose.model('KadePendingNudge', pendingNudgeSchema);
const KadeNudgeState =
  mongoose.models.KadeNudgeState || mongoose.model('KadeNudgeState', nudgeStateSchema);

module.exports = { KadePushSub, KadeNudgePref, KadePendingNudge, KadeNudgeState, CHANNELS };
