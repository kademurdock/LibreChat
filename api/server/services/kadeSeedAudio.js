'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
 * kadeSeedAudio.js — which Seed Audio model a take runs on, and that model's facts.
 *
 * Dec 9 2026, her word: "just go ahead and switch seed audio ... to the new
 * things." ByteDance Seed Audio 1.5 came to fal on Nov 30 2026 at $0.15 for a
 * minute of sound; Seed Audio 1.0 is $0.1875. Three places called 1.0 with the
 * address and the price typed in by hand (the Sound Booth, the chat tool
 * FalAI.js, and Reverie's radio). They all ask here now, so the model, its
 * price and its limits are written down once.
 *
 * Both of fal's schemas were read on Dec 9 2026 (each model's llms.txt and the
 * OpenAPI file it links to). What changed from 1.0 to 1.5:
 *
 *   address       bytedance/seed-audio-1.0 -> bytedance/seed-audio-1.5/text-to-audio
 *                 (the same fal.run call, and the same answer: { audio: { url, duration } })
 *   price         $0.1875 -> $0.15 a minute of sound made
 *   voice         1.5 has NO preset voices; the field is gone
 *   multilingual  the field is gone; 1.5 follows the language the lines are written in
 *   audio_urls    3 clips -> 6; WAV or MP3 only (1.0 also took PCM and Ogg Opus);
 *                 each 2 to 30 seconds (the 2-second floor is new), 15 MB each
 *                 (was 10), 180 seconds in all
 *   clip names    1.0 read @Audio1, @Audio2, @Audio3. 1.5 says "state in the prompt
 *                 which reference each speaker uses, in input order", and ByteDance's
 *                 partner guide writes "reference 1"
 *   prompt        2,048 characters -> 10,000
 *   length        fal's schema has no length field for either model. 1.0 stopped at
 *                 about two minutes; 1.5 is reported as four minutes by one guide and
 *                 six by another, so the larger is used when money is checked
 *   sample_rate   the default went from 24000 to 44100; every caller here sends 48000
 *
 * WHAT STAYS ON 1.0, AND WHY. Seed Audio 1.5 performs words: its prompt is
 * "lines to perform", and the Dec 5 research found every prompt needs the
 * spoken or sung words in quotes. So two kinds of take would stop working, or
 * come back wrong and paid for, if they were sent to 1.5:
 *   - a take that picked a PRESET VOICE (1.5 has none; fal would not use the pick), and
 *   - a take with NO SPOKEN LINE (pure sound effects, ambience, "extend my clip").
 * Those two still go to Seed Audio 1.0, at 1.0's price, exactly as they did
 * before today, and the usage row names the model that made them. Nothing
 * costs more than it did. Everything else goes to 1.5 and costs a fifth less.
 *
 * LIMITS, AS CHOSEN TODAY. Nothing was raised:
 *   - A script is still at most 2,048 characters a take on both models. 1.5
 *     would take 10,000, but every caller waits on one web request for 180
 *     seconds, and nobody has timed a long 1.5 take (no paid call was allowed
 *     while this was written). A take that outlives the wait can still be
 *     billed with nothing to show for it. Raise takeChars only after a timed test.
 *   - Clips stay at three. The phone screens and the page are built around
 *     three, and a take with no spoken line still runs on 1.0, which takes three.
 *
 * SWITCHES:
 *   KADE_SEED_AUDIO_MODEL=1.0       everything back on Seed Audio 1.0, as it was on Dec 8 2026
 *                                   (1.5 is the default; a full fal id works too)
 *   KADE_SEED_AUDIO_KEEP_ON_10=0    send preset-voice and no-spoken-line takes to 1.5 as well
 * ───────────────────────────────────────────────────────────────────────── */

/** What every caller sends in one take, on either model. See LIMITS above before raising it. */
const SEED_TAKE_CHARS = 2048;
/** Clips a caller may send, on either model. */
const SEED_TAKE_CLIPS = 3;

const MODELS = Object.freeze({
  '1.5': Object.freeze({
    version: '1.5',
    name: 'Seed Audio 1.5',
    endpoint: 'bytedance/seed-audio-1.5/text-to-audio',
    usageModel: 'seed-audio-1.5',
    usdPerMin: 0.15,
    takeChars: SEED_TAKE_CHARS,
    takeClips: SEED_TAKE_CLIPS,
    /* fal's own limits, kept for the record and for the next person who raises ours */
    providerChars: 10000,
    providerClips: 6,
    clipFormats: Object.freeze(['wav', 'mp3']),
    clipMinSeconds: 2,
    maxOutputMinutes: 6,
    presetVoices: false,
    multilingualField: false,
  }),
  '1.0': Object.freeze({
    version: '1.0',
    name: 'Seed Audio 1.0',
    endpoint: 'bytedance/seed-audio-1.0',
    usageModel: 'seed-audio-1.0',
    usdPerMin: 0.1875,
    takeChars: SEED_TAKE_CHARS,
    takeClips: SEED_TAKE_CLIPS,
    providerChars: 2048,
    providerClips: 3,
    clipFormats: Object.freeze(['wav', 'mp3', 'ogg_opus']),
    clipMinSeconds: 0,
    maxOutputMinutes: 2,
    presetVoices: true,
    multilingualField: true,
  }),
});

/** The model the server is set to: 1.5 unless KADE_SEED_AUDIO_MODEL says 1.0. */
function seedDefault(env = process.env) {
  const raw = String((env && env.KADE_SEED_AUDIO_MODEL) || '').trim().toLowerCase();
  if (!raw) return MODELS['1.5'];
  if (raw === '1.0' || raw === '1' || raw === 'seed-audio-1.0' || raw.includes('seed-audio-1.0')) return MODELS['1.0'];
  /* Anything else, a typing slip included, is the new model: an unknown word must never
   * quietly send every take to the dearer one. */
  return MODELS['1.5'];
}

/** Off only when KADE_SEED_AUDIO_KEEP_ON_10 is 0. */
function keepOnOld(env = process.env) {
  return String((env && env.KADE_SEED_AUDIO_KEEP_ON_10) ?? '1').trim() !== '0';
}

const SPEECH_VERB = '(?:says?|said|sings?|sang|sung|reads?|whispers?|shouts?|yells?|asks?|answers?|replies|replied|speaks?|narrates?|announces?|murmurs?)';
const TWO_WORDS = '[^"\\n]*\\p{L}[^"\\n]*\\s[^"\\n]*\\p{L}[^"\\n]*';
/* A straight single quote is left out here on purpose: after "says" it is far more often the
 * apostrophe in "can't" than the start of a line. */
const SPOKEN_AFTER_VERB = new RegExp(`\\b${SPEECH_VERB}\\b[^"“‘「『\\n]{0,80}?["“‘「『]\\s*\\p{L}`, 'iu');
const SPOKEN_AFTER_COLON = new RegExp(
  '[:：]\\s*(?:' +
    `"${TWO_WORDS}"` +
    `|“${TWO_WORDS.replace(/"/g, '”')}”` +
    `|‘${TWO_WORDS.replace(/"/g, '’')}’` +
    "|'[^\\n]*\\p{L}[^\\n]*\\s[^\\n]*\\p{L}[^\\n]*?'(?=[\\s.,;:!?)\\]]|$)" +
    '|「[^」\\n]*\\p{L}[^」\\n]*」|『[^』\\n]*\\p{L}[^』\\n]*』' +
  ')',
  'iu',
);

/**
 * Does this prompt hold a line for a voice to say or sing?
 * Yes when a speaking word (says, sings, reads, whispers ...) leads into an
 * opening quote, or when a colon is followed by a quote of two words or more.
 * Square-bracket cues are set aside first, so [Sound: a door "slap"] is a sound
 * and not a line. A wrong "no" only keeps the take on Seed Audio 1.0, which is
 * where it ran before Dec 9 2026.
 */
function hasSpokenLine(prompt) {
  const text = String(prompt || '').replace(/\[[^\]\n]*\]/g, ' ');
  return SPOKEN_AFTER_VERB.test(text) || SPOKEN_AFTER_COLON.test(text);
}

/**
 * Which model makes this take.
 * @param {{ prompt?: string, voice?: string|null, clips?: number, image?: boolean }} take
 *   voice: a preset voice that would really be sent (none when clips or a picture ride along)
 * @returns {{ model: typeof MODELS['1.5'], why: null|'switch'|'preset'|'no-words' }}
 */
function seedPlan(take = {}, env = process.env) {
  const chosen = seedDefault(env);
  if (chosen.version === '1.0') return { model: chosen, why: 'switch' };
  if (!keepOnOld(env)) return { model: chosen, why: null };
  const refs = Number(take.clips) > 0 || !!take.image;
  if (take.voice && !refs) return { model: MODELS['1.0'], why: 'preset' };
  if (!hasSpokenLine(take.prompt)) return { model: MODELS['1.0'], why: 'no-words' };
  return { model: chosen, why: null };
}

function seedUrl(model) {
  return `https://fal.run/${model.endpoint}`;
}

/** fal bills the sound it made, by the minute; kept to three decimals like every other fal row. */
function seedCost(seconds, model) {
  return Math.round((Number(seconds) / 60) * model.usdPerMin * 1000) / 1000;
}

/**
 * The request as this model reads it. Callers build the body the way they
 * always have (the 1.0 shape); for 1.5 the two fields it does not have are
 * left out, and @Audio1 becomes "reference 1", the wording 1.5 documents.
 * People, saved scripts and the characters keep writing @Audio1 either way.
 */
function seedBody(model, body) {
  const out = { ...body };
  if (Array.isArray(out.audio_urls)) out.audio_urls = out.audio_urls.slice(0, model.takeClips);
  if (model.version === '1.0') return out;
  delete out.voice;
  delete out.multilingual;
  if (typeof out.prompt === 'string') out.prompt = out.prompt.replace(/@Audio\s?([1-6])\b/gi, 'reference $1');
  return out;
}

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/**
 * How many minutes to hold money for before a take is made. fal has no length
 * field, so the model decides how long the clip is. A full 2,048-character
 * script speaks for about two minutes, so two is the floor (and all 1.0 can
 * make). When the prompt itself asks for longer ("a five minute scene"), that
 * is held for instead, up to the longest clip the model can make.
 */
function seedGateMinutes(prompt, model) {
  return Math.min(model.maxOutputMinutes, Math.max(2, Math.ceil(askedMinutes(prompt))));
}

/* A line somebody says, in any of the quote marks a script uses. Dec 9 2026 (review): single
 * quotes are here too. fal's own example for 1.5 puts the line in single quotes ('The sea
 * surface is calm today.'), and a line like 'Back in six minutes.' was being held and quoted
 * as a six-minute take. An apostrophe inside a word (can't, I’ll) does not end the line. */
const SAID_ALOUD = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|‘(?:[^’\n]|’(?=\p{L}))*’|(?<![\p{L}\p{N}])'(?:[^'\n]|'(?=\p{L}))*'(?!\p{L})/gu;

/**
 * The longest length the directions ask for, in minutes; 0 when they name none. Words inside
 * quotes are somebody speaking ("I'll be back in ten minutes."), not a length, so they are
 * set aside first (SAID_ALOUD).
 */
function askedMinutes(prompt) {
  let asked = 0;
  const text = String(prompt || '').replace(SAID_ALOUD, ' ').toLowerCase();
  for (const m of text.matchAll(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(minutes?|mins?\b|seconds?|secs?\b)/g)) {
    const n = NUMBER_WORDS[m[1]] ?? Number(m[1]);
    const minutes = m[2].startsWith('s') ? n / 60 : n;
    if (Number.isFinite(minutes) && minutes > asked) asked = minutes;
  }
  return asked;
}

/**
 * The length the directions ask for, in seconds, never more than the model can make; 0 when
 * they name none. The Sound Booth quotes a take by its spoken words; when the script asks for
 * more sound than the words fill ("three minutes of storm, then one line"), this is the length
 * to quote instead, so the price said before a take is not far under the price charged.
 */
function seedAskedSeconds(prompt, model) {
  const minutes = askedMinutes(prompt);
  return minutes > 0 ? Math.round(Math.min(model.maxOutputMinutes, minutes) * 60) : 0;
}

/** The most one take can cost at fal's price, for a spend check made before it runs. */
function seedGateUSD(prompt, model) {
  return Math.round(seedGateMinutes(prompt, model) * model.usdPerMin * 1000) / 1000;
}

module.exports = {
  SEED_MODELS: MODELS,
  SEED_TAKE_CHARS,
  SEED_TAKE_CLIPS,
  seedDefault,
  seedPlan,
  seedUrl,
  seedCost,
  seedBody,
  seedGateMinutes,
  seedGateUSD,
  seedAskedSeconds,
  hasSpokenLine,
};
