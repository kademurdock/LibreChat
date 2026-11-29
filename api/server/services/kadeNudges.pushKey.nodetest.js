/* Nov 29 2026: the web-push key pair was replaced after the break-in. A subscription row keeps the
 * server key it was made with; sending only uses rows made with the current key, and the cleanup
 * after boot removes the rest (rows from another key, and rows from before rows kept one).
 * Plain node:test with stubs (no Mongo, no network):
 *   node --test api/server/services/kadeNudges.pushKey.nodetest.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('./kadeNudges'), 'utf8');

function stubSubs(rows) {
  const matches = (row, filter) =>
    Object.entries(filter).every(([k, cond]) =>
      cond && typeof cond === 'object' && '$ne' in cond ? row[k] !== cond.$ne : row[k] === cond,
    );
  return {
    rows,
    find: (filter) => ({ lean: async () => rows.filter((r) => matches(r, filter)).map((r) => ({ ...r })) }),
    async deleteMany(filter) {
      const before = rows.length;
      for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i], filter)) rows.splice(i, 1);
      return { deletedCount: before - rows.length };
    },
    async deleteOne({ _id }) {
      const i = rows.findIndex((r) => r._id === _id);
      if (i >= 0) rows.splice(i, 1);
      return { deletedCount: i >= 0 ? 1 : 0 };
    },
  };
}

function load(rows, { key = 'NEWKEY', configured = true } = {}) {
  const sent = [];
  const logs = [];
  const context = {
    KadePushSub: stubSubs(rows),
    pushConfigured: configured,
    webpush: { sendNotification: async (sub) => sent.push(sub.endpoint) },
    logger: { info: (l) => logs.push(l), warn: (l) => logs.push(l) },
    process: { env: { KADE_VAPID_PUBLIC_KEY: key } },
    isTestUser: () => false,
    JSON,
    String,
  };
  vm.createContext(context);
  vm.runInContext(
    source.slice(source.indexOf('function currentVapidKey('), source.indexOf('// Keep review/demo seats isolated')) +
      source.slice(source.indexOf('async function sendPushToUser('), source.indexOf('/* Nov 11 2026: `agentId`')),
    context,
  );
  return { context, sent, logs };
}

const rows = () => [
  { _id: 1, userId: 'u', vapidKey: 'NEWKEY', subscription: { endpoint: 'e-new' } },
  { _id: 2, userId: 'u', vapidKey: 'OLDKEY', subscription: { endpoint: 'e-old' } },
  { _id: 3, userId: 'u', subscription: { endpoint: 'e-before-keys' } },
  { _id: 4, userId: 'other', vapidKey: 'NEWKEY', subscription: { endpoint: 'e-other' } },
];

test('sending uses only the rows made with the current key', async () => {
  const { context, sent } = load(rows());
  assert.equal(await context.sendPushToUser('u', { title: 't', body: 'b' }), 1);
  assert.deepEqual(sent, ['e-new']);
});

test('the cleanup removes rows from another key and rows from before rows kept one', async () => {
  const r = rows();
  const { context, logs } = load(r);
  assert.equal(await context.pruneStalePushSubs(), 2);
  assert.deepEqual(r.map((x) => x._id), [1, 4]);
  assert.match(logs.join('\n'), /removed 2 push subscription/);
  assert.equal(await context.pruneStalePushSubs(), 0, 'a second run finds nothing');
});

test('with push not configured, or no key set, the cleanup removes nothing', async () => {
  const a = rows();
  assert.equal(await load(a, { configured: false }).context.pruneStalePushSubs(), 0);
  assert.equal(a.length, 4);
  const b = rows();
  assert.equal(await load(b, { key: '' }).context.pruneStalePushSubs(), 0);
  assert.equal(b.length, 4);
});
