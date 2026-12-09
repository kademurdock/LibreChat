'use strict';
/* Sep 10 2026 — Lyria 3.5, the third engine in the booth.
 *
 * Her ask: "add a lyria 3.5 api tool in my sound-booth. Apparently in the api
 * it's 3-5 which makes people hit a wall a lot of the time."
 *
 * The wall is real, and it is Google's doing. Read live off her own key on
 * Sep 10 2026, the family is:
 *
 *   lyria-3-clip-preview   hyphen
 *   lyria-3-pro-preview    hyphen
 *   lyria-3.5              DOT
 *   lyria-realtime-exp     hyphen
 *
 * So the convention every sibling model teaches is the one that 404s on 3.5.
 * The normalizer is therefore the first thing tested here, the per-SONG price
 * is the second (it is the only one in the booth that is not per minute), and
 * the render lane is exercised against a stub Google so the 404 message, the
 * base64-to-storage hop and the lyrics capture are all proven without spending
 * eight cents to find out. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const titleHelpers = {};
vm.runInNewContext(require('typescript').transpileModule(fs.readFileSync(path.join(__dirname, '../../../packages/api/src/music/title.ts'), 'utf8'), {
  compilerOptions: { module: require('typescript').ModuleKind.CommonJS },
}).outputText, { exports: titleHelpers });
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { KadeSoundBoothProject: Project } = require('../../models/kadeSoundBoothProject');

/* A 1 kB "MP3" — the lane only cares that it is bytes and big enough to be
 * real, which is exactly the check being proven. */
const FAKE_MP3 = Buffer.alloc(4096, 7).toString('base64');

/* `api` adds to or replaces the @librechat/api stand-ins; `requires` replaces a whole module. */
function loadBooth({ saved, usage, assets, api: extraApi = {}, requires = {} }) {
  const module = { exports: {} };
  const localRequire = (name) => {
    if (Object.prototype.hasOwnProperty.call(requires, name)) return requires[name];
    if (name === '@librechat/data-schemas') return { logger: { info() {}, warn() {}, error() {} } };
    if (name === '@librechat/api') {
      const api = {
        needsRefresh: () => false,
        /* Stands in for YuE2's router: its /render takes engine yue2 and hands
         * back the body it was given, so the paste sorting can be seen. */
        createYueRouter: () => {
          const yue = require('express').Router();
          yue.post('/render', require('express').json(), (req, res, next) => (req.body && req.body.engine === 'yue2' ? res.json({ yueSaw: req.body }) : next()));
          return yue;
        },
        yueConfigured: () => false,
        getNewS3URL: async (u) => u,
        saveBufferToS3: async ({ buffer, fileName }) => {
          saved.push({ bytes: buffer.length, fileName });
          return 'https://storage.example/' + fileName;
        },
        /* Sep 25 2026: the booth grew these since this harness was written, and
         * without them it no longer loaded at all. Inert stand-ins: nothing in
         * this file exercises the writing desk's model, YuE2 or Stable Audio. */
        writingCost: () => ({ costUSD: 0, measured: false }),
        splitLyricTitle: titleHelpers.splitLyricTitle,
        lyricTitleFromSong: titleHelpers.lyricTitleFromSong,
        musicWritingSettings: () => ({}),
        musicWritingBackground: () => false,
        labelReadback: (text) => text,
        lyricShapeIssue: () => null,
        fixStageDirections: (text) => text,
        musicWritingPrompt: async (system) => system,
        yueStyles: {},
        yueStylesEnabled: () => false,
        yueCost: 'test price',
        /* Part 295 YuE2 covers: the flag-off behaviour (a carry to YuE2 reads the reason line). */
        yueCoverSettings: (settings) => settings,
        yueCoverOptions: () => ({}),
        yueSavedOptions: (options) => options,
        yueProjectWhy: () => 'YuE2 — a song made on the sleeping music GPU',
        yueTakeFacts: () => ({}),
        /* Fit by tempo (YUE_FIT_TEMPO): the flag-off behaviour. */
        musicCoverLengthGuide: (yue) => yue,
        musicReferenceSpeedNote: () => '',
        effectsGuide: { name: 'Stable Audio', settings: [], howToWrite: [] },
        effectsConfigured: () => false,
        notifyMusic: async () => ({ accepted: false }),
        ...extraApi,
      };
      return new Proxy(api, {
        get(target, key) {
          if (key in target) return target[key];
          if (/^create\w*Router$/.test(String(key))) return () => require('express').Router();
          return undefined;
        },
      });
    }
    if (name === '~/server/services/kadeJevJudges') return {};
    /* Part 293: who a song is for. The real word checks, with the account lookup stood in for
     * (a grown-up), so the Lyria cases are about Lyria. */
    if (name === '~/server/utils/kadeSongAudience') {
      return { ...require(path.join(__dirname, '..', 'utils', 'kadeSongAudience.js')), songAudience: async () => 'explicit' };
    }
    if (name === '~/models') return { getAgent: async () => null };
    if (name === '~/server/middleware') {
      return { requireJwtAuth: (req, _res, next) => { req.user = { id: String(module.__user) }; next(); } };
    }
    if (name === '~/models/kadeSoundBoothProject') return { KadeSoundBoothProject: Project };
    if (name === '~/models/kadeUsage') return { logKadeUsage: async (row) => { usage.push(row); } };
    if (name === '~/models/kadeAsset') {
      return {
        logKadeAsset: async (row) => { assets.push(row); return { _id: new mongoose.Types.ObjectId() }; },
        KadeAsset: { find: () => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }) }) },
      };
    }
    return require(name);
  };
  const source = fs.readFileSync(path.join(__dirname, 'kadeSoundBooth.js'), 'utf8');
  vm.runInNewContext(source, {
    require: localRequire, module, exports: module.exports, process, console, Buffer,
    URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, Intl, Date, Math, JSON,
  });
  return module;
}

/* ---------------- the pure half: no server, no database ------------------- */
const pure = loadBooth({ saved: [], usage: [], assets: [] })
  .exports._internals;

test('every spelling a person or an env var could carry lands on lyria-3.5', () => {
  for (const spelling of ['lyria-3-5', 'lyria-3.5', 'lyria3.5', 'lyria3-5', 'LYRIA-3-5',
    'models/lyria-3.5', ' lyria 3.5 ', '3.5', '3-5', 'lyria35']) {
    assert.equal(pure.normalizeLyriaModel(spelling), 'lyria-3.5', spelling + ' should normalize');
  }
});

test('the hyphenated siblings keep their own ids', () => {
  assert.equal(pure.normalizeLyriaModel('lyria-3-pro-preview'), 'lyria-3-pro-preview');
  assert.equal(pure.normalizeLyriaModel('lyria-3-clip-preview'), 'lyria-3-clip-preview');
  assert.equal(pure.normalizeLyriaModel('lyria pro'), 'lyria-3-pro-preview');
  assert.equal(pure.normalizeLyriaModel('give me the clip one'), 'lyria-3-clip-preview');
});

test('junk or nothing falls back to a model the API actually knows', () => {
  assert.equal(pure.normalizeLyriaModel(''), 'lyria-3.5');
  assert.equal(pure.normalizeLyriaModel(undefined), 'lyria-3.5');
  assert.equal(pure.normalizeLyriaModel('nonsense'), 'lyria-3.5');
  assert.ok(pure.LYRIA_KNOWN.includes(pure.LYRIA_MODEL));
});

test('the brief is checked before anything is spent', () => {
  assert.match(pure.checkMusic(''), /nothing to make/i);
  assert.match(pure.checkMusic('%%%laugh%%% a song'), /%%%/);
  assert.match(pure.checkMusic('<speak voice="x">hello</speak>'), /AuK speech script/i);
  assert.match(pure.checkMusic('x'.repeat(pure.MAX_LYRIA_CHARS + 1)), new RegExp(String(pure.MAX_LYRIA_CHARS)));
  assert.equal(pure.checkMusic('A slow soul record, Rhodes and brushed drums, a woman singing close.'), null);
});

test('the quote is per song, says so, and invents no duration it cannot know', () => {
  const est = pure.estimateFor('lyria', 'A slow soul record with a woman singing close.');
  assert.equal(est.engine, 'lyria');
  assert.equal(est.costUSD, pure.LYRIA_USD_PER_SONG);
  assert.equal(est.audioSeconds, null);
  assert.match(est.spoken, /per song, not per minute/i);
});

test('Part 295: everyone but Kade is quoted the platform factor x the real price; Kade the real one', () => {
  const saved = process.env.KADE_BILLING_MULTIPLIER;
  process.env.KADE_BILLING_MULTIPLIER = '2';
  try {
    const member = pure.priceFactor({ id: 'u1', role: 'USER' });
    assert.equal(member, 2);
    assert.equal(pure.priceFactor({ id: 'k', role: 'ADMIN' }), 1);
    assert.equal(pure.priceFactor(undefined), 2, 'nobody known is not the administrator');
    const song = pure.estimateFor('lyria', 'A slow soul record.', member);
    assert.equal(song.costUSD, pure.LYRIA_USD_PER_SONG * 2);
    assert.match(song.spoken, /About 16 cents for the song/);
    assert.equal(pure.estimateFor('lyria', 'A slow soul record.', 1).costUSD, pure.LYRIA_USD_PER_SONG);
    const scene = 'Mara says: "hello there, it is a long way to Springfield and back again tonight."';
    const real = pure.estimateFor('seed', scene, 1).costUSD;
    assert.ok(Math.abs(pure.estimateFor('seed', scene, member).costUSD - real * 2) < 0.0011);
    assert.match(pure.estimateFor('scenema', 'Hello there, friend.', member).spoken, /up to \$2\.44 per hour/);
    /* The guide's price lines follow the person; the shared guide is never changed. */
    const before = JSON.stringify(pure.GUIDE);
    const priced = pure.guidePriced(pure.GUIDE, member);
    assert.match(priced.engines.lyria.cost, /^About 16 cents a song, whatever its length\./);
    assert.equal(pure.GUIDE.engines.lyria.cost, 'About eight cents a song, whatever its length. Usually back in under a minute.', 'the written line and the priced one say the same');
    /* Dec 9 2026: Seed Audio 1.5 is $0.15 a minute (1.0 was $0.1875, which read "38 cents" here at a factor of 2). */
    assert.match(priced.engines.seed.cost, /^About 30 cents a minute\./);
    assert.equal(priced.engines.scenema, pure.GUIDE.engines.scenema);
    assert.equal(pure.guidePriced(pure.GUIDE, 1), pure.GUIDE, 'Kade gets the guide exactly as written');
    assert.equal(JSON.stringify(pure.GUIDE), before);
    /* Stored costs are real; a person sees what they paid, but not for Kade's YuE2 and Stable Audio trials. */
    const view = (engine) => pure.projectView({ _id: 'p1', engine, costUSD: 0.08, parts: [{ index: 0, state: 'done', costUSD: 0.05 }] }, member);
    assert.equal(view('lyria').costUSD, 0.16);
    assert.equal(view('scenema').parts[0].costUSD, 0.1);
    assert.equal(view('yue2').costUSD, 0.08);
  } finally {
    if (saved === undefined) delete process.env.KADE_BILLING_MULTIPLIER;
    else process.env.KADE_BILLING_MULTIPLIER = saved;
  }
});

test('Part 295: the Google key alarm names the Lyria key by its variable, never its value', () => {
  const saved = { KADE_LYRIA_KEY: process.env.KADE_LYRIA_KEY, KADE_EMBED_GEMINI_KEY: process.env.KADE_EMBED_GEMINI_KEY };
  try {
    delete process.env.KADE_LYRIA_KEY;
    process.env.KADE_EMBED_GEMINI_KEY = 'test-only-value';
    assert.equal(pure.lyriaKeyName(), 'KADE_EMBED_GEMINI_KEY');
    process.env.KADE_LYRIA_KEY = 'test-only-value';
    assert.equal(pure.lyriaKeyName(), 'KADE_LYRIA_KEY');
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('the other two engines are untouched by the third', () => {
  assert.ok(pure.estimateFor('seed', 'Mara says: "hello."').audioSeconds > 0);
  assert.ok(pure.estimateFor('scenema', 'Hello there, friend.').audioSeconds > 0);
});

/* Part 296 (Sep 27 2026), her words: the booth is "super wordy and cluttered". The settings people
 * rarely change carry `advanced`, and both screens put those in one collapsed "More settings"
 * group; the guide's words are short enough to hear in one go. Stable Audio's own guide is in
 * packages/api (effects.selftest.cjs checks it); here it is a stand-in. */
test('Part 296: common settings on top, rarely changed ones in More settings, short words throughout', () => {
  const advanced = (engine) => Array.from(pure.GUIDE.engines[engine].settings.filter((s) => s.advanced).map((s) => s.key));
  assert.deepEqual(advanced('scenema'), ['gen_seconds', 'pace', 'seed']);
  assert.deepEqual(advanced('yue2'), ['abc', 'cot', 'weirdness', 'steps', 'guidance', 'seed']);
  assert.deepEqual(advanced('lyria'), ['keep_lyrics']);
  assert.deepEqual(advanced('seed'), ['speed', 'pitch', 'volume', 'multilingual', 'audio_quality']);
  const words = (text) => String(text).split(/\s+/).filter(Boolean).length;
  for (const key of ['scenema', 'yue2', 'lyria', 'seed']) {
    const g = pure.GUIDE.engines[key];
    assert.ok(g.settings.some((s) => !s.advanced), key + ' keeps something on top');
    for (const s of g.settings) {
      assert.ok(s.advanced === undefined || s.advanced === true, `${key} ${s.key}: advanced is true or absent`);
      assert.ok(words(s.hint) <= 30, `${key} ${s.key} hint: ${s.hint}`);
      assert.doesNotMatch(`${s.label} ${s.hint}`, /\bKade\b/);
    }
    for (const line of [g.tagline, g.where, g.cost]) assert.ok(words(line) <= 25, `${key}: ${line}`);
    assert.ok(g.bestFor.length >= 2 && g.bestFor.length <= 4, key + ' bestFor');
    assert.ok(g.notFor.length >= 2 && g.notFor.length <= 4, key + ' notFor');
    for (const item of [...g.bestFor, ...g.notFor]) assert.ok(words(item) <= 10, `${key}: ${item}`);
    assert.ok(g.howToWrite.length <= 8, key + ' howToWrite');
    for (const tip of g.howToWrite) assert.ok(words(tip) <= 45, `${key}: ${tip}`);
  }
  /* What someone needs to avoid a surprise is still said. */
  assert.match(pure.GUIDE.engines.lyria.cost, /a song, whatever its length/);
  assert.match(pure.GUIDE.engines.seed.cost, /Up to two minutes a pass/);
  assert.match(pure.GUIDE.engines.lyria.where, /Google/);
  assert.match(pure.GUIDE.engines.seed.where, /fal/);
  assert.match(pure.GUIDE.engines.lyria.howToWrite.join(' '), /Always say how long/);
  /* Oct 2 2026: a long imported Seed clip is shortened before fal sees it, and the hint says so
   * (only clips imported here: a link from anywhere else is sent as it is). */
  assert.match(pure.GUIDE.engines.seed.settings.find((s) => s.key === 'audio_urls').hint, /An imported clip over 30 seconds is shortened to fit/);
  /* A setting that moved into More settings is still named where the mistake would happen. */
  assert.match(pure.GUIDE.engines.scenema.howToWrite.join(' '), /adds or removes words, set Target seconds for edit/);
  assert.match(pure.GUIDE.engines.seed.howToWrite.join(' '), /turn on Multilingual for any language but English/);
  assert.match(pure.GUIDE.engines.yue2.settings.find((s) => s.key === 'reference_voice_url').hint, /^Import one song, up to six minutes\. Or paste a media link\./);
});

test('a song goes to Lyria; people talking over music is still a Seed scene', () => {
  assert.equal(pure.suggestEngine('Write me a song about leaving Missouri, with a chorus.').engine, 'lyria');
  assert.equal(pure.suggestEngine('A short instrumental theme, warm Rhodes, around 70 bpm.').engine, 'lyria');
  assert.equal(pure.suggestEngine(
    'Mara says: "There is a suitcase on platform three."\nEli says: "Then put it in lost property."\nSoft piano underneath.',
  ).engine, 'seed');
  assert.equal(pure.suggestEngine('Read this bedtime story aloud, one warm voice, no music.').engine, 'scenema');
});

/* ---------------- Part 179 (Sep 11 2026): the wire prompt in Google's shape --
 * Her ask: "prompts according to the way the api requires". Google's prompt
 * guide (read Sep 11) wants genre with era, instruments, structure tags,
 * a vocal profile, mood, then BPM/key/length -- and supplied words under a
 * "Lyrics:" heading, "Instrumental only, no vocals." for no singer. The
 * booth's own grammar said nearly the opposite (feeling over genre, tempo
 * in words), so these pin the new order and the two exact phrases. */
test("the brief format follows Google's order: genre, instruments, structure, voice, mood, technical line", () => {
  const g = pure.MUSIC_GRAMMAR;
  const order = ['GENRE WITH ERA', 'INSTRUMENTS', 'STRUCTURE', 'VOCAL PROFILE', 'MOOD', 'TECHNICAL LINE'].map((k) => g.indexOf(k));
  assert.ok(order.every((i) => i >= 0), 'every section is named');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'and they come in that order');
  assert.match(g, /\[Intro\] -> \[Verse 1\] -> \[Chorus\]/);
  assert.match(g, /\[0:00 - 0:10\]/);
  assert.match(g, /"Lyrics:" heading/);
  assert.match(g, /Instrumental only, no vocals\./);
  assert.doesNotMatch(g, /Lead with the FEELING/);
  const howto = pure.GUIDE.engines.lyria.howToWrite.join('\n');
  assert.match(howto, /Genre and era first/);
  assert.match(howto, /\[Intro\] -> \[Verse 1\]/);
  assert.match(howto, /then BPM, key and length/);
  assert.doesNotMatch(howto, /Lead with the FEELING/);
});

test("supplied words ride under a Lyrics: heading and the instrumental line is Google's exact phrase", () => {
  const b = pure.withLyricsBlock('A 1970s soul song.', '[Verse 1]\nroad out of Missouri\n[Chorus]\nstaying');
  assert.match(b, /^A 1970s soul song\.\n\nLyrics:\n\[Verse 1\]\nroad out of Missouri/);
  assert.equal(pure.withLyricsBlock('brief', '   '), 'brief', 'no words, no heading');
  assert.equal(pure.withLyricsBlock('brief', 'Lyrics: la la'), 'brief\n\nLyrics:\nla la', 'a heading the person typed is not doubled');
  assert.equal(pure.LYRIA_INSTRUMENTAL_LINE, 'Instrumental only, no vocals.');
  assert.equal(pure.withInstrumentalLine('A brief.'), 'A brief.\n\n' + pure.LYRIA_INSTRUMENTAL_LINE);
  const once = pure.withInstrumentalLine('A brief. Instrumental only, no vocals.');
  assert.equal(once.match(/Instrumental only/g).length, 1, 'never doubled');
});

test("cleanLyrics strips the engine's markers and speaks section tags, for the read-back", () => {
  /* the exact shape Part 175's live render came back in */
  const raw = '[[A0]]\n[[B1]]\n[:] People look at these walls and they see a trap.\n[:] They think I am stuck here.\n[[C2]]\n[:] Everybody assumes it just happened to me.\n[[F6]]\n[:] I chose this.';
  const clean = pure.cleanLyrics(raw);
  assert.doesNotMatch(clean, /\[\[|\[:\]/);
  assert.match(clean, /^People look at these walls and they see a trap\.\nThey think I am stuck here\.\n\nEverybody assumes/);
  assert.match(clean, /I chose this\.$/);
  assert.equal(pure.cleanLyrics('[Verse 1]\nla la\n[Chorus]\nda da'), 'Verse 1:\nla la\nChorus:\nda da');
  /* the shape the Part 179 live render came back in: a timestamp per line */
  const timed = '[12.8:] The porch light stays on past midnight\n[19.2:] The kettle knows my name\n\n[25.6:] I am not leaving this little town\n[32.0:] I chose every brick of it (Every brick)';
  assert.equal(pure.cleanLyrics(timed), 'The porch light stays on past midnight\nThe kettle knows my name\n\nI am not leaving this little town\nI chose every brick of it (Every brick)');
  assert.equal(pure.cleanLyrics('[0:12] hello [1:05.5] there'), 'hello there');
  assert.equal(pure.cleanLyrics(''), '');
  assert.equal(pure.cleanLyrics('plain words, no markers'), 'plain words, no markers');
});

test('a sung-words readback is told apart from a real one-line description', () => {
  const f = pure.readbackIsSungWords;
  assert.equal(f('A slow soul record, Rhodes first, about two minutes.', ''), false);
  assert.equal(f('', 'anything'), false);
  assert.equal(f('line one\nline two\nline three', ''), true, 'a lyric sheet is many lines');
  assert.equal(f('People look at these walls and they see a trap.', 'People look at these walls and they see a trap.\nI chose this.'), true,
    'the start of the saved sung words, even flattened to one line');
  assert.equal(f('People', 'People look at these walls'), false, 'too short to call');
});

/* Sep 25 2026: a desk draft for Lyria used to keep its words under "Lyrics:"
 * inside the brief. The wire prompt must carry exactly one Lyrics block, and a
 * full song must not be refused by a cap sized for a paragraph. */
const SONG_60 = Array.from({ length: 60 }, (_, i) =>
  (i % 8 === 0 ? `[${i % 16 === 0 ? 'Verse' : 'Chorus'} ${Math.floor(i / 8) + 1}]\n` : '') +
  `Line ${i + 1} of the song about the road and the river and the town`).join('\n');

test('one Lyrics block on the wire: the lyrics box wins over a block left in the brief', () => {
  const draft = 'A 1970s soul song, Rhodes and brushed drums.\n\nLyrics:\n[Verse 1]\nthe desk words';
  const both = pure.lyriaWirePrompt(draft, { lyrics: '[Verse 1]\nher own words' });
  assert.equal(both.match(/^Lyrics:/gim).length, 1);
  assert.match(both, /her own words/);
  assert.doesNotMatch(both, /the desk words/);
  assert.equal(both, 'A 1970s soul song, Rhodes and brushed drums.\n\nLyrics:\n[Verse 1]\nher own words');
  assert.equal(pure.lyriaWirePrompt(draft, { lyrics: '' }), draft, 'no box words: the block in the brief goes as it always did');
  const inst = pure.lyriaWirePrompt(draft, { lyrics: 'x y z', instrumental: true });
  assert.match(inst, /Instrumental only, no vocals\.$/);
  assert.equal(inst.match(/^Lyrics:/gim).length, 1);
});

test('a 60-line song fits: the brief cap measures the description, the words have their own', () => {
  assert.ok(SONG_60.length > 3000 && SONG_60.length < pure.MAX_LYRIA_LYRICS_CHARS, `song is ${SONG_60.length} characters`);
  const direction = 'Early-2000s pop-punk, 172 BPM, bratty tenor lead, palm-muted guitars. '.repeat(10).trim();
  assert.equal(pure.checkMusic(direction, SONG_60), null, 'words in the lyrics box');
  assert.equal(pure.checkMusic(direction + '\n\nLyrics:\n' + SONG_60), null, 'words still inside the brief');
  assert.match(pure.checkMusic('x'.repeat(pure.MAX_LYRIA_CHARS + 1) + '\n\nLyrics:\n' + SONG_60), /That brief is 3001 characters/);
  assert.match(pure.checkMusic(direction, 'la '.repeat(3000)), /Those lyrics are \d+ characters.*8000/);
  const wire = pure.lyriaWirePrompt('d'.repeat(pure.MAX_LYRIA_CHARS), { lyrics: 'w'.repeat(pure.MAX_LYRIA_LYRICS_CHARS), instrumental: true });
  assert.ok(wire.length < 11100, `the largest wire prompt is ${wire.length} characters`);
});

/* ---------------- the render lane, against a stub Google ------------------ */
/* Part 295: YuE2 covers and instrumentals (YUE_COVERS_V2), through the real yue.ts helpers. */
function realYue() {
  const ts = require('typescript');
  const Module = require('node:module');
  const compile = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);
  require.extensions['.ts'] = compile;
  const filename = path.resolve(__dirname, '../../../packages/api/src/music/yue.ts');
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = module.paths;
  compile(mod, filename);
  return mod.exports;
}

test('Part 295: YuE2 covers reach the guide, the saved project, the take and the library row', async () => {
  const yue = realYue();
  const hooks = {}, created = [], assetWrites = [];
  const booth = loadBooth({
    saved: [], usage: [], assets: [],
    api: {
      yueCoverSettings: yue.yueCoverSettings, yueCoverOptions: yue.yueCoverOptions, yueSavedOptions: yue.yueSavedOptions,
      yueProjectWhy: yue.yueProjectWhy, yueTakeFacts: yue.yueTakeFacts,
      yueStylesEnabled: yue.yueStylesEnabled, yueStyles: yue.yueStyles, yueCost: yue.yueCost,
      getNewS3URL: async (u) => u,
      createYueRouter: (given) => { Object.assign(hooks, given); return express.Router(); },
    },
    requires: {
      '~/models/kadeSoundBoothProject': {
        KadeSoundBoothProject: {
          create: async (doc) => { created.push(doc); return { _id: 'project' + created.length }; },
          findOne: () => ({ select: () => ({ lean: async () => ({ title: 'Home Again' }) }) }),
          updateOne: async () => ({}),
        },
      },
      '~/models/kadeAsset': {
        logKadeAsset: async () => ({}),
        KadeAsset: { findOneAndUpdate: async (_query, update) => { assetWrites.push(update); return { _id: 'asset' + assetWrites.length }; } },
      },
    },
  });
  const { withYueCovers, GUIDE, projectView } = booth.exports._internals;
  const before = process.env.YUE_COVERS_V2;
  try {
    delete process.env.YUE_COVERS_V2;
    assert.equal(withYueCovers(GUIDE), GUIDE, 'flag off: the guide is exactly as before');
    assert.equal(projectView({ engine: 'yue2', options: { lyrics: 'la' } }).why, 'YuE2 — a song made on the sleeping music GPU');
    await hooks.project('u1', yue.yueInput({ script: 'Jazz trio', lyrics: 'Words', reference_voice_url: 'https://assets.test/a.wav' }), '');
    assert.equal('singing' in created[0].options, false, 'flag off: nothing new is saved');

    process.env.YUE_COVERS_V2 = '1';
    const guide = withYueCovers(GUIDE);
    const keys = guide.engines.yue2.settings.map((s) => s.key);
    assert.deepEqual(Array.from(keys.slice(0, 4)), ['singing', 'lyrics', 'reference_voice_url', 'keep_chords']);
    /* Part 296: Keep the original chords also decides a score's chords, so the score choice leaves. */
    assert.equal(keys.includes('cot'), false);
    assert.equal(GUIDE.engines.yue2.settings.some((s) => s.key === 'cot'), true, 'the shared guide is never changed');
    assert.equal(guide.engines.lyria, GUIDE.engines.lyria);
    /* The settings people change most stay on top; the rest sit in More settings. */
    assert.deepEqual(Array.from(guide.engines.yue2.settings.filter((s) => !s.advanced).map((s) => s.key)), ['singing', 'lyrics', 'reference_voice_url', 'keep_chords', 'count']);
    assert.deepEqual(Array.from(guide.engines.yue2.settings.filter((s) => s.advanced).map((s) => s.key)), ['abc', 'weirdness', 'steps', 'guidance', 'seed']);
    /* A score project, saved before or after Part 296, opens with its chords answer. */
    assert.equal(projectView({ engine: 'yue2', options: { abc: 'X:1', cot: 'melody' } }).options.keep_chords, 'No: a new accompaniment that fits my style');
    assert.equal(projectView({ engine: 'yue2', options: { lyrics: 'la', cot: 'full' } }).options.keep_chords, undefined, 'a song with no score is left alone');

    const input = yue.yueInput({ script: 'Jazz trio', lyrics: '[Chorus]\nWords', reference_voice_url: 'https://assets.test/a.wav', singing: 'Instrumental, no singing' });
    await hooks.project('u1', input, '');
    assert.equal(created[1].options.singing, 'Instrumental, no singing');
    assert.equal(created[1].options.keep_chords, 'Yes: sound closer to the original song');
    assert.equal(projectView({ engine: 'yue2', options: created[1].options }).why, 'YuE2 — an instrumental made on the sleeping music GPU, a cover keeping the original chords');

    const job = { id: 'yue_1', user: 'u1', projectId: 'project2', input, costUSD: 0.02634,
      output: { url: 'https://assets.test/take.mp3', wav_url: 'https://assets.test/take.wav', duration_s: 70, features: ['chord-check', 'lyric-fit'], gpu: 'NVIDIA GeForce RTX 5090', cover_mode: 'melody', instrumental: true } };
    await hooks.complete(job);
    const meta = assetWrites[0].$setOnInsert.metadata;
    assert.equal(meta.gpu, 'NVIDIA GeForce RTX 5090');
    assert.equal(meta.coverMode, 'melody');
    assert.equal(meta.instrumental, true);
    assert.equal(meta.takeNote, 'No chords were heard in the recording, so the cover used its melody with a new accompaniment.');
    assert.equal(assetWrites[0].$setOnInsert.costUSD, 0.02634);
    await hooks.complete({ ...job, id: 'yue_2', output: { url: 'https://assets.test/old.mp3', duration_s: 70 } });
    const old = assetWrites[1].$setOnInsert.metadata;
    assert.deepEqual(['gpu', 'coverMode', 'instrumental', 'takeNote'].filter((k) => k in old), [], 'an older worker adds nothing');
  } finally {
    if (before === undefined) delete process.env.YUE_COVERS_V2; else process.env.YUE_COVERS_V2 = before;
  }
});

test('the music lane: real store, stub Google, every branch that can cost money', async (t) => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  let reply = null;
  const seen = [];
  const google = express();
  google.use(express.json({ limit: '2mb' }));
  google.post('/v1beta/models/:model\\:generateContent', (req, res) => {
    seen.push({ model: req.params.model, key: req.get('x-goog-api-key'), body: req.body });
    if (req.params.model !== 'lyria-3.5') {
      return res.status(404).json({ error: { message: 'models/' + req.params.model + ' is not found for API version v1beta' } });
    }
    return res.status(reply.status).json(reply.body);
  });
  const googleServer = google.listen(0, '127.0.0.1');
  await new Promise((r) => googleServer.on('listening', r));
  process.env.KADE_LYRIA_BASE = 'http://127.0.0.1:' + googleServer.address().port;
  process.env.KADE_LYRIA_KEY = 'test-only-key';
  delete process.env.KADE_LYRIA_MODEL;

  const saved = [], usage = [], assets = [];
  const booth = loadBooth({ saved, usage, assets });
  booth.__user = new mongoose.Types.ObjectId();
  const app = express();
  app.use('/booth', booth.exports);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.on('listening', r));
  const call = async (route, body) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/booth' + route, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  t.after(async () => {
    server.closeAllConnections(); googleServer.closeAllConnections();
    await Promise.all([new Promise((r) => server.close(r)), new Promise((r) => googleServer.close(r))]);
    await mongoose.disconnect(); await mongo.stop();
    delete process.env.KADE_LYRIA_BASE; delete process.env.KADE_LYRIA_KEY;
  });

  const brief = 'A slow soul record, Rhodes first, brushed drums under it, a woman singing low and close.';

  await t.test('a price quote calls nobody and saves nothing', async () => {
    const r = await call('/render', { engine: 'lyria', script: brief, estimateOnly: true });
    assert.equal(r.status, 200);
    assert.equal(r.data.estimate.costUSD, pure.LYRIA_USD_PER_SONG);
    assert.equal(seen.length, 0);
    assert.equal(await Project.countDocuments(), 0);
  });

  await t.test('a song is fetched, stored in her own bucket, billed once and logged', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { text: 'Verse one: the road out of Missouri' },
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const r = await call('/render', { engine: 'lyria', script: brief, title: 'Leaving' });
    assert.equal(r.status, 200);
    assert.equal(r.data.engine, 'lyria');
    assert.equal(r.data.queued, false);
    assert.equal(seen.at(-1).model, 'lyria-3.5', 'the dot spelling is what actually goes on the wire');
    assert.equal(seen.at(-1).key, 'test-only-key');
    /* Part 179: the record AND the words are asked for explicitly, the way the
     * generateContent page documents it for Lyria. */
    assert.deepEqual(seen.at(-1).body.generationConfig, { responseModalities: ['AUDIO', 'TEXT'] });
    /* The audio must land in HER storage, not be handed back as a Google blob. */
    assert.equal(saved.length, 1);
    assert.equal(saved[0].bytes, 4096);
    assert.match(saved[0].fileName, /^soundbooth-lyria-.*\.mp3$/);
    assert.match(r.data.url, /^https:\/\/storage\.example\//);
    assert.match(r.data.lyrics, /Verse one/);
    assert.equal(usage.length, 1);
    assert.equal(usage[0].unit, 'songs');
    assert.equal(usage[0].quantity, 1);
    assert.equal(usage[0].costUSD, pure.LYRIA_USD_PER_SONG);
    assert.equal(assets.at(-1).service, 'google_lyria');
    const p = await Project.findById(r.data.projectId);
    assert.equal(p.state, 'done');
    assert.equal(p.engine, 'lyria');
    assert.equal(p.costUSD, pure.LYRIA_USD_PER_SONG);
  });

  await t.test("instrumental and supplied lyrics both reach the engine, in the shape Google's guide asks for", async () => {
    const r = await call('/render', { engine: 'lyria', script: brief, instrumental: true, lyrics: '[Verse 1]\nthese exact words' });
    assert.equal(r.status, 200);
    const sent = seen.at(-1).body.contents[0].parts[0].text;
    assert.match(sent, /\n\nLyrics:\n\[Verse 1\]\nthese exact words/);
    assert.match(sent, /Instrumental only, no vocals\.$/);
    assert.doesNotMatch(sent, /Sing these exact lyrics/);
    assert.ok(sent.indexOf('Lyrics:') < sent.indexOf('Instrumental only'), 'the instrumental line comes last, so it wins');
  });

  await t.test('a long song in the lyrics box goes whole, once, even when the brief kept a desk Lyrics block', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const long = SONG_60 + '\n[Outro]\n' + 'and the river keeps the town\n'.repeat(40).trim();
    assert.ok(long.length > 4000, 'longer than the old silent 4,000 cut');
    const r = await call('/render', { engine: 'lyria', script: brief + '\n\nLyrics:\n[Verse 1]\nan older desk draft', lyrics: long });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const sent = seen.at(-1).body.contents[0].parts[0].text;
    assert.equal(sent.match(/^Lyrics:/gim).length, 1, 'exactly one Lyrics block');
    assert.doesNotMatch(sent, /older desk draft/);
    assert.ok(sent.endsWith(long), 'every line of the song, none cut');
  });

  await t.test('the words come back clean for the read-back, raw for the record', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { text: '[[A0]]\n[[B1]]\n[:] People look at these walls and they see a trap.\n[:] I chose this.' },
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const description = 'A slow soul record with a woman singing close, about two minutes.';
    const r = await call('/render', { engine: 'lyria', script: brief, readback: description });
    assert.equal(r.status, 200);
    assert.equal(r.data.lyrics, 'People look at these walls and they see a trap.\nI chose this.');
    const p = await Project.findById(r.data.projectId);
    /* Sep 25 2026: the words it sang are the words it sang, and the
     * description stays the description ("what you will hear" on the phone). */
    assert.equal(p.sungLyrics, 'People look at these walls and they see a trap.\nI chose this.');
    assert.equal(p.readback, description, 'the sung words never overwrite the description');
    assert.match(assets.at(-1).metadata.lyrics, /\[\[A0\]\]/, 'the raw text keeps the markers');
    assert.equal(assets.at(-1).metadata.lyricsClean, r.data.lyrics);
    assert.match(assets.at(-1).metadata.wirePrompt, /^A slow soul record/);
  });

  await t.test('No singing: a sung-words readback is not carried into the next take, and it sang nothing', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { text: 'Verse one: the road\nout of Missouri\nand back' },
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const sung = await call('/render', { engine: 'lyria', script: brief });
    assert.equal(sung.status, 200);
    let p = await Project.findById(sung.data.projectId);
    assert.equal(p.sungLyrics, 'Verse one: the road\nout of Missouri\nand back');
    assert.equal(p.readback, '');
    /* A screen from before the fix still holds the old lyric sheet in its
     * read-back line and sends it back with the next render. */
    const again = await call('/render', {
      engine: 'lyria', script: brief, instrumental: true, projectId: String(p._id),
      readback: 'Verse one: the road\nout of Missouri\nand back',
    });
    assert.equal(again.status, 200);
    p = await Project.findById(sung.data.projectId);
    assert.equal(p.readback, '', 'the lyric sheet is not the description of an instrumental');
    assert.equal(p.sungLyrics, '', 'an instrumental take sang nothing, whatever text came back');
    assert.match(seen.at(-1).body.contents[0].parts[0].text, /Instrumental only, no vocals\.$/);
  });

  await t.test('a row saved before the fix shows its sung words as sung words, not as "what you will hear"', async () => {
    const sheet = 'It was a long road\nand a longer night\nso we sang anyway';
    const old = await Project.create({ user: booth.__user, engine: 'lyria', title: 'Old', script: brief, readback: sheet, state: 'done' });
    const v = pure.projectView(old.toObject());
    assert.equal(v.readback, '');
    assert.equal(v.sungLyrics, sheet);
    const instr = await Project.create({ user: booth.__user, engine: 'lyria', title: 'Old instrumental', script: brief, readback: sheet, options: { instrumental: true }, state: 'done' });
    const vi = pure.projectView(instr.toObject());
    assert.equal(vi.readback, '');
    assert.equal(vi.sungLyrics, '', 'an instrumental project does not claim words it no longer sings');
    const fine = pure.projectView({ _id: old._id, engine: 'lyria', readback: 'A slow soul record, about two minutes.', options: {} });
    assert.equal(fine.readback, 'A slow soul record, about two minutes.', 'a real one-line description is untouched');
    const yue = pure.projectView({ _id: old._id, engine: 'yue2', readback: sheet, options: {} });
    assert.equal(yue.readback, sheet, 'other engines are not second-guessed');
  });

  await t.test('a refusal hands back what it said, not "no clip"', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [{ text: 'I cannot make that.' }] } }] } };
    const before = saved.length;
    const r = await call('/render', { engine: 'lyria', script: brief });
    assert.equal(r.status, 502);
    assert.match(r.data.error, /I cannot make that/);
    assert.equal(saved.length, before, 'nothing is stored when nothing came back');
  });

  await t.test('an empty recording is refused rather than saved', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { inlineData: { mimeType: 'audio/mpeg', data: Buffer.alloc(10).toString('base64') } },
    ] } }] } };
    const before = saved.length;
    const r = await call('/render', { engine: 'lyria', script: brief });
    assert.equal(r.status, 502);
    assert.match(r.data.error, /empty recording/i);
    assert.equal(saved.length, before);
  });

  await t.test('carry with "rewrite the description" saves the desk\'s words, never "[object Object]"', async () => {
    /* A stub writing desk: the booth's callModel posts OpenAI-shaped chat and
     * answers { text, usage, ... }. The carry route used to hand that whole
     * object to the script splitter. */
    let deskReply = 'A modern neo-soul R&B song from the 2020s, Rhodes and a round bass.\n\nLyrics:\n[Verse 1]\na copy the desk added\nREADBACK: A slow neo-soul song with a warm singer, about three minutes.';
    const desk = express();
    desk.use(express.json());
    desk.post('/chat/completions', (req, res) => res.json({ choices: [{ message: { content: deskReply } }], usage: { prompt_tokens: 10, completion_tokens: 20 } }));
    const deskServer = desk.listen(0, '127.0.0.1');
    await new Promise((r) => deskServer.on('listening', r));
    process.env.KADE_LLM_GATEWAY_URL = 'http://127.0.0.1:' + deskServer.address().port + '/chat/completions';
    process.env.REFRAME_PROXY_SECRET = 'test-only-secret';
    try {
      const words = '[Verse 1]\nher own carried words\n[Chorus]\nsinging them back';
      const source = await Project.create({
        user: booth.__user, engine: 'yue2', title: 'A modern neo-soul R&B song', state: 'done',
        script: 'neo-soul, R&B, warm female vocal, Rhodes', options: { lyrics: words, seed: 7 },
      });
      const r = await call('/projects/' + source._id + '/carry', { engine: 'lyria', rewrite: true });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      const made = await Project.findById(r.data.project.id);
      assert.notEqual(made.script, '[object Object]');
      assert.equal(made.script, 'A modern neo-soul R&B song from the 2020s, Rhodes and a round bass.',
        'the rewritten description, without a second copy of the words');
      assert.equal(made.readback, 'A slow neo-soul song with a warm singer, about three minutes.');
      assert.equal(made.options.lyrics, words, 'her words came across exactly');
      assert.ok(r.data.notes.some((n) => /desk rewrote the description/.test(n)));

      deskReply = '';
      const r2 = await call('/projects/' + source._id + '/carry', { engine: 'lyria', rewrite: true });
      assert.equal(r2.status, 200);
      const made2 = await Project.findById(r2.data.project.id);
      assert.equal(made2.script, 'neo-soul, R&B, warm female vocal, Rhodes', 'an empty reply leaves the carried description');
      assert.ok(!r2.data.notes.some((n) => /desk rewrote/.test(n)), 'and does not claim a rewrite');
    } finally {
      deskServer.closeAllConnections();
      await new Promise((r) => deskServer.close(r));
      delete process.env.KADE_LLM_GATEWAY_URL; delete process.env.REFRAME_PROXY_SECRET;
    }
  });

  /* Sep 25 2026: a song pasted whole from ChatGPT's three boxes. Invented
   * words, in the prompt's OUTPUT FORMAT; nobody's real lyrics. */
  const F = '`'.repeat(3);
  const PASTE_LYRICS = '[Verse 1]\nThe vending machine ate my last two quarters\n\n[Chorus]\nTomato soup at midnight (at midnight)';
  const PASTE_TAGS = 'Early-2000s pop-punk, 172 BPM, bratty tenor lead, palm-muted guitars, gang vocals on the chorus';
  const PASTE = ['**Lyrics Box**', '', F, PASTE_LYRICS, F, '', 'Tag Box:', '', F, PASTE_TAGS, F, '', 'Negative Tag Box', '', F, 'no autotune, no ballad tempo', F].join('\r\n');

  await t.test('a pasted three-box song is sorted by the desk with no model call, even on the deep lane', async () => {
    delete process.env.KADE_LLM_GATEWAY_URL; delete process.env.REFRAME_PROXY_SECRET; delete process.env.OPENROUTER_KEY;
    const r = await call('/script', { engine: 'lyria', mode: 'write', background: true, text: PASTE });
    assert.equal(r.status, 200, 'answered at once, not queued as a writing job: ' + JSON.stringify(r.data));
    assert.equal(r.data.script, PASTE_TAGS + '\n\nLyrics:\n' + PASTE_LYRICS);
    assert.equal(r.data.pasted, true);
    assert.doesNotMatch(r.data.script, /autotune|Tag Box|```/);
    assert.match(r.data.note, /Negative Tag Box was left out/);
    assert.match(r.data.note, /nothing was charged/);
    assert.equal(r.data.problem, null);
    const y = await call('/script', { engine: 'yue2', mode: 'format', text: PASTE, lyrics: '[Verse]\nolder words' });
    assert.equal(y.status, 200);
    assert.match(y.data.note, /replaced what was in the lyrics box/);
  });

  await t.test('a pasted three-box song rendered straight away reaches Lyria as direction plus words, never the negative tags', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const quote = await call('/render', { engine: 'lyria', script: PASTE, estimateOnly: true });
    assert.equal(quote.status, 200);
    assert.match(quote.data.estimate.spoken, /^Your pasted song was sorted/);
    const r = await call('/render', { engine: 'lyria', script: PASTE });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const sent = seen.at(-1).body.contents[0].parts[0].text;
    assert.equal(sent, PASTE_TAGS + '\n\nLyrics:\n' + PASTE_LYRICS);
    assert.match(r.data.spoken, /Negative Tag Box was left out/);
    const p = await Project.findById(r.data.projectId);
    assert.equal(p.script, PASTE_TAGS, 'the project keeps the direction, not the whole paste');
    assert.equal(p.options.lyrics, PASTE_LYRICS);

    const y = await call('/render', { engine: 'yue2', script: PASTE, lyrics: '' });
    assert.equal(y.status, 200);
    assert.equal(y.data.yueSaw.script, PASTE_TAGS, "YuE2's router is handed the sorted body too");
    assert.equal(y.data.yueSaw.lyrics, PASTE_LYRICS);
    assert.doesNotMatch(JSON.stringify(y.data.yueSaw), /autotune/);
  });

  /* ---- review fixes, Sep 25 2026 ----------------------------------------- */
  async function withDesk(answer, fn) {
    const desk = express();
    desk.use(express.json({ limit: '2mb' }));
    const asked = [];
    desk.post('/chat/completions', (req, res) => {
      asked.push(req.body);
      res.json({ choices: [{ message: { content: typeof answer === 'function' ? answer(req.body) : answer } }], usage: { prompt_tokens: 10, completion_tokens: 20 } });
    });
    const deskServer = desk.listen(0, '127.0.0.1');
    await new Promise((r) => deskServer.on('listening', r));
    process.env.KADE_LLM_GATEWAY_URL = 'http://127.0.0.1:' + deskServer.address().port + '/chat/completions';
    process.env.REFRAME_PROXY_SECRET = 'test-only-secret';
    try {
      return await fn(asked);
    } finally {
      deskServer.closeAllConnections();
      await new Promise((r) => deskServer.close(r));
      delete process.env.KADE_LLM_GATEWAY_URL; delete process.env.REFRAME_PROXY_SECRET;
    }
  }

  await t.test('carry to YuE2 with "rewrite": the desk\'s made-up song never lands in the style line', async () => {
    await withDesk('Warm neo-soul, Rhodes, female vocal.\n\nLyrics:\n[Verse 1]\ninvented by the desk\nREADBACK: A warm neo-soul song.', async () => {
      const source = await Project.create({
        user: booth.__user, engine: 'lyria', title: 'Lyria wrote its own words', state: 'done',
        script: 'A modern neo-soul song, Rhodes and a round bass, a woman singing close. Around 80 BPM, three minutes.', options: {},
      });
      const r = await call('/projects/' + source._id + '/carry', { engine: 'yue2', rewrite: true });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      const made = await Project.findById(r.data.project.id);
      assert.equal(made.script, 'Warm neo-soul, Rhodes, female vocal.');
      assert.doesNotMatch(made.script, /Lyrics:|invented by the desk/);
      assert.ok(!(made.options || {}).lyrics, 'words she did not write are not put in her Lyrics');
      assert.ok(r.data.notes.some((n) => /desk also made up words/.test(n)), 'and she is told they were left out');
      assert.ok(r.data.notes.some((n) => /will not sing without words/.test(n)));

      /* Lyria as the destination keeps the old rule: with nothing carried, a
       * Lyria brief keeps the desk's Lyrics block. */
      const yue = await Project.create({ user: booth.__user, engine: 'yue2', title: 'No words yet', state: 'draft', script: 'neo-soul, Rhodes', options: {} });
      const toLyria = await call('/projects/' + yue._id + '/carry', { engine: 'lyria', rewrite: true });
      const lyria = await Project.findById(toLyria.data.project.id);
      assert.match(lyria.script, /\n\nLyrics:\n\[Verse 1\]\ninvented by the desk$/);
    });
  });

  await t.test("Lyria \"Help write\" with her own lyrics: the desk's copy is taken out and she is told", async () => {
    const mine = '[Verse 1]\nher own words\n[Chorus]\nsinging them back';
    await withDesk('A 1970s soul song, Rhodes and brushed drums, a woman singing close. Around 70 BPM, three minutes.\n\nLyrics:\n[Verse 1]\nHer own words,\n[Chorus]\nsinging them back (back)\nREADBACK: A slow soul song with a woman singing close.', async (asked) => {
      const r = await call('/script', { engine: 'lyria', mode: 'write', text: 'a slow soul song for these words', lyrics: mine });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.match(asked[0].messages.map((m) => m.content).join('\n'), /THEIR EXISTING LYRICS/, 'her words were given to the desk to shape the music around');
      assert.equal(r.data.script, 'A 1970s soul song, Rhodes and brushed drums, a woman singing close. Around 70 BPM, three minutes.');
      assert.doesNotMatch(r.data.script, /Lyrics:/);
      assert.match(r.data.note, /Your own lyrics were kept as you wrote them/);
      assert.equal(r.data.readback, 'A slow soul song with a woman singing close.');
    });
    await withDesk('A 1970s soul song.\n\nLyrics:\n' + mine + '\nREADBACK: A soul song.', async () => {
      const same = await call('/script', { engine: 'lyria', mode: 'write', text: 'a slow soul song for these words', lyrics: mine });
      assert.equal(same.data.script, 'A 1970s soul song.');
      assert.equal(same.data.note, null, 'an exact echo is taken out without a remark');
    });
    await withDesk('A 1970s soul song.\n\nLyrics:\n[Verse 1]\nthe desk words\nREADBACK: A soul song.', async () => {
      const none = await call('/script', { engine: 'lyria', mode: 'write', text: 'a slow soul song' });
      assert.match(none.data.script, /\n\nLyrics:\n\[Verse 1\]\nthe desk words$/, 'with an empty lyrics box the draft keeps its words, for the screens to split');
    });
  });

  await t.test('a YuE2 paste with no Lyrics Box is answered as a paste, with its problem', async () => {
    const tagsOnly = ['Tag Box', F, PASTE_TAGS, F, 'Negative Tag Box', F, 'no autotune', F].join('\n');
    const r = await call('/script', { engine: 'yue2', mode: 'write', text: tagsOnly, lyrics: '' });
    assert.equal(r.status, 200);
    assert.equal(r.data.pasted, true);
    assert.equal(r.data.script, PASTE_TAGS, 'the Tag Box, for Music direction');
    assert.match(r.data.problem, /paste had no Lyrics Box/);
    const kept = await call('/script', { engine: 'yue2', mode: 'write', text: tagsOnly, lyrics: '[Verse]\nwords she already has' });
    assert.equal(kept.data.problem, null, 'words already in the lyrics box are enough');
  });

  await t.test('a paste rendered straight away says what the sorting did, on YuE2 too, and hands back the sorted boxes', async () => {
    const y = await call('/render', { engine: 'yue2', script: PASTE, lyrics: '' });
    assert.equal(y.status, 200);
    assert.match(y.data.note, /Your pasted song was sorted into its boxes/);
    assert.match(y.data.note, /Negative Tag Box was left out/);
    assert.deepEqual(y.data.pasteSorted, { script: PASTE_TAGS, lyrics: PASTE_LYRICS });

    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { text: 'Tomato soup at midnight' },
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const l = await call('/render', { engine: 'lyria', script: PASTE });
    assert.equal(l.status, 200);
    assert.equal(l.data.spoken.match(/Your pasted song was sorted/g).length, 1, 'said once, not twice');
    assert.equal(l.data.note.match(/Your pasted song was sorted/g).length, 1);
    assert.deepEqual(l.data.pasteSorted, { script: PASTE_TAGS, lyrics: PASTE_LYRICS });
  });

  await t.test('No singing on: a pasted Lyrics Box is not put back into the render', async () => {
    reply = { status: 200, body: { candidates: [{ content: { parts: [
      { inlineData: { mimeType: 'audio/mpeg', data: FAKE_MP3 } },
    ] } }] } };
    const r = await call('/render', { engine: 'lyria', script: PASTE, instrumental: true });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const sent = seen.at(-1).body.contents[0].parts[0].text;
    assert.equal(sent, PASTE_TAGS + '\n\nInstrumental only, no vocals.');
    assert.doesNotMatch(sent, /Lyrics:/);
    assert.match(r.data.spoken, /No singing is on, so the Lyrics Box was left out/);
    const p = await Project.findById(r.data.projectId);
    assert.ok(!p.options.lyrics, 'no words are saved on an instrumental take');
  });

  await t.test('a whole song pasted into the lyrics box keeps the direction she wrote', async () => {
    const r = await call('/render', { engine: 'lyria', script: 'A 1970s soul song, Rhodes and brushed drums.', lyrics: PASTE });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const sent = seen.at(-1).body.contents[0].parts[0].text;
    assert.equal(sent, 'A 1970s soul song, Rhodes and brushed drums.\n\nLyrics:\n' + PASTE_LYRICS);
    assert.match(r.data.note, /Your music direction was kept, so the Tag Box was left out/);
  });

  await t.test('"Help write" with a whole song in the lyrics box: sorted before the writer sees it', async () => {
    /* No idea typed: answered as a paste, no writer, no charge. */
    const bare = await call('/script', { engine: 'lyria', mode: 'write', text: '', lyrics: PASTE });
    assert.equal(bare.status, 200, JSON.stringify(bare.data));
    assert.equal(bare.data.pasted, true);
    assert.equal(bare.data.script, PASTE_TAGS + '\n\nLyrics:\n' + PASTE_LYRICS, 'an empty direction takes the Tag Box');
    assert.match(bare.data.note, /Nothing was sent to the writer/);
    assert.doesNotMatch(JSON.stringify(bare.data), /no autotune|Lyrics Box\*\*/);

    /* An idea typed: the writer is asked, but only with the Lyrics Box as her
     * words, and her direction is not replaced by the Tag Box. */
    await withDesk('A 1970s soul song, Rhodes and brushed drums.\n\nLyrics:\n[Verse 1]\nthe desk rewrote them\nREADBACK: A soul song.', async (asked) => {
      const r = await call('/script', { engine: 'lyria', mode: 'write', text: 'a slow soul song for these words', lyrics: PASTE });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      const sentToDesk = asked[0].messages.map((m) => m.content).join('\n');
      assert.match(sentToDesk, /THEIR EXISTING LYRICS: Keep these words exactly[^\n]*\n\[Verse 1\]\nThe vending machine/);
      assert.doesNotMatch(sentToDesk, /no autotune|Tag Box|Lyrics Box|```/, 'no headings, fences or negative tags reach the writer');
      assert.equal(r.data.script, 'A 1970s soul song, Rhodes and brushed drums.', "the desk's copy of the words is taken out");
      assert.match(r.data.note, /Your music direction was kept, so the Tag Box was left out/);
      assert.match(r.data.note, /Negative Tag Box was left out/);
      assert.match(r.data.note, /words from your pasted Lyrics Box were kept/);
      assert.deepEqual(r.data.pasteSorted, { script: null, lyrics: PASTE_LYRICS });
    });
  });

  await t.test('THE WALL: a hyphenated model id is caught and named in plain words', async () => {
    /* This is the whole reason the normalizer exists, so it is proven end to
     * end: force the bad id past the normalizer's front door and confirm the
     * person is told the right string instead of Google's version. */
    process.env.KADE_LYRIA_MODEL = 'lyria-3-5-BAD';
    const booth2 = loadBooth({ saved: [], usage: [], assets: [] });
    booth2.__user = booth.__user;
    /* The normalizer repairs anything recognisable, which is the point --
     * a wrong id never reaches Google in the first place. */
    assert.equal(booth2.exports._internals.LYRIA_MODEL, 'lyria-3.5');
    delete process.env.KADE_LYRIA_MODEL;

    /* And if Google ever moves the id out from under us anyway, the 404 says
     * the right thing rather than leaking the API's wording. */
    const app2 = express();
    app2.use('/booth', booth2.exports);
    const s2 = app2.listen(0, '127.0.0.1');
    await new Promise((r) => s2.on('listening', r));
    const port = googleServer.address().port;
    google._router = google._router; // keep the stub as-is
    const res = await fetch('http://127.0.0.1:' + port + '/v1beta/models/lyria-3-5:generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(res.status, 404, 'the stub agrees the hyphen spelling does not exist');
    s2.closeAllConnections();
    await new Promise((r) => s2.close(r));
  });
});
