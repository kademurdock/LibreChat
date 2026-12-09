/* Dec 9 2026: fal_studio generate_audio moved from Seed Audio 1.0 to 1.5.
 * The real FalAI.js and the real services/kadeSeedAudio.js run here; fal, the database and the
 * usage log are stand-ins, so nothing is spent and no model is called.
 *
 * What is proven: the address and the request each kind of clip is sent, the price it is logged
 * at, the money held before it runs, what the reply says, and the one switch that goes back.
 *
 * Run: node --test api/app/clients/tools/structured/FalAI.seedAudio.nodetest.js
 */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { stubModules } = require('../../../../test/kadeFakeMongo.cjs');

let posts = [];
let usage = [];
let assets = [];
let seconds = 60;

const axios = {
  post: async (url, body) => {
    posts.push({ url, body });
    return { data: { audio: { url: 'https://media.invalid/clip.wav', duration: seconds } } };
  },
  get: async () => {
    throw new Error('no download in this test');
  },
};

stubModules({
  axios,
  mongoose: { connection: {}, models: {}, Types: { ObjectId: class {} } },
  '@librechat/api': { falStudioSchema: { type: 'object' }, falNarrationInstructions: '' },
  '@librechat/agents/langchain/tools': { Tool: class {} },
  '@librechat/data-schemas': { logger: { warn() {}, info() {}, error() {} } },
  '~/models/kadeUsage': {
    logKadeUsage: async (row) => usage.push(row),
    KadeUsage: {},
    priceFactorForUser: async () => 1,
    refundUsageOnce: async () => {},
  },
  '~/models/kadeAsset': { logKadeAsset: async (row) => assets.push(row), KadeAsset: {} },
  '~/server/services/kadeRealCost': { userPriceFactor: () => 1, payerFromReq: () => null },
  '~/server/services/kadeSpendGate': {},
  '~/server/services/kadeSeedAudio': require(path.join(__dirname, '../../../../server/services/kadeSeedAudio')),
});

process.env.KADE_FAL_MONTHLY_CAP_USD = '0';
process.env.FAL_KEY = 'test-only';
const FalAI = require('./FalAI');

const NEW_URL = 'https://fal.run/bytedance/seed-audio-1.5/text-to-audio';
const OLD_URL = 'https://fal.run/bytedance/seed-audio-1.0';
const LINE = 'Mara (warm, tired) says, quietly: "I kept the porch light on for you."';

/* No user id: the clip lookups and the reference trim both stand down, so only the call to fal is exercised. */
function tool() {
  const t = new FalAI({ override: true });
  t.held = [];
  t.checkBudget = async (usd) => {
    t.held.push(usd);
    return null;
  };
  return t;
}

beforeEach(() => {
  posts = [];
  usage = [];
  assets = [];
  seconds = 60;
  delete process.env.KADE_SEED_AUDIO_MODEL;
  delete process.env.KADE_SEED_AUDIO_KEEP_ON_10;
});

test('a clip with a quoted line is made by Seed Audio 1.5, at fifteen cents a minute', async () => {
  const t = tool();
  const out = await t._call({ action: 'generate_audio', prompt: LINE, speed: 1.2 });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, NEW_URL);
  assert.deepEqual(posts[0].body, { prompt: LINE, output_format: 'wav', sample_rate: 48000, speed: 1.2 });
  assert.deepEqual(t.held, [0.3], 'two minutes of 1.5 is held, where two minutes of 1.0 ($0.375) was');
  assert.equal(usage[0].costUSD, 0.15);
  assert.equal(usage[0].metadata.model, 'seed-audio-1.5');
  assert.equal(assets[0].model, 'seed-audio-1.5');
  assert.match(out, /Seed Audio 1\.5 clip — 1:00 long \(~\$0\.150\)/);
  assert.doesNotMatch(out, /older Seed Audio 1\.0/);
});

test('reference clips ride along to 1.5, and @Audio1 is sent as its own wording', async () => {
  const t = tool();
  await t._call({ action: 'generate_audio', prompt: 'Marcus (the actor is @Audio1) says: "Welcome back, everyone."', audio_urls: ['https://clips.invalid/a.wav'], voice: 'kian_en_zh' });
  assert.equal(posts[0].url, NEW_URL);
  assert.equal(posts[0].body.prompt, 'Marcus (the actor is reference 1) says: "Welcome back, everyone."');
  assert.deepEqual(posts[0].body.audio_urls, ['https://clips.invalid/a.wav']);
  assert.equal('voice' in posts[0].body, false, 'a clip beats a preset, as before');
});

test('a prompt that asks for a longer clip has more held before it runs', async () => {
  const t = tool();
  await t._call({ action: 'generate_audio', prompt: 'A five minute radio play. ' + LINE });
  assert.deepEqual(t.held, [0.75]);
  seconds = 300;
  const out = await tool()._call({ action: 'generate_audio', prompt: 'A five minute radio play. ' + LINE });
  assert.match(out, /5:00 long \(~\$0\.750\)/, 'and a five-minute clip is charged for five minutes');
});

test('a sound effect with no quoted line is still made by Seed Audio 1.0, at its own price, and the reply says so', async () => {
  const t = tool();
  const prompt = 'Someone walking a long way across a gravel lot in boots, a dog far off.';
  const out = await t._call({ action: 'generate_audio', prompt });
  assert.equal(posts[0].url, OLD_URL);
  assert.equal(posts[0].body.prompt, prompt);
  assert.deepEqual(t.held, [0.375], 'what was held before Dec 9 2026');
  assert.equal(usage[0].costUSD, 0.188);
  assert.equal(usage[0].metadata.model, 'seed-audio-1.0');
  assert.equal(usage[0].metadata.keptOn, 'no-words');
  assert.match(out, /Seed Audio 1\.0 clip — 1:00 long \(~\$0\.188\)/);
  assert.match(out, /Made with the older Seed Audio 1\.0 because the prompt has no quoted line/);
});

test('a preset voice is still made by Seed Audio 1.0, with the voice sent', async () => {
  const t = tool();
  const out = await t._call({ action: 'generate_audio', prompt: LINE, voice: 'kian_en_zh' });
  assert.equal(posts[0].url, OLD_URL);
  assert.equal(posts[0].body.voice, 'kian_en_zh');
  assert.equal(usage[0].metadata.model, 'seed-audio-1.0');
  assert.match(out, /because it uses a preset voice/);
  /* a voice that is not one of the presets was never sent, and is not a reason to stay on 1.0 */
  posts = [];
  await tool()._call({ action: 'generate_audio', prompt: LINE, voice: 'not-a-voice' });
  assert.equal(posts[0].url, NEW_URL);
  assert.equal('voice' in posts[0].body, false);
});

test('a long script is split at 2,048 characters as before, and all its parts use one model', async () => {
  const t = tool();
  const long = Array.from({ length: 40 }, (_, i) => `Pat (dry, quick) says: "This is line number ${i} of a script that runs long on purpose."`).join('\n\n');
  assert.ok(long.length > 2048 && long.length < 10000);
  const out = await t._call({ action: 'generate_audio', prompt: long, long_form: true });
  assert.ok(posts.length >= 2);
  for (const post of posts) {
    assert.equal(post.url, NEW_URL);
    assert.ok(post.body.prompt.length <= 2048, 'no part is longer than one take');
  }
  assert.deepEqual(t.held, [0.3 * posts.length], 'two minutes of 1.5 held for each part');
  assert.match(out, /You asked for the full piece/);

  /* plain prose with no quoted line: the whole script stays on 1.0 */
  posts = [];
  const prose = 'The rain kept on through the night and nobody on the street said a word about it. '.repeat(40);
  const t2 = tool();
  await t2._call({ action: 'generate_audio', prompt: prose });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, OLD_URL);
  assert.deepEqual(t2.held, [0.375]);
});

test('KADE_SEED_AUDIO_MODEL=1.0 goes back: every clip on 1.0, at $0.1875, and the tool says 1.0', async () => {
  process.env.KADE_SEED_AUDIO_MODEL = '1.0';
  const t = tool();
  const out = await t._call({ action: 'generate_audio', prompt: LINE });
  assert.equal(posts[0].url, OLD_URL);
  assert.deepEqual(t.held, [0.375]);
  assert.equal(usage[0].costUSD, 0.188);
  assert.match(out, /Seed Audio 1\.0 clip/);
  assert.doesNotMatch(out, /older Seed Audio/);
  assert.match(t.description_for_model, /AUDIO \(generate_audio, Seed Audio 1\.0\)/);
  assert.match(t.description_for_model, /~\$0\.19\/min \(about 19 cents a minute, 38 cents for a full 2 minutes\)/);
  assert.doesNotMatch(t.description_for_model, /Seed Audio 1\.5/);
});

test('what the characters are told about 1.5 is what 1.5 on fal does', () => {
  const d = tool().description_for_model;
  assert.match(d, /AUDIO \(generate_audio, Seed Audio 1\.5\)/);
  assert.match(d, /~\$0\.15\/min \(about 15 cents a minute, 30 cents for 2 minutes\)/);
  assert.match(d, /put every spoken or sung line in double quotes/);
  assert.match(d, /it does not edit the clip/);
  assert.match(d, /STILL MADE BY THE OLDER SEED AUDIO 1\.0, at ~\$0\.19\/min/);
  assert.match(d, /up to 2,048 characters/);
  for (const gone of [/English and Chinese only/, /inpaint/, /~2-min pass/]) assert.doesNotMatch(d, gone);
  assert.match(tool().description, /voice cloning \(Seed Audio 1\.5\)/);
  assert.match(tool().description, /audio ~\$0\.15\/minute/);
});

test('KADE_SEED_AUDIO_KEEP_ON_10=0 sends the exceptions to 1.5 too, without the fields 1.5 does not have', async () => {
  process.env.KADE_SEED_AUDIO_KEEP_ON_10 = '0';
  await tool()._call({ action: 'generate_audio', prompt: LINE, voice: 'kian_en_zh' });
  assert.equal(posts[0].url, NEW_URL);
  assert.equal('voice' in posts[0].body, false);
});
