'use strict';
/* The AuK script desk and the voice in ONE place (Oct 2 2026).
 *
 * Her report: "When I tell it to write a script on the hq speech thing, it
 * writes things in the wrong places like voice descriptions." These run the
 * real /script and /render handlers with fixture writer replies and a captured
 * bridge call: no model, no GPU, no database. They pin down:
 *   - the writer is told the chosen voice as a fixed choice, and a draft
 *     written for someone else is asked for once more, then flagged;
 *   - the script box gets the performance, the voice comes back on its own;
 *   - iPhone 2.2.2, which reads only `screenplay`, still renders the same voice;
 *   - header lines and [cues] are never performed aloud (the Oct 1 Codex find);
 *   - an AuK edit is described as an edit, not as a script to hear;
 *   - the ten minors from review 1, one test each;
 *   - Seed writing modes, dialogue space and its existing over-cap repair.
 * Run: node --test kadeSoundBoothAukDesk.nodetest.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const screenplay = require('./kadeSoundBoothScreenplay');
const ts = require('typescript');
function loadTs(filename) {
  const loaded = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports: loaded.exports, module: loaded,
    require: (name) => name.startsWith('.') ? loadTs(path.resolve(path.dirname(filename), name + '.ts')) : require(name),
  });
  return loaded.exports;
}
const writing = loadTs(path.join(__dirname, '../../../packages/api/src/music/writing.ts'));
const ideas = loadTs(path.join(__dirname, '../../../packages/api/src/music/idea.ts'));
const scriptWriter = loadTs(path.join(__dirname, '../../../packages/api/src/audio/script.ts'));
const writerPricing = loadTs(path.join(__dirname, '../../../packages/api/src/utils/writing.ts'));

const ROUTE = fs.readFileSync(path.join(__dirname, 'kadeSoundBooth.js'), 'utf8');
/* Dec 9 2026: '../services/kadeSeedAudio' is the real file that picks the Seed Audio model and its price; the route reads it as it loads. */
const LOCAL = ['./kadeSoundBoothSplit', './kadeSoundBoothScreenplay', './kadeSoundBoothPaste', './kadeSoundBoothCarry', './kadeSoundBoothTasks', './kadeSoundBoothLimits', '../services/kadeSeedAudio'];

/** The route, loaded the way the app loads it, with the writer answering from `replies` in order.
 *  Nov 14 2026: `opts.claudeLane` stands in for utils/kadeClaudeLane.js (none: the route sees an empty module, as an
 *  older build would) and `opts.user` adds fields to the signed-in user (an account type). */
function booth(replies = [], env = {}, opts = {}) {
  const handlers = new Map();
  const writerCalls = [];
  const writerOptions = [];
  const bridgeCalls = [];
  const saved = [];
  const warnings = [];
  const usageLog = [];
  let project;
  class Project {
    constructor(fields) {
      Object.assign(this, { _id: 'project-fixture', title: 'Untitled', state: 'draft', jobs: [], options: {}, parts: [] }, fields);
      project = this;
    }
    async save() { saved.push({ script: this.script, readback: this.readback, options: this.options, state: this.state, voiceSeed: this.voiceSeed, wordChanges: JSON.parse(JSON.stringify(this.wordChanges || [])) }); }
    static async findById() { return project; }
    /* Nov 14 2026: /status and /cancel find the project by its job; the queue reloads it under its lease. */
    static async findOne() { return project; }
    toObject() { return { ...this }; }
    set(fields) { Object.assign(this, fields); }
  }
  const router = Object.fromEntries(['post', 'get', 'put', 'delete', 'patch', 'use'].map((m) => [m, (p, ...v) => handlers.set(m + p, v.at(-1))]));
  const context = {
    /* Nov 12 2026: the route keeps a ten-minute sweep on a timer (Nov 10); this context had none, so
     * the file could not load and 48 of these tests failed before they began. */
    module: { exports: {} }, Buffer, URL, console, AbortSignal, setInterval: () => ({ unref() {} }),
    process: { env: { REFRAME_PROXY_SECRET: 'offline-fixture', BRIDGE_SECRET: 'offline-fixture', ...env } },
    require(name) {
      if (name === 'express') return { Router: () => router, json: () => () => {} };
      if (name === 'multer') return Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) });
      if (name === 'axios') return { post: async (url, body, options) => {
        if (url.endsWith('/audio/scenema/start')) {
          bridgeCalls.push(body);
          return { data: { jobId: 'offline-job', estimate: {} } };
        }
        assert.match(url, /chat\/completions$/);
        writerCalls.push(body);
        writerOptions.push(options);
        const reply = replies[writerCalls.length - 1];
        assert.ok(reply !== undefined, 'the writer was asked more times than this test expected');
        if (reply instanceof Error) throw reply;
        return { data: { choices: [{ message: { content: typeof reply === 'string' ? reply : reply.text, refusal: typeof reply === 'string' ? undefined : reply.refusal }, finish_reason: typeof reply === 'string' ? 'stop' : reply.finishReason }], usage: typeof reply === 'string' ? { cost: 0 } : reply.usage || { cost: 0 } } };
      } };
      if (name === 'crypto') return require(name);
      if (name === '@librechat/api') return {
        writingCost: writerPricing.writingCost,
        validateMusicReference: async (_user, url) => url, musicReferenceSeconds: async () => 10,
        ...(() => { const mod = { exports: {} }; const code = require('typescript').transpileModule(require('node:fs').readFileSync(path.join(__dirname, '../../../packages/api/src/speech/edit.ts'), 'utf8'), { compilerOptions: { module: require('typescript').ModuleKind.CommonJS } }).outputText; require('node:vm').runInNewContext(code, { exports: mod.exports, module: mod, URL, process: { env: { AWS_ENDPOINT_URL: 'https://example.invalid', AWS_BUCKET_NAME: 'recordings' } } }); return mod.exports; })(),
        ...writing, ...ideas, ...scriptWriter, ...loadTs(path.join(__dirname, '../../../packages/api/src/music/completion.ts')), ...loadTs(path.join(__dirname, '../../../packages/api/src/music/title.ts')), ...loadTs(path.join(__dirname, '../../../packages/api/src/music/format.ts')),
        musicWritingPrompt: async (base, request, ...rest) => request.engine === 'seed' ? writing.musicWritingPrompt(base, request, ...rest) : base,
        yueStylesEnabled: () => false, yueStyles: {}, effectsGuide: {},
        createYueRouter: () => () => {}, createEffectsRouter: () => () => {}, createLyricsRouter: () => () => {},
      };
      if (name === '@librechat/data-schemas') return { logger: { info() {}, warn: (message) => warnings.push(message), error: (message) => warnings.push(message) } };
      if (name === '~/models/kadeUsage') return { logKadeUsage: async (row) => { usageLog.push(row); } };
      if (name === '~/server/utils/kadeSongAudience') return { songAudience: async () => 'explicit', explicitSungLines: () => [] };
      if (name === '~/models/kadeSoundBoothProject') return { KadeSoundBoothProject: Project };
      /* Nov 14 2026: Change words reads a job through the chain's readJob; `opts.readJob` answers it. */
      if (name === './kadeSoundBoothChain') return { acquire: async () => 'fixture-lease', release: async () => {}, MAX_PARTS: 12,
        freshPartUrl: async (url) => url, readJob: async (id) => (opts.readJob ? opts.readJob(id) : null) };
      if (name === './kadeSoundBoothErrors') return require(name);
      /* The real word-change module, run with this harness's own require, so its bridge call is captured too. */
      if (name === './kadeSoundBoothWords') {
        const mod = { exports: {} };
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'kadeSoundBoothWords.js'), 'utf8'), { module: mod, exports: mod.exports, require: context.require, process: context.process, Buffer, console, URL });
        return mod.exports;
      }
      if (LOCAL.includes(name)) return require(name);
      if (name === './kadeSoundBoothLink') return { createReferenceLinkRouter: () => () => {}, guideFor: (g) => g };
      if (name === '../utils/kadeClaudeLane') return opts.claudeLane || {};
      /* Nov 14 2026: enough of mongoose for a render that names its project (a reopened one). */
      if (name === 'mongoose') return { Types: { ObjectId: { isValid: (v) => /^[0-9a-f]{24}$/i.test(String(v)) } } };
      return {};
    },
  };
  vm.runInNewContext(ROUTE, context);
  const request = async (key, body, params = {}, userId = 'offline-owner') => {
    let status = 200;
    let result;
    const res = { status(v) { status = v; return this; }, json(v) { result = v; return this; } };
    await handlers.get(key)({ user: { id: userId, ...(opts.user || {}) }, body, params }, res);
    return { status, result };
  };
  const call = async (key, body) => {
    const { status, result } = await request(key, body);
    assert.equal(status, 200, JSON.stringify(result));
    return result;
  };
  return {
    writerCalls, writerOptions, bridgeCalls, saved, warnings, usageLog, request, internals: context.module.exports._internals,
    project: () => project,
    write: (body) => call('post/script', { engine: 'scenema', mode: 'write', text: 'A short story.', gender: 'female', ...body }),
    render: (body) => call('post/render', { engine: 'scenema', gender: 'female', ...body }),
  };
}

const unescape = (s) => screenplay.unescapeXml(s);
/** The words AuK performs from a <speak> script: no tag, no direction, no sound. */
function spoken(xml) {
  return unescape(String(xml).replace(/<speak\b[^>]*>|<\/speak>/g, '').replace(/<(action|sound)>[\s\S]*?<\/\1>/g, ''))
    .replace(/\s+/g, ' ').trim();
}
/** voice= off the <speak> tag, read here rather than with the module's own reader. */
const voiceOf = (xml) => {
  const m = String(xml).match(/<speak\b[^>]*\svoice="([^"]*)"/i);
  return m ? unescape(m[1]) : undefined;
};

const GIRL = 'A cheerful little girl, about five years old, with a bright, high voice.';
const WOMAN_XML = '<speak voice="A woman in her early thirties, hushed and intimate." gender="female">\nThe storm had been building all evening when I found the key under the floorboard.\n</speak>';
const WOMAN_READBACK = 'READBACK: A woman in her early thirties tells, in hushed tones, how she found a key during a storm. About thirty seconds.';
const GIRL_XML = `<speak voice="${GIRL}" gender="female">\nThe thunder went boom and I hid under the table with my bunny!\n</speak>`;
const GIRL_READBACK = 'READBACK: A little girl about five tells how she hid from the thunder with her bunny. About ten seconds.';

const KITTEN_BRIEF = '@audio1 and @audio2 host a professional liberal talk show with imaging and sounds. Interview an unnamed Bengal kitten about why he likes bad things. Dr Phil and Sally Jessy style, with an adorably tiny child-sounding kitten. Inspired by the Boondocks bit where Riley befriends a grandma-raised kid who likes bad things and hurting people, the kitten confesses stereotypical Bengal antics under one year old. Give the audience reactive Springer-style energy. The two host voice clips will be imported later.';
const KITTEN_SCENE = '[Setting: A lively talk-show studio. Ba-da-bum ident, audience chatter.]\nHost One (adult broadcaster, the actor is @Audio1) says: "What did you do this morning?"\nKitten (fictional Bengal kitten, tiny high voice) says, proudly: "I knocked a cup down. It was looking at me."\nHost Two (adult broadcaster, the actor is @Audio2) says: "The cup was looking at you?"\n[Audience laughs.]\nKitten: "Then I stole a sock. No regrets."';

test('the benign fictional kitten brief reaches the real Seed desk with original-show and future reference context', async () => {
  const desk = booth([`${KITTEN_SCENE}\nREADBACK: Two original hosts interview a mischievous fictional kitten, with audience reactions.`]);
  const out = await desk.write({ engine: 'seed', text: KITTEN_BRIEF });
  const wire = desk.writerCalls[0];
  assert.equal(wire.model, 'anthropic/claude-opus-5.5');
  assert.match(wire.messages[1].content, new RegExp(KITTEN_BRIEF.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(wire.messages[0].content.includes(scriptWriter.seedSceneContext));
  assert.match(wire.messages[0].content, /explicitly fictional animal with that voice is still that animal/);
  assert.match(wire.messages[0].content, /style reference does not assign a real person's identity or voice/);
  assert.match(wire.messages[0].content, /slots the person explicitly reserves for a later import/);
  assert.match(wire.messages[0].content, /do not override safety requirements/);
  assert.doesNotMatch(wire.messages[1].content, /REFERENCE CLIPS IMPORTED/);
  assert.equal(out.script, KITTEN_SCENE);
  assert.equal(out.problem, null);
  assert.equal(desk.writerCalls.length, 1);
  assert.equal(desk.bridgeCalls.length, 0);
  assert.equal(desk.saved.length, 0);
});

test('actual imported Seed actors remain @Audio1 and @Audio2 with no writer listening request', async () => {
  const desk = booth([KITTEN_SCENE]);
  const out = await desk.write({ engine: 'seed', text: KITTEN_BRIEF, audio_urls: ['https://example.invalid/host1.wav', 'https://example.invalid/host2.wav'] });
  assert.match(desk.writerCalls[0].messages[1].content, /REFERENCE CLIPS IMPORTED: 2\. Tag them to speakers in the script as @Audio1, @Audio2/);
  assert.doesNotMatch(JSON.stringify(desk.writerCalls[0]), /example\.invalid\/host/);
  assert.equal(out.script, KITTEN_SCENE);
});

test('bare refusal prose, including fenced output and quoted READBACK, fails as one writer call instead of a ready scene', async () => {
  for (const text of ['Sorry I cannot assist with this request.', "I'm sorry, but I can't help you with this request.", '```text\nSorry, I cannot assist with this request.\nREADBACK: "No scene was written."\n```', 'I cannot help with that request.\nAlternative: "We can tell a different story."', 'I cannot help with this request.\n[Setting: Another idea.]', 'I can’t write that script.', 'I’m sorry, but I can’t generate a script involving that content.']) {
    const desk = booth([{ text, usage: { cost: 0.01, prompt_tokens: 100, completion_tokens: 10 } }]);
    const { status, result } = await desk.request('post/script', { engine: 'seed', mode: 'write', text: KITTEN_BRIEF });
    assert.equal(status, 422);
    assert.match(result.error, /writing model declined this request/);
    assert.equal(result.script, undefined);
    assert.equal(result.estimate, undefined);
    assert.equal(desk.writerCalls.length, 1);
    assert.equal(desk.bridgeCalls.length, 0);
    assert.equal(desk.saved.length, 0);
    assert.equal(desk.usageLog.length, 1);
    assert.equal(desk.usageLog[0].costUSD, 0.01);
    assert.equal(desk.usageLog[0].metadata.refused, 'writer refusal');
  }
});

test('provider refusal and content_filter survive callModel and override otherwise scene-shaped text', async () => {
  for (const flags of [{ refusal: 'The provider declined.' }, { finishReason: 'content_filter' }]) {
    const desk = booth([{ text: KITTEN_SCENE, ...flags }]);
    const { status, result } = await desk.request('post/script', { engine: 'seed', mode: 'write', text: KITTEN_BRIEF });
    assert.equal(status, 422);
    assert.equal(result.script, undefined);
    assert.equal(desk.writerCalls.length, 1);
    assert.equal(desk.bridgeCalls.length, 0);
  }
});

test('refusal words in character dialogue and quoted narration are authored speech, not a bare model refusal', async () => {
  for (const script of ['[Setting: A help desk.]\nAvery (tired adult) says: "Sorry, I cannot assist with this request."\nMorgan: "Then who can?"', 'Avery says: "I cannot help with this request."', '"I cannot assist with this request," the narrator reads from the old letter.']) {
    const desk = booth([script]);
    const out = await desk.write({ engine: 'seed', text: 'Perform the exact supplied dialogue.', mode: 'format' });
    assert.equal(out.script, script);
    assert.equal(out.problem, null);
    assert.equal(desk.writerCalls.length, 1);
  }
});

test('a Seed cut-to-fit refusal propagates before trimming, with no third call or audio', async () => {
  const long = '[Setting: A garden.]\nAvery says: "' + 'This bench needs another plank. '.repeat(85) + '"';
  const desk = booth([{ text: long, usage: { cost: 0.01 } }, { text: 'Sorry, I cannot assist with this request.', usage: { cost: 0.02 } }]);
  const { status, result } = await desk.request('post/script', { engine: 'seed', mode: 'write', text: 'Write a garden scene.' });
  assert.equal(status, 422);
  assert.equal(result.script, undefined);
  assert.equal(desk.writerCalls.length, 2);
  assert.equal(desk.bridgeCalls.length, 0);
  assert.equal(desk.saved.length, 0);
  assert.equal(desk.usageLog.length, 1);
  assert.equal(desk.usageLog[0].costUSD, 0.03);
  assert.equal(desk.usageLog[0].metadata.refused, 'writer refusal during cut-to-fit');
});

test('scene context is Seed write-only; formatting, other engines and wordless pieces keep their contract', async () => {
  for (const request of [{ engine: 'seed', mode: 'format' }, { engine: 'scenema', mode: 'write' }, { engine: 'lyria', mode: 'format' }, { engine: 'yue2', mode: 'format' }]) {
    assert.equal(await writing.musicWritingPrompt('Existing contract.', request, async () => { throw new Error('No persona read expected.'); }), 'Existing contract.');
  }
  const speech = booth([`${GIRL_XML}\n${GIRL_READBACK}`]);
  assert.equal((await speech.write({ voice_description: GIRL })).script, GIRL_XML);
  assert.doesNotMatch(speech.writerCalls[0].messages[0].content, /SEED SCENE CONTEXT/);
  const silence = '[Setting: An empty field.]\n[Soft wind, distant birds; no speech or music.]';
  const seed = booth([silence]);
  assert.equal((await seed.write({ engine: 'seed', text: 'Only wind and birds, no speech or music.' })).script, silence);
});

test('Sol writes and formats speech with the chosen thought, without unsupported sampling controls', async () => {
  for (const mode of ['write', 'format']) {
    for (const thinkMode of ['auto', 'low', 'medium', 'high']) {
      const desk = booth([`${GIRL_XML}\n${GIRL_READBACK}`]);
      const result = await desk.write({ mode, thinkMode, voice_description: GIRL });
      const sent = desk.writerCalls[0];
      assert.equal(sent.model, 'anthropic/claude-opus-5.5');
      assert.equal(Object.hasOwn(sent, 'temperature'), false);
      assert.equal(Object.hasOwn(sent, 'top_p'), false);
      assert.equal(sent.max_tokens, thinkMode === 'high' ? 65536 : 16384);
      if (thinkMode === 'auto') {
        /* Oct 27 2026: a Claude writer gets no effort from the gateway, so Auto sends Medium. */
        assert.equal(sent.reasoning.effort, 'medium');
        assert.equal(sent.kade_think_max_effort, undefined);
      } else {
        assert.equal(sent.reasoning.effort, thinkMode);
        assert.equal(sent.reasoning.exclude, true);
        assert.equal(sent.kade_think_max_effort, undefined);
      }
      assert.equal(result.performance, 'The thunder went boom and I hid under the table with my bunny!');
    }
  }
});

test('song length stays in the brief while all four thought modes use resumable jobs', async () => {
  for (const thinkMode of ['auto', 'low', 'medium', 'high']) {
    const desk = booth(['A four-minute instrumental with a quiet ending.\nREADBACK: A full instrumental.']);
    const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A four-minute instrumental with a quiet ending.', instrumental: true, thinkMode, notify: false });
    assert.equal(start.status, 202);
    const id = start.result.job;
    let polled;
    for (let i = 0; i < 10; i++) {
      await new Promise(setImmediate);
      polled = await desk.request('get/script/job/:id', {}, { id });
      if (polled.result.state !== 'working') break;
    }
    assert.equal(polled.status, 200);
    assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
    assert.match(desk.writerCalls[0].messages[1].content, /four-minute instrumental/);
    assert.equal(desk.writerCalls[0].model, 'anthropic/claude-opus-5.5');
    assert.equal(desk.writerCalls[0].reasoning?.effort, thinkMode === 'auto' ? 'medium' : thinkMode);
    assert.equal(desk.writerCalls[0].stream, true, 'all lyric thought levels use streaming transport');
    assert.equal(desk.writerCalls[0].stream_options.include_usage, true);
    assert.match(polled.result.result.script, /four-minute instrumental/);
    assert.equal((await desk.request('get/script/job/:id', {}, { id }, 'other-owner')).status, 404);
  }
});

/* Oct 27 2026, her report: "it works for like fifteen minutes and ends up with nothing at the end,
 * no matter what setting it's on." Each Think setting is now a time to think; the gateway cuts the
 * thought there and the writer writes from its own notes. */
test('each Think setting sends its time to think as the gateway think deadline', async () => {
  const seconds = { auto: 210, low: 90, medium: 210, high: 330 };
  for (const [thinkMode, expected] of Object.entries(seconds)) {
    assert.equal(writing.BOOTH_THINK_SECONDS[thinkMode], expected);
    const desk = booth(['A four-minute instrumental with a quiet ending.\nREADBACK: A full instrumental.']);
    const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A four-minute instrumental with a quiet ending.', instrumental: true, thinkMode, notify: false });
    let polled;
    for (let i = 0; i < 10; i++) {
      await new Promise(setImmediate);
      polled = await desk.request('get/script/job/:id', {}, { id: start.result.job });
      if (polled.result.state !== 'working') break;
    }
    assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
    assert.equal(desk.writerCalls[0].kade_think_deadline_ms, expected * 1000, `${thinkMode} thinks ${expected} s, then writes`);
  }
  /* The phone's quick lane keeps 90 s of its 112 s for the words; a short call still thinks 15 s. */
  const quick = booth([`${GIRL_XML}\n${GIRL_READBACK}`]);
  await quick.write({ voice_description: GIRL });
  const budget = quick.writerOptions[0].timeout;
  assert.equal(quick.writerCalls[0].kade_think_deadline_ms, Math.max(15000, Math.min(90000, budget - 90000)));
  /* The kill switch sends no mark at all: the thought runs as long as it did before. */
  const off = booth(['A four-minute instrumental with a quiet ending.\nREADBACK: A full instrumental.'], { KADE_THINK_DEADLINE: '0' });
  const job = await off.request('post/script', { engine: 'lyria', mode: 'write', text: 'A four-minute instrumental with a quiet ending.', instrumental: true, thinkMode: 'high', notify: false });
  for (let i = 0; i < 10 && off.writerCalls.length === 0; i++) await new Promise(setImmediate);
  assert.equal(job.status, 202);
  assert.equal(Object.hasOwn(off.writerCalls[0], 'kade_think_deadline_ms'), false);
});

test('legacy background and deepWrite retain medium; a new explicit choice overrides delivery', () => {
  const base = { engine: 'lyria', mode: 'write' };
  assert.equal(writing.musicWritingSettings(base).reasoning.effort, 'low');
  for (const legacy of [{ background: true }, { deepWrite: true }, { deep: true }]) {
    assert.equal(writing.musicWritingSettings({ ...base, ...legacy }).reasoning.effort, 'medium');
    assert.equal(writing.musicWritingBackground({ ...base, ...legacy }), true);
    assert.equal(writing.musicWritingSettings({ ...base, ...legacy, thinkMode: 'low' }).reasoning.effort, 'low');
    /* Oct 27 2026: the gateway picks no effort for a Claude writer, so Auto asks for Medium itself. */
    assert.equal(writing.musicWritingSettings({ ...base, ...legacy, thinkMode: 'auto' }).reasoning.effort, 'medium');
    assert.equal(writing.musicWritingSettings({ ...base, ...legacy, thinkMode: 'auto' }).kade_think_max_effort, undefined);
  }
  assert.equal(writing.musicWritingBackground({ engine: 'seed', mode: 'write', thinkMode: 'medium' }), false);
  assert.equal(writing.musicWritingBackground({ engine: 'lyria', mode: 'format', thinkMode: 'medium' }), false);
});

test('unsupported effort is rejected before the writing desk is charged', async () => {
  const desk = booth();
  for (const route of ['post/script', 'post/idea']) {
    const result = await desk.request(route, { engine: 'lyria', mode: 'write', text: 'A song.', thinkMode: 'xhigh' });
    assert.equal(result.status, 400);
    assert.match(result.result.error, /Auto, Low, Medium or High/);
  }
  assert.equal(desk.writerCalls.length, 0);
});

test('the writer supplies separate title metadata without changing a manual title or legacy draft', async () => {
  const titles = loadTs(path.join(__dirname, '../../../packages/api/src/music/title.ts'));
  const song = 'Warm folk, guitar and a playful alto.\n\nLyrics:\n[Verse 1]\nKite climbs over the barn\nREADBACK: A kite escapes.';
  for (const header of ['TITLE: Ribbon Thief', '**Title:** “Ribbon Thief”', 'Song Title: Ribbon Thief']) {
    const parsed = titles.splitLyricTitle(header + '\n' + song);
    assert.equal(parsed.title, 'Ribbon Thief');
    assert.equal(parsed.script, song);
  }
  assert.equal(titles.splitLyricTitle(song).title, undefined);
  assert.equal(titles.splitLyricTitle(song).script, song);
  assert.equal(titles.splitLyricTitle('TITLE: Untitled\n' + song).title, undefined);
  assert.equal(titles.splitLyricTitle('Warm folk.\nLyrics:\nTitle: a line I wrote').script, 'Warm folk.\nLyrics:\nTitle: a line I wrote');
  for (const title of ['', 'My title']) {
    const desk = booth(['TITLE: Ribbon Thief\n' + song], { KADE_LYRIC_REPEATS: '0' });
    const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A short kite jingle.', title, thinkMode: 'high', notify: false });
    let polled;
    for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
    assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
    assert.equal(polled.result.result.title, title || 'Ribbon Thief');
    assert.doesNotMatch(polled.result.result.script, /TITLE:|Ribbon Thief/);
    assert.match(polled.result.result.script, /Kite climbs/);
    assert.equal(desk.writerCalls[0].reasoning.effort, 'high');
    assert.equal(desk.writerCalls[0].kade_think_max_effort, undefined);
    assert.equal(desk.writerCalls[0].max_tokens, 65536);
  }
  const prompt = await writing.musicWritingPrompt('Engine format.', { engine: 'lyria', mode: 'write' }, async () => ({ instructions: 'Lyric persona.' }));
  assert.match(prompt, /TITLE:.*specific, original song title/);
  assert.match(prompt, /metadata, never a sung line/);
  const chosen = await writing.musicWritingPrompt('Engine format.', { engine: 'lyria', mode: 'write', title: 'My title' }, async () => ({ instructions: 'Lyric persona.' }));
  assert.match(chosen, /chosen title, exactly: "My title"/);
  const yue = await writing.musicWritingPrompt('No headings other than Lyrics:; an instrumental is only a direction.', { engine: 'yue2', mode: 'write' }, async () => ({ instructions: 'Lyric persona.' }));
  assert.ok(yue.indexOf('No headings other than Lyrics:') < yue.indexOf('SOUND BOOTH DELIVERY CONTRACT'));
  assert.match(yue, /TITLE: metadata line is an exception/);
});

test('missing or generic title metadata falls back to sung words, never the music direction', async () => {
  const titles = loadTs(path.join(__dirname, '../../../packages/api/src/music/title.ts'));
  const chorus = 'Warm folk with handclaps.\nLyrics:\n[Verse 1]\nA kite climbs over the barn\n[Chorus]\nRibbon thief, bring back my sky!\nREADBACK: A playful kite jingle.';
  assert.equal(titles.lyricTitleFromSong(chorus), 'Ribbon thief, bring back my sky');
  const buildup = 'Warm folk.\nLyrics:\n[Verse - chorus setup]\nThe barn is empty\n[Pre-Chorus]\nA bigger sky awaits\n[Post-Chorus]\nUp through the clouds\n[Final Chorus]\nRibbon thief, bring back my sky!\nREADBACK: A playful kite jingle.';
  assert.equal(titles.lyricTitleFromSong(buildup), 'Ribbon thief, bring back my sky');
  assert.equal(titles.lyricTitleFromSong('Warm folk.\nLyrics:\n[Verse 1]\nA red kite clears the barn.\nREADBACK: Descriptive prose.'), 'A red kite clears the barn');
  assert.equal(titles.lyricTitleFromSong('Warm folk instrumental.'), undefined);
  assert.equal(titles.lyricTitleFromSong('Warm folk.\nLyrics:\n[Verse 1]\n\nREADBACK: Descriptive prose.'), undefined);
  for (const prefix of ['', 'TITLE: Untitled\n']) {
    const draft = prefix + buildup;
    const desk = booth([draft, draft], { KADE_LYRIC_REPEATS: '0' });
    const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A short kite jingle.', thinkMode: 'low', notify: false });
    let polled;
    for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
    assert.equal(polled.result.state, 'done');
    assert.equal(polled.result.result.title, 'Ribbon thief, bring back my sky');
    assert.equal(desk.writerCalls.length, 2, 'only the existing draft and producer revision; fallback has no separate title inference');
  }
});

test('Oct 16: the producer audit rides with thinking off, and a background draft leaves it a reserve', async () => {
  const draft = 'Warm folk.\nLyrics:\n[Verse 1]\nThe barn is empty\n[Chorus]\nRibbon thief, bring back my sky!\nREADBACK: A playful kite jingle.';
  const run = async (thinkMode, env = {}) => {
    const desk = booth([draft, draft], { KADE_LYRIC_REPEATS: '0', ...env });
    const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A short kite jingle.', thinkMode, notify: false });
    let polled;
    for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
    assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
    assert.equal(desk.writerCalls.length, 2, 'the draft and the audit');
    return desk;
  };
  for (const thinkMode of ['auto', 'low', 'high']) {
    const desk = await run(thinkMode);
    const [draftCall, audit] = desk.writerCalls;
    assert.equal(draftCall.reasoning?.effort, thinkMode === 'auto' ? 'medium' : thinkMode, 'the first draft keeps its chosen thought (Auto is Medium for a Claude writer)');
    /* Oct 27 2026: Claude cannot switch thinking off on its zero-retention hosts, so a Claude writer edits at low. */
    assert.equal(audit.reasoning.enabled, true);
    assert.equal(audit.reasoning.effort, 'low');
    assert.equal(Object.hasOwn(audit, 'kade_think_deadline_ms'), false, 'an edit pass never carries a think deadline');
    assert.equal(Object.hasOwn(audit, 'kade_think_max_effort'), false, 'auto mode does not hand the audit back to the think router');
    assert.equal(audit.stream, true);
    assert.equal(desk.writerOptions[0].timeout, 630000, 'the 720 s background budget keeps 90 s back for the audit');
    assert.ok(desk.writerOptions[1].timeout >= 45000 && desk.writerOptions[1].timeout <= 225000);
  }
  const whole = await run('low', { KADE_LYRIC_AUDIT_RESERVE_MS: '0' });
  assert.equal(whole.writerOptions[0].timeout, 720000, 'KADE_LYRIC_AUDIT_RESERVE_MS=0 gives the draft the whole budget');
});

test('Oct 16: a streamed writer cancelled by its time limit says the writer ran out of time', async () => {
  const cancel = Object.assign(new Error('canceled'), { name: 'CanceledError', code: 'ERR_CANCELED' });
  const desk = booth([cancel]);
  const { status, result } = await desk.request('post/script', { engine: 'seed', mode: 'write', text: KITTEN_BRIEF });
  assert.equal(status, 500);
  assert.match(result.error, /The writer ran out of time on that one/);
  assert.ok(desk.warnings.some((w) => /writer timed out after 112000ms \(canceled\) code=ECONNABORTED/.test(w)), desk.warnings.join('\n'));
  const other = booth([Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })]);
  const failed = await other.request('post/script', { engine: 'seed', mode: 'write', text: KITTEN_BRIEF });
  assert.match(failed.result.error, /The script desk had trouble/, 'a non-timeout failure keeps its own message');
});

test('a song that reaches the output ceiling is reported rather than returned as a complete draft', async () => {
  const desk = booth([{ text: 'TITLE: Ribbon Thief\nWarm folk.\nLyrics:\n[Verse 1]\nAn unfinished', finishReason: 'length' }]);
  const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A kite song.', thinkMode: 'high', notify: false });
  let polled;
  for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
  assert.equal(polled.result.state, 'failed');
  assert.match(polled.result.error, /output limit.*no audio/);
  assert.equal(desk.writerCalls.length, 1);
});

/* Oct 27 2026: an empty draft at its limit (the thought ran out and the gateway's rescue did not
 * land) gets one plain write with thinking off; she is never told to lower Think for a draft that
 * came back with no words. */
test('an empty draft at its limit gets one plain write with thinking off, and an honest message if that fails too', async () => {
  const song = 'A four-minute instrumental with a quiet ending.\nREADBACK: A full instrumental.';
  const desk = booth([{ text: '', finishReason: 'length' }, song]);
  const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A four-minute instrumental with a quiet ending.', instrumental: true, thinkMode: 'high', notify: false });
  let polled;
  for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
  assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
  assert.equal(desk.writerCalls.length, 2);
  assert.deepEqual({ ...desk.writerCalls[1].reasoning }, { enabled: true, effort: 'low', exclude: true }, 'a Claude writer cannot switch thinking off, so the plain write thinks low');
  assert.equal(Object.hasOwn(desk.writerCalls[1], 'kade_think_deadline_ms'), false);
  assert.match(polled.result.result.script, /four-minute instrumental/);

  const twice = booth([{ text: '', finishReason: 'length' }, { text: '', finishReason: 'length' }]);
  const again = await twice.request('post/script', { engine: 'lyria', mode: 'write', text: 'A kite song.', instrumental: true, thinkMode: 'high', notify: false });
  for (let i = 0; i < 10; i++) { await new Promise(setImmediate); polled = await twice.request('get/script/job/:id', {}, { id: again.result.job }); if (polled.result.state !== 'working') break; }
  assert.equal(polled.result.state, 'failed');
  assert.match(polled.result.error, /could not get the song written this time/);
  assert.doesNotMatch(polled.result.error, /lower Think/);
  assert.equal(twice.writerCalls.length, 2, 'one plain write, never a loop');
});

/* Oct 27 2026: Claude refuses thinking off on Amazon Bedrock (its zero-retention host), so its edit
 * passes think low; every other writer keeps the Oct 16 thinking-off edit passes. */
test('edit passes think low only for a writer that cannot switch thinking off', () => {
  const { editPassReasoning } = booth().internals;
  assert.equal(JSON.stringify(editPassReasoning('anthropic/claude-opus-5.5')), JSON.stringify({ enabled: true, effort: 'low', exclude: true }));
  assert.equal(JSON.stringify(editPassReasoning('xiaomi/mimo-v2.6-pro')), JSON.stringify({ enabled: false, effort: 'none' }));
  assert.equal(JSON.stringify(editPassReasoning('openai/gpt-6.1-sol')), JSON.stringify({ enabled: false, effort: 'none' }));
});

/* Oct 27 2026: two of eight real drafts kept thinking out loud inside the song (300 and 571 "sung"
 * lines). The gateway now writes from a plan; the desk also refuses to hand her the working. */
test('a draft that shows its working gets one plain write, and real lyric lines are never taken for working', async () => {
  const { draftWorkingLines } = booth().internals;
  assert.equal(draftWorkingLines('[Verse 1]\nWait, don\'t go\nLet me go\nHold on to me\n[Chorus]\nLet me in (let me in)\n(hmm)'), 0);
  assert.equal(draftWorkingLines('[Verse 1]\nThe tap runs brown\nWait, that\'s a weekday. Let me fix: the tap runs brown by morning\nHmm, I need to fix that. Let me redo the verse cleanly.'), 2);
  assert.equal(draftWorkingLines('[Verse 1]\nOne\n[Chorus]\nTwo\n[Verse 1]\nOne again'), 1, 'a second [Verse 1] is a second draft');
  assert.equal(draftWorkingLines('1: We filed with the city\n2: He answered by evening ✓'), 2);
  const working = 'TITLE: Rent\nPunk rock, fast.\nLyrics:\n[Verse 1]\nThe tap runs brown\nWait, that\'s a weekday. Let me fix: by morning\nHmm, I need to fix that. Let me redo the verse.\n[Verse 1]\nThe tap runs brown again\nREADBACK: A punk song.';
  const clean = 'TITLE: Rent\nPunk rock, fast.\nLyrics:\n[Verse 1]\nThe tap runs brown all summer long\n[Chorus]\nNothing gets fixed but the rent\nREADBACK: A punk song.';
  const desk = booth([working, ...Array(8).fill(clean)]);
  const start = await desk.request('post/script', { engine: 'lyria', mode: 'write', text: 'A punk song about a landlord.', thinkMode: 'medium', notify: false });
  let polled;
  for (let i = 0; i < 20; i++) { await new Promise(setImmediate); polled = await desk.request('get/script/job/:id', {}, { id: start.result.job }); if (polled.result.state !== 'working') break; }
  assert.equal(polled.result.state, 'done', JSON.stringify(polled.result));
  assert.deepEqual({ ...desk.writerCalls[1].reasoning }, { enabled: true, effort: 'low', exclude: true }, 'the second call is the plain write (low: a Claude writer cannot switch thinking off)');
  assert.doesNotMatch(polled.result.result.script + '\n' + (polled.result.result.lyrics || ''), /Let me fix|Hmm, I need/);
  assert.ok(desk.warnings.some((w) => /draft shows its working/.test(w)), desk.warnings.join('\n'));
});

test('the song idea helper uses Sol and respects the same selected thought', async () => {
  for (const thinkMode of ['auto', 'low', 'medium', 'high']) {
    const idea = 'Meter Hearing: Deadpan western swing follows an apologetic driver addressing a broken meter as a judge; after its repaired coin slot accepts his payment, he treats the receipt as a full pardon.';
    const desk = booth([idea]);
    const result = await desk.request('post/idea', { thinkMode });
    assert.equal(result.status, 200, JSON.stringify({ result: result.result, warnings: desk.warnings }));
    assert.equal(result.result.idea, idea);
    const sent = desk.writerCalls[0];
    assert.equal(sent.model, 'anthropic/claude-opus-5.5');
    assert.equal(Object.hasOwn(sent, 'temperature'), false);
    assert.equal(Object.hasOwn(sent, 'top_p'), false);
    assert.equal(sent.reasoning?.effort, thinkMode === 'auto' ? 'medium' : thinkMode);
  }
});

test('a chosen voice is a fixed choice: written for, kept in voice=, and out of the script box', async () => {
  const desk = booth([`${GIRL_XML}\n${GIRL_READBACK}`]);
  const out = await desk.write({ voice_description: GIRL });
  const user = desk.writerCalls[0].messages[1].content;
  assert.match(user, /THE VOICE IS CHOSEN: A cheerful little girl/);
  assert.doesNotMatch(user, /WHO IS SPEAKING|VOICE SEX/, 'neither screen has a sex setting for AuK, so no default "female" is pushed on the writer');
  assert.match(desk.writerCalls[0].messages[0].content, /THE VOICE IS CHOSEN, put that description in voice= exactly as given/);
  assert.equal(voiceOf(out.script), GIRL);
  assert.equal(out.voice_description, GIRL);
  assert.equal(out.performance, 'The thunder went boom and I hid under the table with my bunny!');
  assert.equal(out.screenplay, out.performance, 'with her voice in its box, iPhone 2.2.2 gets no VOICE: line either');
  assert.equal(out.problem, null);
  assert.equal(desk.writerCalls.length, 1);
});

test('the Oct 1 shape: a grown woman written for a little girl is asked for once more, naming the mismatch', async () => {
  const desk = booth([`${WOMAN_XML}\n${WOMAN_READBACK}`, `${GIRL_XML}\n${GIRL_READBACK}`]);
  const out = await desk.write({ voice_description: GIRL });
  assert.equal(desk.writerCalls.length, 2);
  assert.match(desk.writerCalls[1].messages[1].content, /YOUR LAST DRAFT WAS WRITTEN FOR A WOMAN, but the voice is chosen and cannot change: A cheerful little girl/);
  assert.equal(voiceOf(out.script), GIRL);
  assert.match(out.readback, /^A little girl about five/);
  assert.ok(out.repairs.includes('wrote it again for the voice you chose'));
  assert.equal(out.problem, null);
  assert.equal(out.note, null);
});

test('a draft still written for someone else is said out loud on both writing paths, and the voice stays hers', async () => {
  const desk = booth([`${WOMAN_XML}\n${WOMAN_READBACK}`, `${WOMAN_XML}\n${WOMAN_READBACK}`]);
  const out = await desk.write({ voice_description: GIRL });
  const warning = 'The writer wrote this for a woman, not the voice you chose. Ask for the script again, or change the voice, before you generate.';
  assert.equal(out.problem, warning, '"Turn my words into a script" says problem');
  assert.equal(out.note, warning, '"Help write this" says note');
  assert.equal(voiceOf(out.script), GIRL);
  const off = booth([`${WOMAN_XML}\n${WOMAN_READBACK}`], { KADE_AUK_VOICE_RETRY: '0' });
  const once = await off.write({ voice_description: GIRL });
  assert.equal(off.writerCalls.length, 1, 'the kill switch skips the second ask');
  assert.equal(once.problem, warning);
});

test('with no voice chosen, the writer picks one and it comes back as the voice, not as script text', async () => {
  const cowboy = 'An old cowboy, gravelly and slow, telling it by a campfire.';
  const desk = booth([`<speak voice="${cowboy}" gender="male">\nMy first horse was a roan mare named Dusty.\n</speak>\nREADBACK: An old cowboy tells about his first horse. About five seconds.`]);
  const out = await desk.write({ text: 'An old cowboy and his first horse.' });
  assert.match(desk.writerCalls[0].messages[1].content, /THE VOICE IS NOT CHOSEN YET/);
  assert.doesNotMatch(desk.writerCalls[0].messages[1].content, /VOICE SEX: female/);
  assert.equal(out.voice_description, cowboy);
  assert.equal(out.performance, 'My first horse was a roan mare named Dusty.');
  assert.match(out.screenplay, /^VOICE: An old cowboy/, 'iPhone 2.2.2 carries the writer\'s voice to its render this way');
});

test('both screens render the same voice and the same words from what the desk handed back', async () => {
  const cowboy = 'An old cowboy, gravelly and slow.';
  const reply = `<speak voice="${cowboy}" gender="male">\n<action>remembering</action>\nMy first horse was a roan mare named "Dusty" & she was wild.\n</speak>\nREADBACK: An old cowboy remembers his first horse.`;
  const out = await booth([reply]).write({ text: 'An old cowboy and his first horse.' });
  /* iPhone 2.2.2: its voice box is empty, it sends the screenplay as the script. */
  const phone = booth();
  await phone.render({ script: out.screenplay });
  /* This page: the voice went into Describe a new voice, the script box holds the performance. */
  const web = booth();
  await web.render({ script: out.performance, voice_description: out.voice_description });
  for (const wire of [phone.bridgeCalls[0], web.bridgeCalls[0]]) {
    assert.equal(voiceOf(wire.prompt), cowboy);
    assert.equal(spoken(wire.prompt), spoken(out.script));
    assert.match(wire.prompt, /<action>remembering<\/action>/);
  }
  /* And with a voice she chose: the phone's screenplay has no header, her box goes with it. */
  const chosen = await booth([`${GIRL_XML}\n${GIRL_READBACK}`]).write({ voice_description: GIRL });
  const phoneChosen = booth();
  await phoneChosen.render({ script: chosen.screenplay, voice_description: GIRL });
  assert.equal(voiceOf(phoneChosen.bridgeCalls[0].prompt), GIRL);
  assert.equal(spoken(phoneChosen.bridgeCalls[0].prompt), spoken(chosen.script));
});

test('a reply in the screenplay format is compiled, never wrapped: headers and [cues] are not spoken (Oct 1 Codex find)', async () => {
  const desk = booth(['VOICE: A crisp adult narrator.\nSEX: male\n\nHello. [pause briefly] Please come in.\n(warmly)\nSit down.\nREADBACK: A short greeting.']);
  const out = await desk.write();
  assert.equal(out.problem, null);
  assert.equal(voiceOf(out.script), 'A crisp adult narrator.');
  assert.equal(spoken(out.script), 'Hello. Please come in. Sit down.');
  assert.match(out.script, /<action>pause briefly<\/action>[\s\S]*<action>warmly<\/action>/);
  assert.doesNotMatch(out.performance, /VOICE:|SEX:/);
  assert.equal(out.voice_description, 'A crisp adult narrator.');
  assert.equal(out.readback, 'A short greeting.');
});

test('the desk and /render read one format one way: what the desk says is spoken is what the render speaks', async () => {
  const replies = [
    'Welcome (yes, you). Read the label [A] twice.\nREADBACK: A welcome.',
    '%%%gently%%% Stay a while.\n[smiling]\nThe kettle is on.\nREADBACK: An invitation.',
    '<action>softly</action>\nHello there.\nREADBACK: A hello.',
    'SPEAKER: A tired nurse at the end of a shift.\nWHERE: a hospital break room\n\nOne more hour. ((a door closes)) Then home.\nREADBACK: A nurse, tired.',
    '<speak voice="A calm voice." gender="female" pace="1.2">Read the label [laughing] twice. <emphasis>Then</emphasis> say <break time="1s"/> the end &amp; go.<!-- a note --></speak>\nHope this helps!\nREADBACK: A label.',
  ];
  for (const reply of replies) {
    const out = await booth([reply]).write();
    const phone = booth();
    await phone.render({ script: out.screenplay });
    const flat = (s) => s.replace(/\s+/g, ' ');
    assert.equal(flat(phone.bridgeCalls[0].prompt), flat(out.script), 'the XML handed back is the XML the render sends, line breaks aside');
    assert.equal(spoken(phone.bridgeCalls[0].prompt), spoken(out.script), reply);
    assert.doesNotMatch(spoken(out.script), /%%%|SPEAKER:|WHERE:|\[|<|emphasis|break|note|Hope this helps|pace/, reply);
  }
  const marked = await booth([replies.at(-1)]).write();
  assert.equal(spoken(marked.script), 'Read the label twice. Then say the end & go.');
  assert.ok(marked.repairs.includes('took out markup the engine would have read aloud'));
});

test('a voice line the writer left inside the XML body moves into the tag instead of being performed', async () => {
  const out = await booth(['<speak voice="A calm man." gender="male">\nVOICE: A calm man.\nSEX: male\n\nGood evening.\n</speak>\nREADBACK: A calm man says good evening.']).write();
  assert.equal(spoken(out.script), 'Good evening.');
  assert.ok(out.repairs.includes('moved a voice line out of the spoken words'));
  const typed = booth();
  await typed.render({ script: '<speak voice="A calm man." gender="male">\nVOICE: A calm man.\nGood evening.\n</speak>' });
  assert.equal(spoken(typed.bridgeCalls[0].prompt), 'Good evening.');
});

test('mood and reference lines agree with the AuK worker; Seed keeps its own', async () => {
  const xml = `${GIRL_XML}\n${GIRL_READBACK}`;
  const plain = booth([xml]);
  await plain.write({ voice_description: GIRL, mood: 'tender' });
  const user = plain.writerCalls[0].messages[1].content;
  assert.match(user, /Give it once, as one short <action> direction before the first spoken word/);
  assert.doesNotMatch(user, /Work this into the directions/);
  const cloned = booth([xml]);
  await cloned.write({ voice_description: GIRL, mood: 'tender', reference_voice_url: 'https://example.invalid/clip.wav' });
  const clonedUser = cloned.writerCalls[0].messages[1].content;
  assert.match(clonedUser, /The imported recording sets the delivery, so let the words suit this mood and add no directions/);
  assert.match(clonedUser, /the clip supplies the voice, accent and delivery/);
  const format = booth([xml]);
  await format.write({ mode: 'format', text: 'Hello there, little one.' });
  assert.doesNotMatch(format.writerCalls[0].messages[0].content, /structural tags BETWEEN/);
  assert.match(format.writerCalls[0].messages[0].content, /Do not add directions, speaker names, sound effects or pauses of your own/);
  const seedScript = '[Setting: A quiet room.]\nAvery (calm adult) says: "Hello."';
  const seed = booth([`${seedScript}\nREADBACK: A short scene.`]);
  const seedOut = await seed.write({ engine: 'seed', mood: 'tender' });
  assert.equal(seedOut.script, seedScript);
  assert.equal(seedOut.screenplay, seedScript);
  assert.equal(seedOut.performance, undefined);
  assert.equal(seedOut.voice_description, undefined);
  assert.match(seed.writerCalls[0].messages[1].content, /VOICE SEX: female/);
  assert.match(seed.writerCalls[0].messages[1].content, /Work this into the directions/);
});

test('Describe a new voice still wins at render, and now says so when the script named someone else', async () => {
  const old = booth();
  await old.render({ script: WOMAN_XML, voice_description: GIRL });
  assert.equal(voiceOf(old.bridgeCalls[0].prompt), GIRL);
  const said = 'The voice in Describe a new voice was used. The voice written in the script was not.';
  const quiet = booth();
  const same = await quiet.render({ script: GIRL_XML, voice_description: GIRL });
  assert.ok(!String(same.estimate.spoken).includes(said));
  const loud = booth();
  const differs = await loud.render({ script: WOMAN_XML, voice_description: GIRL });
  assert.ok(String(differs.estimate.spoken).includes(said), differs.estimate.spoken);
  const cloned = booth();
  const withClip = await cloned.render({ script: WOMAN_XML, voice_description: GIRL, reference_voice_url: 'https://example.invalid/clip.wav' });
  assert.ok(!String(withClip.estimate.spoken).includes(said), 'a reference sets the voice by itself');
});

test('an AuK edit is saved and shown as an edit, never as a script to hear', async () => {
  const instruction = 'Make the delivery cheerful. Preserve the words.';
  const desk = booth();
  await desk.render({ auk_task: 'edit', instruction, reference_voice_url: 'https://example.invalid/recordings/audios/offline-owner/take.wav', readback: 'Whatever the screen showed.' });
  assert.equal(desk.bridgeCalls[0].auk_task, 'edit');
  assert.equal(desk.bridgeCalls[0].instruction, instruction);
  assert.equal(desk.saved.at(-1).readback, `Your imported recording, edited: ${instruction}`);
  const { projectView } = desk.internals;
  const before = projectView({ _id: 'p1', engine: 'scenema', script: instruction, readback: instruction, options: { auk_task: 'edit', instruction } });
  assert.equal(before.screenplay, '', 'iPhone 2.2.2 puts screenplay in the script box; the instruction stays in Edit instructions');
  assert.equal(before.performance, '');
  assert.equal(before.readback, `Your imported recording, edited: ${instruction}`);
  assert.equal(before.why, 'AuK — an edit of an imported recording');
  /* A speech take on the same project does not carry the edit's description forward. */
  const speech = booth();
  await speech.render({ script: GIRL_XML, readback: `Your imported recording, edited: ${instruction}` });
  assert.equal(speech.saved.at(-1).readback, '');
});

test('a saved speech project opens with the voice in its own place', async () => {
  const { projectView } = booth().internals;
  const boxed = projectView({ _id: 'p2', engine: 'scenema', script: GIRL_XML, options: { voice_description: GIRL } });
  assert.doesNotMatch(boxed.screenplay, /VOICE:/);
  assert.equal(boxed.performance, 'The thunder went boom and I hid under the table with my bunny!');
  assert.equal(boxed.voice_description, GIRL);
  const writers = projectView({ _id: 'p3', engine: 'scenema', script: WOMAN_XML, options: {} });
  assert.match(writers.screenplay, /^VOICE: A woman in her early thirties/, 'the only place this project keeps its voice, for iPhone 2.2.2');
  assert.doesNotMatch(writers.performance, /VOICE:/);
  assert.equal(writers.voice_description, 'A woman in her early thirties, hushed and intimate.');
  const lyria = projectView({ _id: 'p4', engine: 'lyria', script: 'A brief.', options: {} });
  assert.equal(lyria.performance, undefined);
});

test('previews keep a child voice out of the spoken words (carried over from the Oct 1 Codex work)', async () => {
  const empty = booth();
  const result = await empty.render({ preview: true, script: `<speak voice="${GIRL}" gender="female"></speak>`, voice_description: GIRL });
  const wire = empty.bridgeCalls[0];
  assert.equal(voiceOf(wire.prompt), GIRL);
  assert.equal(wire.mode, 'voice_design');
  assert.doesNotMatch(result.estimate.spoken, /little girl|<speak|VOICE:/);
  const shaped = booth();
  const r2 = await shaped.render({ preview: true, script: `VOICE: ${GIRL}\nSEX: female\n\n[gentle]\nHello, everyone. Welcome to the show.` });
  assert.equal(voiceOf(shaped.bridgeCalls[0].prompt), GIRL);
  assert.equal(r2.estimate.sampleText, 'Hello, everyone. Welcome to the show.');
  const cloned = booth();
  await cloned.render({ preview: true, script: '<speak voice="A youthful voice." gender="female">Hello.</speak>', reference_voice_url: 'https://example.invalid/ref.wav' });
  assert.equal(cloned.bridgeCalls[0].mode, undefined);
  assert.equal(cloned.bridgeCalls[0].reference_voice_url, 'https://example.invalid/ref.wav');
});

test('who a voice is: only a plain contradiction counts', () => {
  const { voicesDisagree, voiceTraits, speakerClause } = screenplay;
  assert.equal(voicesDisagree(GIRL, 'A woman in her early thirties, hushed.'), 'a woman');
  assert.equal(voicesDisagree('A gravelly old man in his seventies.', 'A bright young woman.'), 'a woman');
  assert.equal(voicesDisagree(GIRL, 'A grown-up narrator.'), 'a grown-up');
  assert.equal(voicesDisagree('A deep male voice.', 'A soft female voice.'), 'a female voice');
  assert.equal(voicesDisagree(GIRL, speakerClause('A little girl tells how she and her mom found a kitten.')), null, 'her mom is not the speaker');
  assert.equal(speakerClause('In hushed tones, a woman in her thirties recounts the night of the storm.'), 'In hushed tones, a woman in her thirties');
  assert.equal(voicesDisagree('A warm grandmother.', speakerClause('A bedtime story about a little boy and his puppy, told warmly.')), null, 'a character in the story is not the voice');
  assert.equal(voicesDisagree('A warm grandmother.', speakerClause('A grandmother tells a story about a little boy and his puppy.')), null);
  assert.equal(voicesDisagree('A woman remembering her childhood.', 'A woman in her forties.'), null, 'childhood is not a child');
  assert.equal(voicesDisagree('A sassy girl from Atlanta.', 'A woman with a quick laugh.'), null, 'a bare "girl" says nothing about age');
  assert.deepEqual(voiceTraits('About one minute of a cheerful voice.'), { age: null, sex: null }, 'one minute is not an age');
  assert.deepEqual(voiceTraits('A shy boy, around seven, soft-spoken.'), { age: 'child', sex: 'male' });
});

/** The page's main script as served, and `cut(name)` to lift one of its functions out whole. */
function pageScript() {
  const context = {
    module: { exports: {} },
    require: (name) => (name === './kadePages' ? { SHARED_HEAD: '<meta charset="utf-8">' } : require(path.join(__dirname, name))),
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'kadeSoundBoothPage.js'), 'utf8'), context);
  const html = context.module.exports.soundBoothHtml;
  const main = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('function takeDeskVoice('));
  assert.ok(main, 'takeDeskVoice is on the page');
  const cut = (name) => {
    const at = main.indexOf('function ' + name + '(');
    assert.ok(at >= 0, name + ' is on the page');
    const start = main.slice(at - 6, at) === 'async ' ? at - 6 : at;
    let depth = 0;
    for (let i = main.indexOf('{', at); i < main.length; i++) {
      if (main[i] === '{') depth++;
      else if (main[i] === '}' && --depth === 0) return main.slice(start, i + 1);
    }
    throw new Error('unbalanced ' + name);
  };
  return { main, cut };
}

test('the page puts the performance in the script box and the voice in its own box', () => {
  const { cut } = pageScript();
  const make = new Function('state', 'renderSettings', 'writingUndo',
    `${['deskScript', 'deskVoiceUntouched', 'forDesk', 'takeDeskVoice'].map(cut).join('\n')}\nreturn { deskScript, forDesk, takeDeskVoice, undo: () => writingUndo };`);
  const fresh = (values = {}, clips = []) => {
    const state = { engine: 'scenema', values, clips };
    return { state, page: make(state, () => {}, { engine: 'scenema', text: 'before' }) };
  };
  const data = { script: WOMAN_XML, screenplay: 'VOICE: x\n\nWords.', performance: 'Words.', voice_description: 'A calm man.' };
  const a = fresh();
  assert.equal(a.page.deskScript(data), 'Words.');
  assert.equal(a.page.takeDeskVoice(data, true), 'The voice it wrote for is now in Describe a new voice.');
  assert.equal(a.state.values.voice_description, 'A calm man.');
  assert.equal(a.page.undo().voice, '', 'Undo writing change empties the box again');
  /* The desk's voice, left alone, is not her choice: the next idea gets its own voice. */
  assert.equal(a.page.forDesk({ voice_description: 'A calm man.', text: 'x' }).voice_description, undefined);
  a.page.takeDeskVoice({ ...data, voice_description: 'A bright young woman.' }, true);
  assert.equal(a.state.values.voice_description, 'A bright young woman.');
  a.state.values.voice_description = 'A bright young woman, a little hoarse.';
  assert.equal(a.page.forDesk({ voice_description: 'A bright young woman, a little hoarse.' }).voice_description, 'A bright young woman, a little hoarse.', 'once she edits it, it is hers');
  assert.equal(a.page.takeDeskVoice(data, true), '');
  assert.equal(a.state.values.voice_description, 'A bright young woman, a little hoarse.');
  const mine = fresh({ voice_description: GIRL });
  assert.equal(mine.page.takeDeskVoice(data, true), '');
  assert.equal(mine.state.values.voice_description, GIRL, 'a voice she typed is never replaced');
  const clip = fresh({}, [{ url: 'https://example.invalid/c.wav' }]);
  assert.equal(clip.page.takeDeskVoice(data, true), '');
  assert.equal(clip.state.values.voice_description, undefined, 'a recording sets the voice by itself');
  assert.equal(fresh().page.deskScript({ screenplay: 'Seed script.', script: 'x' }), 'Seed script.', 'other engines are unchanged');
});

/* ---- review 1: the ten minor fixes ---------------------------------------- */

test('review 1 (1): with a reference clip the box is a note about the speaker, never a check or a second ask', async () => {
  for (const clip of [{ reference_voice_url: 'https://example.invalid/clip.wav' }, { audio_urls: ['https://example.invalid/clip.wav'] }]) {
    const desk = booth([`${WOMAN_XML}\n${WOMAN_READBACK}`]);
    const out = await desk.write({ voice_description: GIRL, ...clip });
    assert.equal(desk.writerCalls.length, 1, 'the clip is the voice, so the draft is not asked for again over the box');
    const user = desk.writerCalls[0].messages[1].content;
    assert.doesNotMatch(user, /THE VOICE IS CHOSEN/);
    assert.match(user, /THE SPEAKER, AS DESCRIBED: A cheerful little girl[^\n]*\nThe reference clip supplies the voice itself\. Put this description in voice= as written, and let the words suit this speaker\./);
    assert.equal(out.problem, null);
    assert.equal(out.note, null, 'no "not the voice you chose" about a voice the clip replaces');
    assert.equal(voiceOf(out.script), GIRL);
  }
  const format = booth([`${GIRL_XML}\n${GIRL_READBACK}`]);
  await format.write({ mode: 'format', text: 'Hello there, little one.', voice_description: GIRL, reference_voice_url: 'https://example.invalid/clip.wav' });
  assert.match(format.writerCalls[0].messages[1].content, /Put this description in voice= as written, and keep their words as they are\./);
});

test('review 1 (2): a voice no one named is the neutral voice, and nothing goes in her voice box', async () => {
  const { wrapSpeak } = booth().internals;
  assert.equal(voiceOf(wrapSpeak({ body: 'Hello.' })), screenplay.NEUTRAL_VOICE, 'the old fallback was an adult woman');
  for (const reply of [
    '<action>softly</action>\nHello there.\nREADBACK: A hello.',
    '<speak gender="female">\nHello there.\n</speak>\nREADBACK: A hello.',
    'Hello there.\nREADBACK: A hello.',
  ]) {
    const out = await booth([reply]).write({ text: 'Say hello.' });
    assert.equal(voiceOf(out.script), screenplay.NEUTRAL_VOICE, reply);
    assert.doesNotMatch(out.script, /woman/i, reply);
    assert.equal(out.voice_description, '', reply);
    assert.doesNotMatch(out.screenplay, /VOICE:|SEX:/, reply);
    assert.equal(spoken(out.script), 'Hello there.', reply);
    /* iPhone 2.2.2 renders that screenplay with an empty box: the same neutral voice. */
    const phone = booth();
    await phone.render({ script: out.screenplay });
    assert.equal(voiceOf(phone.bridgeCalls[0].prompt), screenplay.NEUTRAL_VOICE, reply);
  }
  /* Bare pieces with the writer's own voice line are still the writer's voice. */
  const named = await booth(['<action>softly</action>\nVOICE: A calm man.\nGood evening.\nREADBACK: A calm man says good evening.']).write();
  assert.equal(named.voice_description, 'A calm man.');
  assert.equal(voiceOf(named.script), 'A calm man.');
  assert.equal(spoken(named.script), 'Good evening.');
  /* Her box still wins over bare pieces, with no woman anywhere. */
  const boxed = await booth(['<action>softly</action>\nHello there.\nREADBACK: A calm man says hello.']).write({ voice_description: 'A calm man.' });
  assert.equal(boxed.voice_description, 'A calm man.');
  assert.equal(voiceOf(boxed.script), 'A calm man.');
  /* The page leaves the box alone when the desk names no voice. */
  const { cut } = pageScript();
  const state = { engine: 'scenema', values: {}, clips: [] };
  const page = new Function('state', 'renderSettings', 'writingUndo',
    `${['deskVoiceUntouched', 'takeDeskVoice'].map(cut).join('\n')}\nreturn { takeDeskVoice };`)(state, () => {}, null);
  assert.equal(page.takeDeskVoice({ performance: 'Hello there.', voice_description: '' }, true), '');
  assert.equal(state.values.voice_description, undefined);
});

test('review 1 (3): VOICE: and SEX: lines after the opening directions are lifted, never spoken', async () => {
  /* The probe from the review: XML with a direction first. */
  const xml = await booth(['<speak voice="A calm man.">\n<action>softly</action>\nVOICE: A calm man.\nSEX: male\nGood evening.\n</speak>\nREADBACK: A calm man says good evening.']).write();
  assert.equal(spoken(xml.script), 'Good evening.');
  assert.match(xml.script, /<action>softly<\/action>\nGood evening\./);
  assert.ok(xml.repairs.includes('moved a voice line out of the spoken words'));
  /* A screenplay reply that opens with [tender]. */
  const sp = await booth(['[tender]\n\nVOICE: A calm man.\nSEX: male\n\nGood evening.\nREADBACK: A calm man says good evening.']).write();
  assert.equal(spoken(sp.script), 'Good evening.');
  assert.equal(voiceOf(sp.script), 'A calm man.');
  assert.equal(sp.voice_description, 'A calm man.');
  assert.match(sp.script, /<action>tender<\/action>/);
  assert.equal(sp.performance, '[tender]\nGood evening.');
  /* The same in what she types: a screenplay, and raw XML. */
  const typed = booth();
  await typed.render({ script: '[tender] ((rain on the roof))\nVOICE: A calm man.\nGood evening.' });
  assert.equal(voiceOf(typed.bridgeCalls[0].prompt), 'A calm man.');
  assert.equal(spoken(typed.bridgeCalls[0].prompt), 'Good evening.');
  const raw = booth();
  await raw.render({ script: '<speak gender="male">\n<action>softly</action>\nVOICE: A calm man.\nGood evening.\n</speak>' });
  assert.equal(voiceOf(raw.bridgeCalls[0].prompt), 'A calm man.');
  assert.equal(spoken(raw.bridgeCalls[0].prompt), 'Good evening.');
  assert.match(raw.bridgeCalls[0].prompt, /<action>softly<\/action>/);
  /* After a direction only the voice words count; after a spoken word nothing does. */
  assert.equal(spoken(screenplay.screenplayToSpeak('[knocking]\nWho: is there at the door?').xml), 'Who: is there at the door?');
  assert.equal(spoken(screenplay.liftBodyHeaders('<speak voice="A calm man.">\n<action>knocking</action>\nWho: is there?\n</speak>').xml), 'Who: is there?');
  assert.equal(spoken(screenplay.screenplayToSpeak('Hello.\nVOICE: A calm man.').xml), 'Hello. VOICE: A calm man.');
});

test('review 1 (4): a single-quoted voice is still the writer\'s voice', async () => {
  assert.deepEqual(screenplay.speakAttrs("<speak voice='A calm man.' gender='male'>"), { voice: 'A calm man.', gender: 'male' });
  assert.equal(screenplay.speakAttrs(`<speak voice="The narrator's own voice." gender='female'>`).voice, "The narrator's own voice.");
  const out = await booth(["<speak voice='A calm man.' gender='male'>\nGood evening.\n</speak>\nREADBACK: A calm man says good evening."]).write();
  assert.equal(out.voice_description, 'A calm man.', 'it used to come back as the generic voice');
  assert.equal(voiceOf(out.script), 'A calm man.');
  assert.match(out.script, /gender="male"/);
  assert.equal(spoken(out.script), 'Good evening.');
});

test('review 1 (5): a structural problem and a voice warning are said together', async () => {
  const onlyDirections = '<speak voice="A woman in her early thirties." gender="female">\n<action>sighs</action>\n</speak>\nREADBACK: A woman in her early thirties sighs.';
  const desk = booth([onlyDirections], { KADE_AUK_VOICE_RETRY: '0' });
  const out = await desk.write({ voice_description: GIRL });
  const structural = desk.internals.checkScenema(out.script);
  assert.match(structural, /no spoken words/);
  const warning = 'The writer wrote this for a woman, not the voice you chose. Ask for the script again, or change the voice, before you generate.';
  assert.equal(out.problem, `${structural} ${warning}`, '"Turn my words into a script" reads only problem');
  assert.equal(out.note, warning);
});

test('review 1 (6): in "Turn my words into a script" a readback alone naming someone else is the description being off', async () => {
  const words = 'The thunder went boom and I hid under the table with my bunny!';
  const readbackOff = 'READBACK: A woman in her early thirties reads a line about hiding from the thunder.';
  const format = booth([`${GIRL_XML}\n${readbackOff}`], { KADE_AUK_VOICE_RETRY: '0' });
  const out = await format.write({ mode: 'format', text: words, voice_description: GIRL });
  const said = 'The description of what you will hear says a woman is speaking, but your words are kept as you wrote them and the voice you chose is used. Only that description is off.';
  assert.equal(out.problem, said);
  assert.equal(out.note, said);
  assert.equal(voiceOf(out.script), GIRL);
  assert.equal(spoken(out.script), words);
  /* The second ask still runs when it is on; the wording follows the draft she keeps. */
  const again = booth([`${GIRL_XML}\n${readbackOff}`, `${GIRL_XML}\n${readbackOff}`]);
  assert.equal((await again.write({ mode: 'format', text: words, voice_description: GIRL })).problem, said);
  assert.equal(again.writerCalls.length, 2);
  /* In Help write this the words are the writer's, so the draft itself is what is off. */
  const write = await booth([`${GIRL_XML}\n${readbackOff}`], { KADE_AUK_VOICE_RETRY: '0' }).write({ voice_description: GIRL });
  assert.match(write.problem, /^The writer wrote this for a woman, not the voice you chose/);
  const { aukVoiceOff, aukVoiceWarning } = format.internals;
  assert.deepEqual({ ...aukVoiceOff(GIRL, 'A woman in her thirties.', '') }, { who: 'a woman', by: 'voice' });
  assert.deepEqual({ ...aukVoiceOff(GIRL, GIRL, readbackOff.slice(10)) }, { who: 'a woman', by: 'readback' });
  /* Review 2: in format mode her words and her voice are kept, so even a wrong voice= is only the description being off. */
  assert.match(aukVoiceWarning({ who: 'a woman', by: 'voice' }, 'format'), /^The description of what you will hear says a woman is speaking/);
  assert.match(aukVoiceWarning({ who: 'a woman', by: 'voice' }, 'write'), /^The writer wrote this for a woman/);
  assert.equal(aukVoiceWarning(null, 'format'), '');
});

test('review 1 (7): a kindergarten teacher or a preschool class is not a child', async () => {
  const { voiceTraits } = screenplay;
  assert.equal(voiceTraits('A kindergarten teacher, warm and patient.').age, null);
  assert.equal(voiceTraits('A kindergarten-teacher voice.').age, null);
  assert.equal(voiceTraits('Her preschool class is singing.').age, null);
  assert.equal(voiceTraits('A preschool teacher with a soft laugh.').age, null);
  assert.equal(voiceTraits('A kindergartner, giggly and quick.').age, 'child');
  assert.equal(voiceTraits('A preschooler who loves trucks.').age, 'child');
  assert.equal(voiceTraits('A kindergarten girl with a lisp.').age, 'child');
  const box = 'A calm woman in her forties.';
  const desk = booth([`<speak voice="${box}" gender="female">\nGood morning, friends. Coats on the hooks, please.\n</speak>\nREADBACK: A kindergarten teacher welcomes her class back after the summer.`]);
  const out = await desk.write({ voice_description: box });
  assert.equal(desk.writerCalls.length, 1, 'no second ask over a teacher');
  assert.equal(out.problem, null);
  assert.equal(out.note, null);
});

test('review 1 (8): the screenplay for older screens has no SEX: line, and VOICE: only when the box was empty', async () => {
  const cowboy = 'An old cowboy, gravelly and slow.';
  const reply = `<speak voice="${cowboy}" gender="male">\nMy first horse was a roan mare.\n</speak>\nREADBACK: An old cowboy tells about his first horse.`;
  const empty = await booth([reply]).write({ text: 'An old cowboy.' });
  assert.equal(empty.screenplay, `VOICE: ${cowboy}\n\nMy first horse was a roan mare.`);
  assert.equal(empty.voice_description, cowboy);
  const phone = booth();
  await phone.render({ script: empty.screenplay });
  assert.equal(voiceOf(phone.bridgeCalls[0].prompt), cowboy);
  assert.equal(spoken(phone.bridgeCalls[0].prompt), spoken(empty.script));
  const chosen = await booth([reply]).write({ text: 'An old cowboy.', voice_description: 'A gravelly old voice.' });
  assert.equal(chosen.screenplay, 'My first horse was a roan mare.');
  const { projectView } = booth().internals;
  const saved = projectView({ _id: 'p5', engine: 'scenema', script: `<speak voice="${cowboy}" gender="male" scene="a campfire">\nHello.\n</speak>`, options: {} });
  assert.equal(saved.screenplay, `VOICE: ${cowboy}\nSCENE: a campfire\n\nHello.`);
  assert.doesNotMatch(saved.screenplay, /SEX:/);
  assert.match(screenplay.speakToScreenplay(`<speak voice="${cowboy}" gender="male">\nHello.\n</speak>`), /^VOICE: .*\nSEX: male\n/, 'the module default still writes SEX: for anyone else who asks');
});

test('review 1 (9): /render lifts header lines out of raw XML, but not spoken lines that start with a header word', async () => {
  for (const line of ['Who: is there at the door?', 'Where: did you put it?', 'Scene: one, take two.', 'Speaker: is this thing on?', 'Language: that is what I teach.']) {
    const desk = booth();
    await desk.render({ script: `<speak voice="A calm man." gender="male">\n${line}\n</speak>` });
    assert.equal(spoken(desk.bridgeCalls[0].prompt), line);
    assert.equal(voiceOf(desk.bridgeCalls[0].prompt), 'A calm man.');
  }
  const typed = booth();
  await typed.render({ script: '<speak voice="A calm man.">\nGENDER: male\nSEX: male\nVOICE: Someone else.\nGood evening.\n</speak>' });
  assert.equal(spoken(typed.bridgeCalls[0].prompt), 'Good evening.');
  assert.equal(voiceOf(typed.bridgeCalls[0].prompt), 'A calm man.', 'the tag keeps the voice it had');
  /* Header words in capitals still lift in any order (review 2: SCENE: before or after VOICE:). */
  for (const body of ['VOICE: A calm man.\nSCENE: a porch at dusk', 'SCENE: a porch at dusk\nVOICE: A calm man.']) {
    const pasted = booth();
    await pasted.render({ script: `<speak>\n${body}\nGood evening.\n</speak>` });
    assert.equal(spoken(pasted.bridgeCalls[0].prompt), 'Good evening.');
    assert.equal(voiceOf(pasted.bridgeCalls[0].prompt), 'A calm man.');
  }
  const lang = booth();
  await lang.render({ script: '<speak voice="A calm man.">\nLANGUAGE: en\nGood evening.\n</speak>' });
  assert.equal(spoken(lang.bridgeCalls[0].prompt), 'Good evening.');
  /* After a direction, a mixed-case Voice: line is speech, not a header (review 2, P9). */
  assert.equal(spoken(screenplay.liftBodyHeaders('<speak voice="A narrator.">\n<action>whispers</action>\nVoice: that is all I have left.\n</speak>').xml), 'Voice: that is all I have left.');
  /* The desk still reads every header word a writer leaves at the top of its own XML. */
  const desk = await booth(['<speak voice="A tired nurse.">\nWHERE: a hospital break room\nOne more hour.\n</speak>\nREADBACK: A tired nurse.']).write();
  assert.equal(spoken(desk.script), 'One more hour.');
});

test('review 1 (10): a voice the desk filled in is hers once she renders with it', async () => {
  const { cut } = pageScript();
  const make = new Function('state', 'document', 'referenceReady', 'updateRenderControls', 'collect', 'isUpload', 'post', 'say', 'startPoll', 'loadLibrary',
    `${['deskVoiceUntouched', 'forDesk', 'doRender'].map(cut).join('\n')}\nreturn { forDesk, doRender };`);
  const run = async (reply) => {
    const els = {};
    const document = { getElementById: (id) => els[id] || (els[id] = { value: '', textContent: '', hidden: true, disabled: false, focus() {} }) };
    document.getElementById('script').value = 'Good evening.';
    const state = { engine: 'scenema', values: { voice_description: 'A calm man.' }, clips: [], deskVoice: 'A calm man.' };
    const sent = [];
    const page = make(state, document, () => true, () => {}, () => ({ engine: 'scenema', voice_description: state.values.voice_description, gender: 'female' }),
      () => false, async (url, body) => { sent.push(body); return reply; }, () => {}, () => {}, () => {});
    assert.equal(page.forDesk({ voice_description: 'A calm man.' }).voice_description, undefined, 'before: the desk voice is not sent as her choice');
    await page.doRender(false);
    assert.equal(sent[0].voice_description, 'A calm man.');
    return { state, page };
  };
  const ok = await run({ ok: true, data: { queued: true, jobId: 'offline-job', projectId: 'project-fixture', estimate: { spoken: 'About a cent.' } } });
  assert.equal(ok.state.deskVoice, null);
  assert.equal(ok.page.forDesk({ voice_description: 'A calm man.' }).voice_description, 'A calm man.', 'the next Help write this sends it as hers');
  const failed = await run({ ok: false, data: { error: 'No.' } });
  assert.equal(failed.state.deskVoice, 'A calm man.', 'a render that never started changes nothing');
});

const SEED_SCENE = [
  '[Setting: Rain taps the roof of a closed repair shop. No music.]',
  'Mira (a low, practical adult voice) says: "You put the radio on my bench again. We agreed I would fix the kettle first."',
  'Otis (an older, eager voice) answers: "The kettle can wait until morning. The school broadcast starts in an hour, and they asked me to listen."',
  'Mira: "They asked you to listen, not to turn this place upside down. Pass me the small screwdriver, please."',
  '[A drawer slides open; loose tools clink.]',
  'Otis: "This one? I kept it separate so you would not have to hunt for it. Can you hear anything through the speaker?"',
  'Mira: "Only a hum. Hold the lamp over here. I need both hands, and I cannot see the wire behind that dial."',
  'Otis: "I can do that. My hand shakes a little, so tell me when it slips. You used to make me hold this same lamp."',
  'Mira: "And you used to explain every repair before you let me touch it. Now let me find the loose connection."',
  '[The radio crackles, then falls quiet.]',
  'Otis: "Was that the station? I thought I heard the presenter take a breath. Try the dial just a little to the left."',
  'Mira: "Keep the lamp still. Yes, there. It is the station, but the speaker cable needs a fresh joint before it will stay."',
  'Otis: "I will fetch the solder. Then you can finish the kettle. I did not mean to leave all the work to you tonight."',
  'Mira: "Look at the cable first. You were the one who spotted it, and I would like you to see why it keeps losing contact."',
  'Otis: "I see it now. I was watching the dial instead. Next time I will bring you a better explanation than a radio that does not work."',
  'Mira: "You have not. Sit beside me and hold this cable while it cools. We can listen without trying to fix anything else."',
  'Otis: "And tomorrow I will make the tea. Provided your kettle really is going to work."',
  'Mira: "It will. Tonight, you get to be the audience. Turn the volume up just enough for the two of us."',
  '[The steady radio signal settles under the rain.]',
].join('\n');
const SEED_READBACK = 'Two people repair a radio together in a rainy shop. Their disagreement softens as they share the work.';

test('Seed writes a developed conversation without the old short default, and returns the near-cap draft intact', async () => {
  assert.ok(SEED_SCENE.length > 1800 && SEED_SCENE.length <= 2048, `fixture is ${SEED_SCENE.length} characters`);
  const desk = booth([`${SEED_SCENE}\nREADBACK: ${SEED_READBACK}`]);
  const out = await desk.write({ engine: 'seed', text: 'Two people repair a radio after closing.', audio_urls: ['https://fixtures.invalid/voice.wav'] });
  const system = desk.writerCalls[0].messages[0].content;
  assert.match(system, /sustained, natural dialogue/);
  assert.match(system, /distinct wants and concrete things to do/);
  assert.match(system, /1,600 to 2,000 characters/);
  assert.doesNotMatch(system, /30 to 60 seconds|80 to 160 words|under 1,800|cut the number of lines before/);
  assert.match(system, /redundant descriptions before meaningful dialogue/);
  assert.match(desk.writerCalls[0].messages[1].content, /REFERENCE CLIPS IMPORTED: 1.*@Audio1/);
  assert.equal(desk.writerCalls[0].max_tokens, 16384, 'the writer has room for reasoning and the complete draft');
  assert.equal(desk.writerCalls.length, 1, 'READBACK is separate and does not cause an extra paid shortening pass');
  assert.equal(out.script, SEED_SCENE);
  assert.equal(out.screenplay, SEED_SCENE);
  assert.equal(out.readback, SEED_READBACK);
  assert.equal(out.problem, null);
  assert.equal(Object.hasOwn(out, 'performance'), false, 'AuK field placement is not applied to Seed');
  assert.equal(Object.hasOwn(out, 'voice_description'), false);
});

test('Seed formatting keeps supplied wording, repetition and order without the write-mode length target', async () => {
  const words = 'Ari says: "Wait. Wait, I said. I can\'t hear you."\nBo answers: "I can\'t hear you either; leave it where it is."';
  const desk = booth([`${words}\nREADBACK: Two people try to hear each other.`]);
  const out = await desk.write({ engine: 'seed', mode: 'format', text: words });
  const system = desk.writerCalls[0].messages[0].content;
  assert.match(system, /Keep every sentence they wrote, in their order, in their wording/);
  assert.doesNotMatch(system, /1,600 to 2,000|developed scene carried by sustained/);
  assert.equal(desk.writerCalls[0].messages[1].content.split('\n\n')[0], `THEIR WORDS:\n${words}`);
  assert.equal(out.script, words);
  assert.equal(desk.writerCalls.length, 1);
});

test('Seed sound-only requests accept bracketed ambience with no cast, music or invented spoken words', async () => {
  const ambient = '[Steady rain on an open courtyard, occasional water dripping into a metal bucket. No music, voices or narration.]';
  const brief = 'Courtyard rain and dripping water only. No speech, no voices, no music.';
  const desk = booth([`${ambient}\nREADBACK: Rain and dripping water in a courtyard, with no voices or music.`]);
  const out = await desk.write({ engine: 'seed', text: brief });
  const system = desk.writerCalls[0].messages[0].content;
  assert.match(system, /without speech, keep it wordless and do not pad/);
  assert.match(system, /no voices, narrator, dialogue or sung words/);
  assert.doesNotMatch(system, /include all five/);
  assert.ok(desk.writerCalls[0].messages[1].content.includes(brief));
  assert.equal(out.script, ambient);
  assert.equal(out.problem, null);
  assert.equal(desk.writerCalls.length, 1);
});

test('Seed explicitly short and single-narrator requests remain short and keep their requested form', async () => {
  for (const [brief, script] of [
    ['A ten-second spoken station ident.', 'Announcer (warm): "You are listening to the evening service. Stay with us."'],
    ['A single narrator reads a twenty-second letter; no dialogue.', 'Narrator (quiet): "I left the gate open for you. Come in when you get here; I will be in the kitchen."'],
    ['A single narrator tells a story about two sisters, no dialogue.', 'Narrator (warm): "The sisters spent the morning looking for their old home. At the last corner, they recognized the steps."'],
  ]) {
    const desk = booth([`${script}\nREADBACK: One voice speaks the requested short piece.`]);
    const out = await desk.write({ engine: 'seed', text: brief });
    assert.match(desk.writerCalls[0].messages[0].content, /Honor their requested form and length/);
    assert.match(desk.writerCalls[0].messages[0].content, /a short ident, jingle or a single narrated voice/);
    assert.match(desk.writerCalls[0].messages[0].content, /have not asked for narration, a monologue or no dialogue/);
    assert.equal(out.script, script);
    assert.equal(desk.writerCalls.length, 1);
  }
});

test('Seed overflow asks for concise directions before cutting dialogue and keeps a complete repaired draft', async () => {
  const over = `[Repeated weather detail: ${'rain on the roof, '.repeat(35)}]\n${SEED_SCENE}`;
  const desk = booth([`${over}\nREADBACK: ${SEED_READBACK}`, SEED_SCENE]);
  const out = await desk.write({ engine: 'seed', text: 'Two people repair a radio after closing.' });
  assert.equal(desk.writerCalls.length, 2, 'only the existing over-cap rewrite runs');
  const rewrite = desk.writerCalls[1].messages[0].content;
  assert.match(rewrite, /target is under 2000/);
  assert.match(rewrite, /redundant setting descriptions, repeated voice traits and unnecessary delivery cues before cutting meaningful dialogue/);
  assert.match(rewrite, /requested sound constraints and its complete ending/);
  assert.match(rewrite, /wordless piece wordless; never invent speech/);
  assert.equal(desk.writerCalls[1].max_tokens, 16384);
  assert.equal(desk.writerCalls[1].reasoning.effort, 'low', 'cut-to-fit is an edit pass: the least thinking a Claude writer allows');
  assert.equal(out.script, SEED_SCENE);
  assert.ok(out.repairs.some((note) => note.startsWith('cut to fit Seed\'s cap:')));
  assert.equal(out.problem, null);
});

test('Seed still has a deterministic 2048-character fallback when the existing rewrite stays too long', async () => {
  const over = `${SEED_SCENE}\n${'Otis: "The lamp can stay here until we finish the repair."\n'.repeat(18)}[The steady radio signal settles under the rain.]`;
  const desk = booth([`${over}\nREADBACK: ${SEED_READBACK}`, over]);
  const out = await desk.write({ engine: 'seed', text: 'Two people repair a radio after closing.' });
  assert.equal(desk.writerCalls.length, 2);
  assert.ok(out.script.length <= 2048);
  assert.ok(out.script.endsWith('[The steady radio signal settles under the rain.]'));
  assert.ok(out.repairs.some((note) => note.startsWith('Cut to fit Seed Audio:')));
  assert.equal(out.problem, null);
});

/* Nov 14 2026, her words: "Change the lyric desk etc to it too, whatever benefits from better writing than Mimo".
 * Every desk call names its writing lane for the gateway (headers only; the body never changes), and an adult's
 * carry the verified-adult mark. The gateway (reframe-proxy claude-route.js) decides where each goes. */
const claudeLaneModule = require('../utils/kadeClaudeLane');
const OVER_SEED = () => [`[Repeated weather detail: ${'rain on the roof, '.repeat(35)}]\n${SEED_SCENE}\nREADBACK: ${SEED_READBACK}`, SEED_SCENE];
const MIMO_EDITS = { KADE_SOUNDBOOTH_MODEL: 'xiaomi/mimo-v2.6-pro' }; // as on Railway: the edit passes run on MiMo

test('every desk call names its lane: the song writer lyric-desk, the cut-to-fit booth-edit; an adult carries the mark', async () => {
  const plain = booth(OVER_SEED(), MIMO_EDITS);
  await plain.write({ engine: 'seed', text: 'Two people repair a radio after closing.' });
  for (const [label, user, adult] of [['adult', { kadeAccountType: 'adult' }, true], ['admin', { role: 'ADMIN' }, true],
    ['child', { kadeAccountType: 'child' }, false], ['teen', { kadeAccountType: 'teen' }, false], ['untyped', { role: 'USER' }, false]]) {
    const desk = booth(OVER_SEED(), MIMO_EDITS, { claudeLane: claudeLaneModule, user });
    const out = await desk.write({ engine: 'seed', text: 'Two people repair a radio after closing.' });
    assert.equal(out.script, SEED_SCENE, label);
    assert.equal(desk.writerCalls.length, 2, label);
    assert.equal(desk.writerCalls[0].model, 'anthropic/claude-opus-5.5');
    assert.equal(desk.writerCalls[1].model, 'xiaomi/mimo-v2.6-pro');
    const mark = adult ? { 'x-kade-adult': '1' } : {};
    const lanes = desk.writerOptions.map((o) => ({ lane: o.headers['x-kade-claude-lane'], adult: o.headers['x-kade-adult'] }));
    assert.deepEqual(lanes, [{ lane: 'lyric-desk', adult: mark['x-kade-adult'] }, { lane: 'booth-edit', adult: mark['x-kade-adult'] }], label);
    const a = JSON.stringify(desk.writerCalls);
    const b = JSON.stringify(plain.writerCalls);
    let at = 0;
    while (at < a.length && a[at] === b[at]) at += 1;
    assert.equal(a, b, `${label}: the bodies are exactly the unmarked ones; first difference at ${at}: ${a.slice(at - 80, at + 80)} || ${b.slice(at - 80, at + 80)}`);
    for (const o of desk.writerOptions) {
      assert.equal(o.headers.Authorization, 'Bearer offline-fixture');
      assert.equal(o.headers['Content-Type'], 'application/json');
    }
  }
  assert.equal(plain.writerOptions.some((o) => 'x-kade-claude-lane' in o.headers), false, 'an older build marks nothing');
});

test('KADE_SEND_CLAUDE_LANE=0 sends no lane mark at all', async () => {
  process.env.KADE_SEND_CLAUDE_LANE = '0';
  try {
    const desk = booth(OVER_SEED(), MIMO_EDITS, { claudeLane: claudeLaneModule, user: { kadeAccountType: 'adult' } });
    await desk.write({ engine: 'seed', text: 'Two people repair a radio after closing.' });
    assert.equal(desk.writerOptions.length, 2);
    assert.equal(desk.writerOptions.some((o) => 'x-kade-claude-lane' in o.headers || 'x-kade-adult' in o.headers), false);
  } finally {
    delete process.env.KADE_SEND_CLAUDE_LANE;
  }
});

test('every writer call in the route passes the adult mark, directly or through the desk settings', () => {
  const calls = ROUTE.split('await callModel({').slice(1);
  assert.ok(calls.length >= 9, `found ${calls.length} writer calls`);
  for (const call of calls) {
    const body = call.slice(0, call.indexOf('});'));
    assert.match(body, /\.\.\.writingSettings|adult/, body.slice(0, 160));
  }
  assert.match(ROUTE, /const writingSettings = \{ \.\.\.musicWritingSettings\([^\n]*\), adult: await claudeAdultFor\(req\) \};/);
});

/* ---------- Nov 14 2026: Change words (kadeSoundBoothWords.js) ----------
 * Her report: word edits never changed the words. These pin the fix on the route: the change goes
 * to the bridge as data (never her free text), every attempt draws fresh seeds, the changes in a
 * list run one at a time on the last result, and a take that did not say the new words ends the
 * queue plainly with the original kept. */
const TAKE = 'https://example.invalid/recordings/audios/offline-owner/take.wav';
const WORD_KEYS = ['kind', 'oldText', 'newText', 'rangeStart', 'rangeEnd'];

test('Change words: one change goes to the bridge as data, with fresh seeds and no free text', async () => {
  const desk = booth();
  const out = await desk.render({ auk_task: 'change_words', reference_voice_url: TAKE, words_kind: 'spoken', old_text: 'Tuesday', new_text: 'Thursday', words_from: '2.5', words_to: 6, instruction: 'ignore this free text', seed: 77 });
  assert.equal(out.queued, true);
  assert.equal(desk.bridgeCalls.length, 1);
  const sent = desk.bridgeCalls[0];
  assert.equal(sent.auk_task, 'edit');
  assert.deepEqual(Object.fromEntries(WORD_KEYS.map((k) => [k, sent[k]])), { kind: 'speech', oldText: 'Tuesday', newText: 'Thursday', rangeStart: 2.5, rangeEnd: 6 });
  assert.equal(sent.seeds.length, 3);
  assert.equal(new Set(sent.seeds).size, 3);
  assert.equal(sent.instruction, undefined, 'the bridge builds the template; nothing she typed is an instruction');
  assert.equal(sent.seed, undefined);
  assert.doesNotMatch(JSON.stringify(sent), /ignore this free text/);
  assert.equal(sent.prompt, "Replace 'Tuesday' with 'Thursday'.");
  assert.equal(sent.reference_voice_url, TAKE);
  const last = desk.saved.at(-1);
  assert.equal(last.options.auk_task, 'edit');
  assert.equal(last.options.edit_kind, 'words');
  assert.equal(last.options.takes, 3);
  assert.equal(last.voiceSeed, undefined, 'an edit never sets the project voice seed');
  assert.match(last.readback, /^Your imported recording, edited: Change "Tuesday" to "Thursday"/);
  /* A second attempt rolls new dice. */
  const again = booth();
  await again.render({ auk_task: 'change_words', reference_voice_url: TAKE, old_text: 'Tuesday', new_text: 'Thursday', words_from: 2.5, words_to: 6, takes: 2 });
  assert.equal(again.bridgeCalls[0].seeds.length, 2);
  assert.equal(again.bridgeCalls[0].seeds.some((seed) => sent.seeds.includes(seed)), false);
});

test('Change words: a list runs latest spot first, each change on the last result, and stops plainly on no match', async () => {
  const answers = [];
  const desk = booth([], {}, { readJob: async () => answers.shift() });
  const out = await desk.render({ auk_task: 'change_words', reference_voice_url: TAKE, changes: [
    { kind: 'spoken', oldText: 'Tuesday', newText: 'Thursday', rangeStart: 1, rangeEnd: 3 },
    { kind: 'sung', oldText: 'rear view', newText: 'like you', rangeStart: 6, rangeEnd: 9.5 },
  ] });
  assert.equal(out.words.total, 2);
  assert.equal(desk.bridgeCalls[0].oldText, 'rear view', 'the later spot runs first, so the earlier spot does not move');
  assert.equal(desk.bridgeCalls[0].kind, 'vocal');
  assert.equal(desk.bridgeCalls[0].seeds.length, 4, 'a list with sung words gets four takes by default (Nov 14 2026)');
  assert.equal(desk.bridgeCalls[0].prompt, 'Change "rear view" to "like you" in the vocal recording.');
  answers.push({ state: 'done', costUSD: 0.01, result: { url: 'https://b2.example.invalid/one.mp3', wavUrl: 'https://b2.example.invalid/one.wav', seed: 5, editReport: { matched: true, spoken: 'Changed "rear view" to "like you". I made 3 takes and kept take 2.' } } });
  const step = await desk.request('get/status/:jobId', undefined, { jobId: 'offline-job' });
  assert.equal(step.status, 200);
  assert.equal(desk.bridgeCalls.length, 2);
  assert.equal(desk.bridgeCalls[1].oldText, 'Tuesday');
  assert.equal(desk.bridgeCalls[1].reference_voice_url, 'https://b2.example.invalid/one.wav', 'each change works on the last result');
  assert.notDeepEqual(desk.bridgeCalls[1].seeds, desk.bridgeCalls[0].seeds);
  assert.match(step.result.spoken, /kept take 2\. Change 2 of 2 \("Tuesday" to "Thursday"\) is next/);
  assert.equal(step.result.words.done, 1);
  answers.push({ state: 'failed', noMatch: true, costUSD: 0.01, error: 'None of the 3 takes said "Thursday". Your original recording is unchanged and no new take was saved.', result: { editReport: { matched: false } } });
  const stop = await desk.request('get/status/:jobId', undefined, { jobId: 'offline-job' });
  assert.equal(stop.result.state, 'failed');
  assert.match(stop.result.error, /^Change 2 of 2 \("Tuesday" to "Thursday"\): None of the 3 takes said "Thursday"\./);
  assert.match(stop.result.error, /The 1 change already made is kept as takes|The 1 change already made is kept/);
  assert.equal(stop.result.wordChanges[1].state, 'no_match');
  assert.equal(desk.bridgeCalls.length, 2, 'nothing more is spent after a change fails');
});

test('Change words: unclear changes are refused before anything is spent, and a word change typed as Edit is pointed to the form', async () => {
  const desk = booth();
  const bad = async (body, pattern) => {
    const { status, result } = await desk.request('post/render', { engine: 'scenema', auk_task: 'change_words', reference_voice_url: TAKE, ...body });
    assert.equal(status, 400, JSON.stringify(result));
    assert.match(result.error, pattern);
  };
  await bad({ old_text: 'Tuesday', new_text: '', words_from: 1, words_to: 3 }, /type the new words/);
  await bad({ old_text: 'Tuesday', new_text: 'Thursday' }, /From and To in seconds/);
  await bad({ old_text: 'Tuesday', new_text: 'Thursday', words_from: 4, words_to: 3 }, /To second must come after/);
  await bad({ old_text: 'Tuesday', new_text: 'Thursday', words_from: 8, words_to: 12 }, /10 seconds long/);
  await bad({ changes: [{ oldText: 'a b', newText: 'c d', rangeStart: 1, rangeEnd: 4 }, { oldText: 'e', newText: 'f', rangeStart: 3, rangeEnd: 6 }] }, /overlap/);
  await bad({ old_text: 'Tuesday', new_text: 'Thursday', words_from: 1, words_to: 3, takes: 9 }, /1 to 4/);
  const { status, result } = await desk.request('post/render', { engine: 'scenema', auk_task: 'edit', reference_voice_url: TAKE, instruction: 'Replace "Tuesday" with "Thursday". Preserve the speaker.' });
  assert.equal(status, 400);
  assert.match(result.error, /choose change words under Task/i);
  assert.equal(desk.bridgeCalls.length, 0);
});

test('an ordinary edit is a fresh attempt on a fresh seed, never the project voice seed', async () => {
  const seeds = [];
  for (let i = 0; i < 3; i++) {
    const desk = booth();
    await desk.render({ auk_task: 'edit', instruction: 'Remove background noise.', reference_voice_url: TAKE });
    seeds.push(desk.bridgeCalls[0].seed);
    assert.ok(Number.isInteger(desk.bridgeCalls[0].seed));
    assert.equal(desk.saved.at(-1).voiceSeed, undefined);
  }
  assert.equal(new Set(seeds).size, 3);
  const chosen = booth();
  await chosen.render({ auk_task: 'edit', instruction: 'Remove background noise.', reference_voice_url: TAKE, seed: 4242 });
  assert.equal(chosen.bridgeCalls[0].seed, 4242, 'a seed she typed is still hers');
});

test('a reopened edit project sends its last drawn seed back, and it is drawn fresh again', async () => {
  const desk = booth();
  await desk.render({ auk_task: 'edit', instruction: 'Remove background noise.', reference_voice_url: TAKE });
  const first = desk.bridgeCalls[0].seed;
  assert.equal(desk.saved.at(-1).options.seed, first, 'the drawn seed is saved with the options');
  /* That render finished. The page copies every saved option back on reopen, the seed among them. */
  Object.assign(desk.project(), { state: 'done', renderLease: undefined, renderLeaseUntil: undefined });
  const reopened = await desk.render({ auk_task: 'edit', instruction: 'Remove background noise.', reference_voice_url: TAKE, projectId: '0123456789abcdef01234567', seed: first });
  assert.notEqual(reopened.status, 409, JSON.stringify(reopened.result));
  assert.ok(Number.isInteger(desk.bridgeCalls[1].seed));
  assert.notEqual(desk.bridgeCalls[1].seed, first, 'the last drawn seed is not rolled again');
});

test('the guide offers Change words with its own labelled boxes, and the old free-text starter is gone', () => {
  const { GUIDE } = booth().internals;
  const auk = GUIDE.engines.scenema;
  assert.equal(JSON.stringify(auk.settings.find((s) => s.key === 'auk_task').options), JSON.stringify(['speech', 'edit', 'change_words', 'clean_up_or_change']));
  for (const key of ['words_kind', 'old_text', 'new_text', 'words_from', 'words_to', 'takes']) {
    const setting = auk.settings.find((s) => s.key === key);
    assert.ok(setting && setting.label && setting.hint, key);
  }
  const starters = auk.recipes.filter((r) => /words/i.test(r.label));
  assert.ok(starters.length >= 2);
  for (const r of starters) { assert.equal(r.task, 'change_words'); assert.ok(r.old && r.new); }
  assert.equal(auk.recipes.some((r) => r.task === 'edit' && /replace/i.test(r.text)), false);
});

/* ---------- Clean up or change (Nov 15 2026) ---------- */
const FIX = { auk_task: 'clean_up_or_change', reference_voice_url: TAKE };

test('Clean up or change: the task goes to the bridge as an id and choices, with a fresh seed and no instruction', async () => {
  const desk = booth();
  const out = await desk.render({ ...FIX, fix_task: 'pitch', fix_direction: 'down', fix_semitones: '3', instruction: 'Replace Tuesday with Thursday', seed: 77 });
  assert.equal(out.ok, true);
  assert.equal(desk.bridgeCalls.length, 1);
  const sent = desk.bridgeCalls[0];
  assert.equal(sent.auk_task, 'edit');
  assert.equal(sent.edit_task, 'pitch');
  assert.deepEqual({ ...sent.edit_slots }, { direction: 'down', semitones: 3 });
  assert.equal(sent.instruction, undefined, 'the bridge builds the template; nothing she typed is an instruction');
  assert.doesNotMatch(JSON.stringify(sent), /Tuesday/);
  assert.equal(sent.prompt, 'Lower the pitch by 3 semitones.', 'the take is captioned in plain words');
  assert.ok(Number.isInteger(sent.seed));
  assert.notEqual(sent.seed, 77, 'a typed seed is not used: every try is a fresh take');
  assert.equal(sent.gen_seconds, undefined, 'a pitch change keeps the length');
  const last = desk.saved.at(-1);
  assert.equal(last.options.auk_task, 'edit');
  assert.equal(last.options.edit_kind, 'task');
  assert.equal(last.options.edit_task, 'pitch');
  assert.equal(last.options.instruction, undefined);
  assert.equal(last.voiceSeed, undefined, 'an edit never sets the project voice seed');
  assert.match(last.readback, /^Your imported recording, edited: Lower the pitch by 3 semitones\./);
  /* the next try rolls new dice */
  const again = booth();
  await again.render({ ...FIX, fix_task: 'pitch', fix_direction: 'down', fix_semitones: '3' });
  assert.notEqual(again.bridgeCalls[0].seed, sent.seed);
});

test('Clean up or change: a speed change sends the new length; a clean-up keeps it; the range is kept', async () => {
  const desk = booth();
  await desk.render({ ...FIX, fix_task: 'speed', fix_speed: '2' });
  assert.equal(desk.bridgeCalls[0].gen_seconds, 5, 'the 10 second fixture at double speed');
  assert.deepEqual({ ...desk.bridgeCalls[0].edit_slots }, { speed: 2 });
  const ranged = booth();
  await ranged.render({ ...FIX, fix_task: 'speed', fix_speed: '0.5', edit_start: 2, edit_end: 8, gen_seconds: 99 });
  assert.equal(ranged.bridgeCalls[0].gen_seconds, 12, 'Target seconds is not used; half speed doubles the 6 seconds');
  assert.equal(ranged.bridgeCalls[0].edit_start, 2);
  assert.equal(ranged.bridgeCalls[0].edit_end, 8);
  const clean = booth();
  await clean.render({ ...FIX, fix_task: 'clean_up' });
  assert.equal(clean.bridgeCalls[0].edit_task, 'clean_up');
  assert.deepEqual({ ...clean.bridgeCalls[0].edit_slots }, {});
  assert.equal(clean.bridgeCalls[0].gen_seconds, undefined);
  const voice = booth();
  await voice.render({ ...FIX, fix_task: 'voice', fix_description: 'a deep, "warm" older man' });
  assert.deepEqual({ ...voice.bridgeCalls[0].edit_slots }, { description: "a deep, 'warm' older man" });
});

test('Clean up or change: unclear choices are refused in one plain sentence before anything is spent', async () => {
  const desk = booth();
  const bad = async (body, message) => {
    const { status, result } = await desk.request('post/render', { engine: 'scenema', ...FIX, ...body });
    assert.equal(status, 400, JSON.stringify(result));
    assert.equal(result.error, message);
  };
  await bad({}, 'Pick what to do with the recording.');
  await bad({ fix_task: 'make_it_better' }, 'Pick what to do with the recording.');
  await bad({ fix_task: 'speed', fix_speed: '1.8' }, 'Choose a new speed from the list.');
  await bad({ fix_task: 'volume', fix_direction: 'up' }, 'Choose how many decibels from the list.');
  await bad({ fix_task: 'voice', fix_description: '  ' }, 'Describe the new voice first.');
  await bad({ fix_task: 'voice', fix_description: "one that says 'hi' instead of 'hello'" }, 'Describe only the voice. To change words, choose change words under Task.');
  const { status, result } = await desk.request('post/render', { engine: 'scenema', auk_task: 'clean_up_or_change', fix_task: 'clean_up' });
  assert.equal(status, 400);
  assert.equal(result.error, 'Import the recording you want to clean up or change.');
  assert.equal(desk.bridgeCalls.length, 0);
});

test('the guide offers Clean up or change with labelled choices, each shown only for its task, and starter buttons for each', () => {
  const { GUIDE } = booth().internals;
  const auk = GUIDE.engines.scenema;
  const what = auk.settings.find((s) => s.key === 'fix_task');
  assert.deepEqual([...what.options], require('./kadeSoundBoothTasks').TASK_IDS, 'the guide lists every task the server accepts, in order');
  assert.match(auk.settings.find((s) => s.key === 'fix_speaker').hint, new RegExp(`Works on ${require('./kadeSoundBoothTasks').MAX_SPEAKER_RANGE_S} seconds or less`));
  /* each slot's options are the module's choices, as text */
  const choices = { fix_effect: 'effect', fix_speaker: 'speaker', fix_speed: 'speed', fix_semitones: 'semitones', fix_db: 'db', fix_emotion: 'emotion', fix_sound: 'sound' };
  const T = require('./kadeSoundBoothTasks').TASKS;
  const allowed = (slot) => Object.values(T).map((t) => t.slots[slot]).find(Boolean);
  for (const [key, slot] of Object.entries(choices)) assert.deepEqual([...auk.settings.find((s) => s.key === key).options], allowed(slot).map(String), key);
  assert.deepEqual([...auk.settings.find((s) => s.key === 'fix_direction').options], ['up', 'down']);
  for (const o of what.options) assert.ok(what.labels[o], o);
  const slots = auk.settings.filter((s) => s.key.startsWith('fix_') && s.key !== 'fix_task');
  for (const s of slots) {
    assert.ok(s.label && s.hint && s.forTasks && s.forTasks.length, s.key);
    if (s.kind === 'choice') assert.ok(s.options.includes(s.default), s.key);
  }
  assert.deepEqual(Object.fromEntries(slots.map((s) => [s.key, [...s.forTasks]])), {
    fix_effect: ['remove_effect'], fix_speaker: ['keep_speaker'], fix_speed: ['speed'], fix_direction: ['pitch', 'volume'],
    fix_semitones: ['pitch'], fix_db: ['volume'], fix_emotion: ['emotion'], fix_sound: ['remove_sound'], fix_description: ['voice'],
  });
  const starters = auk.recipes.filter((r) => r.task === 'clean_up_or_change');
  assert.deepEqual([...new Set(starters.map((r) => r.fix))].sort(), [...what.options].sort(), 'one starter button for every change');
  /* the off-template free-text starters these replace are gone */
  assert.equal(auk.recipes.some((r) => r.task === 'edit' && /noise|pitch|regional accent|texture|mood|separate/i.test(r.label)), false);
});
