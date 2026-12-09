'use strict';
/* Dec 9 2026: the Sound Booth's Seed Audio lane moved from Seed Audio 1.0 to 1.5.
 *
 * The real kadeSoundBooth.js and the real services/kadeSeedAudio.js run here. Everything the
 * route reaches for besides its own helper files is a stand-in (express, the database, storage,
 * fal), so this needs no installed packages, no network, and spends nothing.
 *
 * What is proven: which model each kind of take is sent to, the request it is sent, the price it
 * is quoted and charged at, what the answer says, the words on the guide card and in the writer's
 * format, and that KADE_SEED_AUDIO_MODEL=1.0 puts all of it back.
 *
 * Run: node --test api/server/routes/kadeSoundBoothSeed15.nodetest.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

/* The booth's own helper files are the real ones. One of them asks for axios as it loads and never
 * uses it here, so it gets an inert stand-in and this file runs with nothing installed. */
require('../../test/kadeFakeMongo.cjs').stubModules({
  axios: { post: async () => { throw new Error('no network in this test'); }, get: async () => { throw new Error('no network in this test'); } },
});

const SOURCE = fs.readFileSync(path.join(__dirname, 'kadeSoundBooth.js'), 'utf8');
const NEW_URL = 'https://fal.run/bytedance/seed-audio-1.5/text-to-audio';
const OLD_URL = 'https://fal.run/bytedance/seed-audio-1.0';
const SCENE = '[Setting: a porch at night, crickets]\nMara (warm, tired, the actor is @Audio1) says, quietly: "I kept the porch light on for you."\nEli (young, out of breath): "I ran the whole way."';
const NO_WORDS = '[Setting: a gravel lot at dusk]\nSomeone walks a long way across the gravel in boots. A dog barks far off. No voices.';

/** Anything the route asks for that this file does not care about: every property and every call gives it back. */
function anything() {
  const self = new Proxy(function () {}, {
    get: (_t, key) => (key === 'then' ? undefined : key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? function* () {} : self),
    apply: () => self,
    construct: () => self,
  });
  return self;
}

/** The route, loaded the way the app loads it. `env` is set while it loads (the model is read once, at load). */
function loadBooth(env = {}) {
  const world = { posts: [], usage: [], assets: [], projects: [], falSeconds: 60 };
  const routes = {};
  const router = new Proxy({}, {
    /* the route hangs MOODS and _internals on what it exports, which is this router */
    get: (kept, method) => (Object.prototype.hasOwnProperty.call(kept, method) ? kept[method] : typeof method === 'symbol' ? undefined : (route, ...handlers) => {
      if (typeof route === 'string') (routes[`${String(method)} ${route}`] = routes[`${String(method)} ${route}`] || []).push(...handlers.flat().filter((h) => typeof h === 'function'));
      return router;
    }),
  });
  const express = Object.assign(() => anything(), { Router: () => router, json: () => (_req, _res, next) => next(), raw: () => (_req, _res, next) => next() });
  class Project {
    constructor(doc = {}) { Object.assign(this, { _id: 'p' + (world.projects.length + 1), options: {}, assets: [], jobs: [], costUSD: 0 }, doc); world.projects.push(this); }
    async save() { return this; }
    markModified() {}
    static async findOne() { return null; }
    static async findById(id) { return world.projects.find((p) => String(p._id) === String(id)) || null; }
  }
  const api = {
    needsRefresh: () => false,
    getNewS3URL: async (u) => u,
    saveBufferToS3: async ({ fileName }) => 'https://storage.invalid/' + fileName,
    effectsGuide: { name: 'Stable Audio', settings: [], howToWrite: [] },
    effectsConfigured: () => false,
    yueStyles: {},
    yueStylesEnabled: () => false,
    yueConfigured: () => false,
    yueCost: 'test price',
    yueCoverSettings: (settings) => settings,
    musicCoverLengthGuide: (yue) => yue,
    labelReadback: (text) => text,
  };
  const localRequire = (name) => {
    if (name === 'express') return express;
    if (name === 'axios') return {
      post: async (url, body) => {
        world.posts.push({ url, body });
        if (world.falError) throw world.falError;
        return { data: { audio: { url: 'https://media.invalid/take.wav', duration: world.falSeconds } } };
      },
      get: async () => { throw new Error('no network in this test'); },
    };
    if (name === '@librechat/api') return new Proxy(api, { get: (t, key) => (key in t ? t[key] : /^create\w*Router$/.test(String(key)) ? () => router : typeof key === 'symbol' ? undefined : anything()) });
    if (name === '@librechat/data-schemas') return { logger: { info() {}, warn() {}, error() {}, debug() {} } };
    if (name === '~/server/middleware') return { requireJwtAuth: (req, _res, next) => next() };
    if (name === '~/models/kadeSoundBoothProject') return { KadeSoundBoothProject: Project };
    if (name === '~/models/kadeUsage') return { logKadeUsage: async (row) => { world.usage.push(row); } };
    if (name === '~/models/kadeAsset') return { logKadeAsset: async (row) => { world.assets.push(row); return { _id: 'a' + world.assets.length }; }, KadeAsset: anything() };
    if (name === '../services/kadeSeedAudio') return require('../services/kadeSeedAudio');
    if (name === '../services/kadeRealCost') return { userPriceFactor: (user) => (String((user && user.role) || '').toUpperCase() === 'ADMIN' ? 1 : 2) };
    if (['./kadeSoundBoothLimits', './kadeSoundBoothErrors', './kadeSoundBoothSplit', './kadeSoundBoothScreenplay', './kadeSoundBoothPaste', './kadeSoundBoothCarry', './kadeSoundBoothSeedClips'].includes(name)) return require(name);
    if (['crypto', 'path', 'fs', 'os'].includes(name) || name.startsWith('node:')) return require(name);
    return anything();
  };
  const saved = {};
  for (const [k, v] of Object.entries({ KADE_SEED_AUDIO_MODEL: undefined, KADE_SEED_AUDIO_KEEP_ON_10: undefined, FAL_KEY: 'test-only', ...env })) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  const module = { exports: {} };
  try {
    vm.runInNewContext(SOURCE, {
      require: localRequire, module, exports: module.exports, process, console, Buffer,
      URL, URLSearchParams, setTimeout, clearTimeout, setInterval: () => ({ unref() {}, ref() {} }), clearInterval() {}, Intl, Date, Math, JSON,
    });
  } catch (e) {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    throw e;
  }
  /* The model is fixed once the route has loaded; the switch that picks 1.0 for single takes is read per take. */
  const restore = () => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  /* Every handler registered for a route, in order, the way express would run them. */
  const call = async (route, body, user = { id: 'u1', role: 'USER' }) => {
    const out = { status: 200, data: undefined };
    /* Some of the handlers call next() without returning it, so the answer is what is waited for. */
    let answered;
    let failed;
    const answer = new Promise((resolve, reject) => { answered = resolve; failed = reject; });
    const res = { status(code) { out.status = code; return res; }, json(data) { out.data = data; answered(); return res; }, setHeader() {}, set() { return res; } };
    const req = { body, user, query: {}, params: {}, headers: {}, get: () => undefined };
    const handlers = routes[route] || [];
    let i = 0;
    const next = (err) => {
      if (err) return failed(err);
      const h = handlers[i++];
      if (!h) return failed(new Error('no handler answered ' + route));
      Promise.resolve().then(() => h(req, res, next)).catch(failed);
    };
    next();
    const timer = setTimeout(() => failed(new Error('no answer from ' + route + ' in five seconds')), 5000);
    try { await answer; } finally { clearTimeout(timer); }
    return out;
  };
  return { pure: module.exports._internals, world, call, restore, routes };
}

test('the booth is set to Seed Audio 1.5 at fifteen cents a minute, and still cuts a script at 2,048 characters', (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  const { pure } = booth;
  assert.equal(pure.SEED_MODEL.version, '1.5');
  assert.equal(pure.SEED_USD_PER_MIN, 0.15);
  assert.equal(pure.MAX_SEED_CHARS, 2048, 'not raised: a long 1.5 take has not been timed against the 180-second wait');
  const long = Array.from({ length: 40 }, (_, i) => `Pat (dry): "Line number ${i} of a script that runs long on purpose, to be cut."`).join('\n');
  assert.ok(long.length > 2048);
  assert.ok(pure.fitSeed(long).script.length <= 2048);
  assert.match(pure.checkSeed(long), /tops out at 2048/);
});

test('a quote is priced for the model that will make the take', (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  const { pure } = booth;
  const words = pure.estimateFor('seed', SCENE, 1);
  assert.equal(words.model, 'seed-audio-1.5');
  assert.equal(words.costUSD, Math.round((words.audioSeconds / 60) * 0.15 * 1000) / 1000);
  assert.doesNotMatch(words.spoken, /older Seed Audio/);
  assert.ok(Math.abs(pure.estimateFor('seed', SCENE, 2).costUSD - words.costUSD * 2) < 0.0011, 'a member is quoted the platform factor times it');

  const preset = pure.estimateFor('seed', SCENE, 1, { voice: 'kian_en_zh' });
  assert.equal(preset.model, 'seed-audio-1.0');
  assert.equal(preset.costUSD, Math.round((preset.audioSeconds / 60) * 0.1875 * 1000) / 1000, 'a preset voice is quoted at 1.0\'s price, the price it is charged');
  assert.match(preset.spoken, /This take uses a preset voice, so the older Seed Audio 1\.0 makes it, at its own price\./);

  const cloned = pure.estimateFor('seed', SCENE, 1, { voice: 'kian_en_zh', audio_urls: ['https://clips.invalid/a.wav'] });
  assert.equal(cloned.model, 'seed-audio-1.5', 'a clip beats a preset, so the take is a 1.5 take');
  assert.equal(pure.estimateFor('seed', SCENE, 1, { reference_voice_url: 'https://clips.invalid/a.wav', voice: 'kian_en_zh' }).model, 'seed-audio-1.5');

  const quiet = pure.estimateFor('seed', NO_WORDS, 1);
  assert.equal(quiet.model, 'seed-audio-1.0');
  assert.match(quiet.spoken, /no spoken line in quotes, so the older Seed Audio 1\.0 makes it/);

  /* 1.5 can run for minutes: when the directions ask for more sound than the words fill, that length is quoted, and said. */
  const storm = pure.estimateFor('seed', '[Three minutes of storm on a tin roof, then one line]\n' + SCENE, 1);
  assert.equal(storm.audioSeconds, 180);
  assert.equal(storm.costUSD, 0.45, 'three minutes at $0.15');
  assert.match(storm.spoken, /The script asks for about that much sound, so this is the price for that length, not only for the spoken words\./);
  const said = pure.estimateFor('seed', 'Mara (tired) says: "I will be back in ten minutes, I promise you that."', 1);
  assert.ok(said.audioSeconds < 30, 'a length somebody says out loud is not a length to quote');
  assert.doesNotMatch(said.spoken, /asks for about that much sound/);
});

test('the guide card says what 1.5 does, and the written guide is not changed', (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  const { pure } = booth;
  const before = JSON.stringify(pure.GUIDE);
  const mine = pure.seedGuide(pure.GUIDE, 1).engines.seed;
  assert.equal(mine.cost, 'About 15 cents a minute. Back in seconds. Up to two minutes a pass. A preset voice, or a scene with no spoken words, is made by the older Seed Audio 1.0, at about 19 cents a minute.');
  const member = pure.guidePriced(pure.seedGuide(pure.GUIDE, 2), 2).engines.seed;
  assert.match(member.cost, /^About 30 cents a minute\..*at about 38 cents a minute\.$/);
  const hint = (key) => mine.settings.find((s) => s.key === key).hint;
  assert.match(hint('voice'), /belong to the older Seed Audio 1\.0, so a take that uses one is made by 1\.0, at its price/);
  assert.match(hint('multilingual'), /^Seed Audio 1\.5 follows the language your lines are written in\./);
  assert.match(hint('audio_urls'), /^Up to three clean clips.*An imported clip over 30 seconds is shortened to fit.*Each clip needs at least two seconds\.$/);
  assert.equal(mine.settings.find((s) => s.key === 'audio_urls').max, 3, 'three clips, as before');
  assert.match(mine.howToWrite.join(' '), /Put every spoken or sung line in quotes, and write each line in the language it is spoken in\. Imported clips are @Audio1 to @Audio3/);
  assert.doesNotMatch(mine.howToWrite.join(' '), /turn on Multilingual/);
  assert.equal(mine.howToWrite.length, pure.GUIDE.engines.seed.howToWrite.length);
  for (const tip of mine.howToWrite) assert.ok(tip.split(/\s+/).length <= 45, tip);
  assert.equal(JSON.stringify(pure.GUIDE), before, 'the shared guide is never changed');
  assert.equal(pure.seedGuide(pure.GUIDE, 1).engines.lyria, pure.GUIDE.engines.lyria);
});

test('the writer is given the format as 1.5 reads it', (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  const g = booth.pure.seedGrammar();
  assert.match(g, /^SEED AUDIO 1\.5 SCRIPT FORMAT/);
  assert.match(g, /must fit within 2,048 characters/);
  assert.match(g, /A full script speaks for about two minutes/);
  assert.match(g, /Every spoken or sung line goes inside double quotes after its speaker\. Do not put a bare timestamp in front of a line\./);
  assert.match(g, /no voices, narrator, dialogue or sung words/, 'a scene with no speech may still be written; 1.0 makes it');
  assert.match(g, /the actor is @Audio1/, 'clips keep their names; the route sends 1.5 its own wording');
  for (const gone of [/SEED AUDIO 1\.0/, /Optional exact timing/, /Two minutes is the model's maximum/]) assert.doesNotMatch(g, gone);
});

test('a scene with quoted lines is rendered by Seed Audio 1.5 and charged at fifteen cents a minute', async (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  const r = await booth.call('post /render', { engine: 'seed', script: SCENE, speed: 1.1, multilingual: true, audio_urls: ['https://clips.invalid/mara.wav'] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const sent = booth.world.posts.at(-1);
  assert.equal(sent.url, NEW_URL);
  assert.equal(sent.body.prompt, SCENE.replace('@Audio1', 'reference 1'), '@Audio1 goes out in 1.5\'s own wording, and nothing else in the script changes');
  assert.deepEqual(sent.body.audio_urls, ['https://clips.invalid/mara.wav']);
  assert.deepEqual([sent.body.output_format, sent.body.sample_rate, sent.body.speed], ['wav', 48000, 1.1]);
  assert.equal('multilingual' in sent.body, false, '1.5 has no multilingual field');
  assert.equal('voice' in sent.body, false);
  assert.equal(r.data.model, 'seed-audio-1.5');
  assert.equal(r.data.seconds, 60);
  assert.equal(r.data.costUSD, 0.3, 'a member pays the platform factor times $0.15');
  assert.equal(r.data.note, null);
  assert.equal(booth.world.usage.at(-1).costUSD, 0.15, 'the real cost that is logged');
  assert.equal(booth.world.usage.at(-1).metadata.model, 'seed-audio-1.5');
  assert.equal(booth.world.assets.at(-1).model, 'seed-audio-1.5');
  assert.equal(booth.world.assets.at(-1).prompt, SCENE, 'the saved take keeps her own script');
});

test('a preset voice, and a scene with no spoken line, are still rendered by Seed Audio 1.0, at its price, and the answer says so', async (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  let r = await booth.call('post /render', { engine: 'seed', script: SCENE, voice: 'kian_en_zh', multilingual: true }, { id: 'k', role: 'ADMIN' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let sent = booth.world.posts.at(-1);
  assert.equal(sent.url, OLD_URL);
  assert.equal(sent.body.voice, 'kian_en_zh');
  assert.equal(sent.body.multilingual, true);
  assert.equal(sent.body.prompt, SCENE, '1.0 reads @Audio1 as written');
  assert.equal(r.data.model, 'seed-audio-1.0');
  assert.equal(r.data.costUSD, 0.188);
  assert.match(r.data.note, /^This take uses a preset voice, so the older Seed Audio 1\.0 makes it, at its own price\./);
  assert.equal(booth.world.usage.at(-1).metadata.keptOn, 'preset');

  r = await booth.call('post /render', { engine: 'seed', script: NO_WORDS }, { id: 'k', role: 'ADMIN' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sent = booth.world.posts.at(-1);
  assert.equal(sent.url, OLD_URL);
  assert.equal(r.data.costUSD, 0.188);
  assert.match(r.data.note, /no spoken line in quotes, so the older Seed Audio 1\.0 makes it/);
  assert.equal(booth.world.usage.at(-1).metadata.model, 'seed-audio-1.0');

  /* the quote asked for first says the same price */
  const quote = await booth.call('post /render', { engine: 'seed', script: NO_WORDS, estimateOnly: true }, { id: 'k', role: 'ADMIN' });
  assert.equal(quote.data.estimate.model, 'seed-audio-1.0');
  assert.match(quote.data.estimate.spoken, /older Seed Audio 1\.0/);
});

test('KADE_SEED_AUDIO_MODEL=1.0 puts the booth back: address, price, guide and writer format', async (t) => {
  const booth = loadBooth({ KADE_SEED_AUDIO_MODEL: '1.0' });
  t.after(booth.restore);
  const { pure } = booth;
  assert.equal(pure.SEED_MODEL.version, '1.0');
  assert.equal(pure.SEED_USD_PER_MIN, 0.1875);
  assert.equal(pure.seedGuide(pure.GUIDE, 1), pure.GUIDE, 'the guide exactly as it was written');
  assert.equal(pure.GUIDE.engines.seed.cost, 'About nineteen cents a minute. Back in seconds. Up to two minutes a pass.');
  assert.equal(pure.guidePriced(pure.GUIDE, 2).engines.seed.cost, 'About 38 cents a minute. Back in seconds. Up to two minutes a pass.');
  assert.match(pure.seedGrammar(), /^SEED AUDIO 1\.0 SCRIPT FORMAT/);
  assert.match(pure.seedGrammar(), /Optional exact timing/);
  const r = await booth.call('post /render', { engine: 'seed', script: SCENE, multilingual: true }, { id: 'k', role: 'ADMIN' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(booth.world.posts.at(-1).url, OLD_URL);
  assert.equal(booth.world.posts.at(-1).body.prompt, SCENE);
  assert.equal(booth.world.posts.at(-1).body.multilingual, true);
  assert.equal(r.data.costUSD, 0.188);
  assert.equal(r.data.note, null, 'nothing to explain: 1.0 is simply the model');
});

test('a refusal from fal is still said in plain words, and nothing is charged', async (t) => {
  const booth = loadBooth();
  t.after(booth.restore);
  booth.world.falError = Object.assign(new Error('Request failed with status code 422'), { response: { status: 422, data: { detail: [{ loc: ['body', 'audio_urls', 0], msg: 'Audio duration exceeds the maximum allowed. Maximum is 30.0 seconds.', type: 'audio_duration_too_long', ctx: { max_duration: 30 } }] } } });
  const r = await booth.call('post /render', { engine: 'seed', script: SCENE, audio_urls: ['https://clips.invalid/long.wav'] });
  assert.equal(r.status, 502);
  assert.equal(r.data.error, 'Seed Audio could not make that: Clip 1 is too long. Seed Audio takes clips up to 30 seconds.');
  assert.equal(booth.world.usage.length, 0);
});
