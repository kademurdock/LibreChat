'use strict';
/* Dec 9 2026: Seed Audio 1.0 -> 1.5 (kadeSeedAudio.js). No network and no packages:
 * the model each take runs on, its price, the request it is sent, and the money held for it.
 * Run: node --test api/server/services/kadeSeedAudio.nodetest.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const seed = require('./kadeSeedAudio');

const NEW = seed.SEED_MODELS['1.5'];
const OLD = seed.SEED_MODELS['1.0'];
const LINE = 'Mara (warm, tired) says, quietly: "I kept the porch light on for you."';

test('the default is Seed Audio 1.5 at fifteen cents a minute, at fal\'s own address', () => {
  const m = seed.seedDefault({});
  assert.equal(m.version, '1.5');
  assert.equal(seed.seedUrl(m), 'https://fal.run/bytedance/seed-audio-1.5/text-to-audio');
  assert.equal(m.usdPerMin, 0.15);
  assert.equal(m.usageModel, 'seed-audio-1.5');
  assert.equal(seed.seedCost(60, m), 0.15);
  assert.equal(seed.seedCost(120, m), 0.3);
  assert.equal(seed.seedCost(120, OLD), 0.375, 'the old price is still the old price');
});

test('one switch goes back: KADE_SEED_AUDIO_MODEL=1.0 sends every take to 1.0', () => {
  for (const value of ['1.0', '1', 'seed-audio-1.0', 'bytedance/seed-audio-1.0', ' 1.0 ']) {
    const env = { KADE_SEED_AUDIO_MODEL: value };
    assert.equal(seed.seedDefault(env).version, '1.0', value);
    const plan = seed.seedPlan({ prompt: LINE }, env);
    assert.equal(plan.model.version, '1.0');
    assert.equal(plan.why, 'switch');
    assert.equal(seed.seedUrl(plan.model), 'https://fal.run/bytedance/seed-audio-1.0');
  }
  for (const value of ['', '1.5', 'bytedance/seed-audio-1.5/text-to-audio', 'banana']) {
    assert.equal(seed.seedDefault({ KADE_SEED_AUDIO_MODEL: value }).version, '1.5', `"${value}" is the new model`);
  }
});

test('a take with a spoken line goes to 1.5; a preset voice or no spoken line stays on 1.0', () => {
  assert.deepEqual(seed.seedPlan({ prompt: LINE }, {}), { model: NEW, why: null });
  assert.deepEqual(seed.seedPlan({ prompt: LINE, clips: 2 }, {}), { model: NEW, why: null });
  assert.deepEqual(seed.seedPlan({ prompt: LINE, voice: 'kian_en_zh' }, {}), { model: OLD, why: 'preset' });
  assert.deepEqual(seed.seedPlan({ prompt: LINE, voice: 'kian_en_zh', clips: 1 }, {}), { model: NEW, why: null }, 'a clip beats a preset, so nothing is lost on 1.5');
  assert.deepEqual(seed.seedPlan({ prompt: 'Someone walking a long way across a gravel lot, boots, no voices.' }, {}), { model: OLD, why: 'no-words' });
  assert.deepEqual(seed.seedPlan({ prompt: 'Continue @Audio1 for thirty more seconds in the same room.', clips: 1 }, {}), { model: OLD, why: 'no-words' });
  /* the kill switch for the two exceptions */
  const all = { KADE_SEED_AUDIO_KEEP_ON_10: '0' };
  assert.equal(seed.seedPlan({ prompt: 'Rain on a tin roof.' }, all).model.version, '1.5');
  assert.equal(seed.seedPlan({ prompt: LINE, voice: 'kian_en_zh' }, all).model.version, '1.5');
});

test('what counts as a spoken line', () => {
  const yes = [
    LINE,
    'Emma (teenage, soft, shy) lowers her voice: “I still haven’t finished.”',
    'Harlan Pike says, evenly: "Good evening, city."',
    "Read with a gentle, restrained female English voice: 'The sea surface is calm today.' Use a slightly slow speaking rate.",
    'A woman sings softly, "goodnight, little house, goodnight."',
    '[Setting: a diner]\nPat: "More coffee, hon?"',
    'ナレーター：「今日は海が静かです。」',
  ];
  for (const p of yes) assert.equal(seed.hasSpokenLine(p), true, p);
  const no = [
    '',
    'Someone walking a long way across a gravel lot.',
    'A screen door "slap", then a zipper "zzzip".',
    '[Sound: a bell "ring-a-ling" fading from near to far]',
    '[Setting: a storm cellar: "pat-pat" on the door]',
    "A bird calls over the lake; it's dawn and the dock doesn't creak.",
    'The crowd says nothing. A man can\'t stop coughing.',
    'A long bed of rain: steady, no events, loopable.',
    '[5.5s:8.0s] Maya! Wait.',
  ];
  for (const p of no) assert.equal(seed.hasSpokenLine(p), false, p);
});

test('the request each model is sent', () => {
  const body = { prompt: 'Marcus (the actor is @Audio1) says: "Welcome back." Then @Audio2 laughs.', output_format: 'wav', sample_rate: 48000, speed: 1.1, voice: 'kian_en_zh', multilingual: true, audio_urls: ['a', 'b', 'c', 'd'] };
  const old = seed.seedBody(OLD, body);
  assert.deepEqual(old, { ...body, audio_urls: ['a', 'b', 'c'] }, '1.0 gets what it always got, three clips at most');
  const fresh = seed.seedBody(NEW, body);
  assert.equal('voice' in fresh, false, '1.5 has no preset voices');
  assert.equal('multilingual' in fresh, false, '1.5 has no multilingual field');
  assert.equal(fresh.prompt, 'Marcus (the actor is reference 1) says: "Welcome back." Then reference 2 laughs.');
  assert.deepEqual(fresh.audio_urls, ['a', 'b', 'c']);
  assert.deepEqual([fresh.output_format, fresh.sample_rate, fresh.speed], ['wav', 48000, 1.1]);
  assert.equal(body.prompt.includes('@Audio1'), true, 'the caller\'s own body is not changed');
  assert.equal(body.voice, 'kian_en_zh');
});

test('nothing was raised: 2,048 characters and three clips a take on both models', () => {
  for (const m of [NEW, OLD]) {
    assert.equal(m.takeChars, 2048);
    assert.equal(m.takeClips, 3);
  }
  assert.equal(seed.SEED_TAKE_CHARS, 2048);
  assert.ok(NEW.providerChars >= NEW.takeChars && NEW.providerClips >= NEW.takeClips, 'and that is inside what fal takes');
});

test('the money held before a take: two minutes, or the length the prompt asks for, never past what the model can make', () => {
  assert.equal(seed.seedGateMinutes(LINE, NEW), 2);
  assert.equal(seed.seedGateUSD(LINE, NEW), 0.3);
  assert.equal(seed.seedGateUSD(LINE, OLD), 0.375, 'what the chat tool held before Dec 9 2026');
  assert.equal(seed.seedGateMinutes('A five minute radio play. ' + LINE, NEW), 5);
  assert.equal(seed.seedGateUSD('A five-minute radio play. ' + LINE, NEW), 0.75);
  assert.equal(seed.seedGateMinutes('Make it 4.5 minutes. ' + LINE, NEW), 5);
  assert.equal(seed.seedGateMinutes('Twenty minutes, or 30 minutes if you can. ' + LINE, NEW), 6, 'capped at the longest clip 1.5 makes');
  assert.equal(seed.seedGateUSD('30 minutes. ' + LINE, NEW), 0.9);
  assert.equal(seed.seedGateMinutes('A 240 second scene. ' + LINE, NEW), 4);
  assert.equal(seed.seedGateMinutes('A 15-second ident. ' + LINE, NEW), 2, 'never under two');
  assert.equal(seed.seedGateMinutes('A five minute radio play.', OLD), 2, '1.0 cannot make more than two');
  assert.equal(seed.seedGateMinutes('[5.5s:8.0s] "Maya! Wait."', NEW), 2, 'a timestamp is not a length');
  assert.equal(seed.seedGateMinutes('Mara (tired) says: "I\'ll be back in ten minutes." Eli: “Give me five minutes.”', NEW), 2, 'somebody saying a length is not a length');
});

test('the length a script asks for, for the Sound Booth\'s quote', () => {
  assert.equal(seed.seedAskedSeconds(LINE, NEW), 0, 'none named');
  assert.equal(seed.seedAskedSeconds('[Three minutes of storm on a tin roof, then the line]\n' + LINE, NEW), 180);
  assert.equal(seed.seedAskedSeconds('[A 15-second station ident]\n' + LINE, NEW), 15);
  assert.equal(seed.seedAskedSeconds('[Ten minutes of rain]\n' + LINE, NEW), 360, 'never more than 1.5 can make');
  assert.equal(seed.seedAskedSeconds('[Ten minutes of rain]', OLD), 120, 'never more than 1.0 can make');
  assert.equal(seed.seedAskedSeconds('Mara says: "I\'ll be back in ten minutes."', NEW), 0);
  /* Dec 9 2026 (review): fal's own 1.5 example quotes the line in single quotes; a length said aloud there is not a length either. */
  assert.equal(seed.seedAskedSeconds("Pat says: 'Back in six minutes, I promise.'", NEW), 0);
  assert.equal(seed.seedAskedSeconds("Pat says: 'I can't stay ten minutes.' Eli: ‘I’ll give you five minutes.’", NEW), 0);
  assert.equal(seed.seedGateUSD("Pat says: 'Back in six minutes, I promise.'", NEW), 0.3);
  assert.equal(seed.seedAskedSeconds("[Three minutes of '90s radio static]\nPat says: 'Hello there.'", NEW), 180, 'an apostrophe in the directions does not hide the length');
  assert.equal(seed.seedAskedSeconds("The boys' band plays for 4 minutes. Pat says: 'Hello there.'", NEW), 240);
});
