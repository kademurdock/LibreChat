'use strict';
/* Nov 29 2026: the site replaced its web-push key pair after the break-in. A browser subscription
 * made with the old key can never deliver again (and the old key is in other hands), so the
 * Notifications page drops it, says plainly that push needs turning on again, and the button
 * subscribes with the new key, telling the server which key it used.
 * Plain node:test, no browser: the page's own script runs against small stand-ins.
 * Run: node --test api/server/routes/kadePages.pushKey.nodetest.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { notificationsHtml } = require('./kadePages');

const NEW_KEY = Buffer.alloc(65, 7).toString('base64url');
const OLD_KEY = Buffer.alloc(65, 9).toString('base64url');
const keyText = (k) => (k ? Buffer.from(new Uint8Array(k)).toString('base64url') : null);

function pageScript() {
  const all = [...notificationsHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  return all[all.length - 1][1];
}

function element(id) {
  const handlers = {};
  return {
    id,
    textContent: '',
    innerHTML: '',
    className: '',
    hidden: id === 'btn-push-off',
    disabled: false,
    value: '',
    checked: false,
    style: {},
    handlers,
    addEventListener(type, fn) {
      handlers[type] = fn;
    },
    appendChild() {},
    setAttribute() {},
    removeAttribute() {},
    focus() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
}

/** A browser with one push subscription (or none). `reportsKey: false` is a browser that cannot
 * say which key an existing subscription was made with. */
function browser({ subKey = null, reportsKey = true } = {}) {
  const log = [];
  const posts = [];
  const els = {};
  const state = { sub: null };
  const makeSub = (key) => ({
    endpoint: 'https://push.example.invalid/' + (key || 'x').slice(0, 6),
    key,
    options: { applicationServerKey: reportsKey && key ? Uint8Array.from(Buffer.from(key, 'base64url')).buffer : null },
    async unsubscribe() {
      log.push('unsubscribe ' + (key === OLD_KEY ? 'old' : 'new'));
      state.sub = null;
      return true;
    },
    toJSON() {
      return { endpoint: this.endpoint, keys: { p256dh: 'p', auth: 'a' } };
    },
  });
  if (subKey) state.sub = makeSub(subKey);
  const pushManager = {
    async getSubscription() {
      return state.sub;
    },
    async subscribe(opts) {
      const want = keyText(opts.applicationServerKey);
      if (state.sub && state.sub.key !== want) {
        const err = new Error('A subscription with a different applicationServerKey already exists');
        err.name = 'InvalidStateError';
        throw err;
      }
      log.push('subscribe ' + (want === NEW_KEY ? 'new' : 'other'));
      state.sub = state.sub || makeSub(want);
      return state.sub;
    },
  };
  const json = (body, ok = true) => ({ ok, json: async () => body, text: async () => JSON.stringify(body) });
  const fetch = async (url, init = {}) => {
    if (url === '/api/auth/refresh') return json({ token: 't' });
    if (url === '/api/kade/nudges/config') return json({ pushConfigured: true, vapidPublicKey: NEW_KEY });
    if (url === '/api/kade/nudges/prefs') return json({ prefs: {}, pushSubscriptions: 0, recent: [] });
    if (url === '/api/kade/nudges/subscribe') {
      posts.push(JSON.parse(init.body));
      return json({ ok: true });
    }
    return json({});
  };
  const document = {
    getElementById: (id) => els[id] || (els[id] = element(id)),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => element(tag),
    createTextNode: (text) => ({ textContent: String(text) }),
  };
  const context = {
    document,
    fetch,
    atob,
    btoa,
    console,
    setTimeout,
    clearTimeout,
    Notification: { requestPermission: async () => 'granted', permission: 'granted' },
    navigator: { serviceWorker: { ready: Promise.resolve({ pushManager }) } },
    location: { href: 'https://example.invalid/notifications', search: '' },
  };
  context.window = context;
  context.window.PushManager = function PushManager() {};
  vm.createContext(context);
  return { context, els, log, posts, state };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

async function open(opts) {
  const b = browser(opts);
  vm.runInContext(pageScript(), b.context);
  await settle();
  return b;
}

test('a subscription made with the old key is dropped on opening the page, and the page says so', async () => {
  const b = await open({ subKey: OLD_KEY });
  assert.deepEqual(b.log, ['unsubscribe old']);
  assert.equal(b.state.sub, null);
  assert.match(b.els['push-state'].textContent, /needs turning on again/);
  assert.equal(b.posts.length, 0, 'nothing is registered until the person presses the button');
});

test('the button then subscribes with the new key and tells the server which key it used', async () => {
  const b = await open({ subKey: OLD_KEY });
  await b.els['btn-push'].handlers.click();
  await settle();
  assert.deepEqual(b.log, ['unsubscribe old', 'subscribe new']);
  assert.equal(b.posts.length, 1);
  assert.equal(b.posts[0].vapidKey, NEW_KEY);
  assert.ok(b.posts[0].subscription.endpoint);
  assert.match(b.els.status.textContent, /Push is on for this device/);
});

test('a browser that cannot report the old key: the refusal drops the old one and the retry works', async () => {
  const b = await open({ subKey: OLD_KEY, reportsKey: false });
  assert.deepEqual(b.log, [], 'with no key to compare, opening the page changes nothing');
  assert.match(b.els['push-state'].textContent, /Push is ON/);
  await b.els['btn-push'].handlers.click();
  await settle();
  assert.deepEqual(b.log, ['unsubscribe old', 'subscribe new']);
  assert.equal(b.posts.length, 1);
  assert.equal(b.posts[0].vapidKey, NEW_KEY);
});

test('a subscription already made with the current key is left alone', async () => {
  const b = await open({ subKey: NEW_KEY });
  assert.deepEqual(b.log, []);
  assert.match(b.els['push-state'].textContent, /Push is ON/);
  assert.equal(b.els['btn-push-off'].hidden, false);
});

test('no subscription at all: nothing is dropped and the plain message shows', async () => {
  const b = await open({});
  assert.deepEqual(b.log, []);
  assert.match(b.els['push-state'].textContent, /not set up on this device yet/);
});
