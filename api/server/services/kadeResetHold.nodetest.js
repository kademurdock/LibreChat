'use strict';
/* Dec 9 2026: which accounts never get a password-reset email, and how long a link lasts.
 * Run: node --test api/server/services/kadeResetHold.nodetest.js (no database). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resetHeldFor, resetLinkSeconds, TEST_SEATS } = require('./kadeResetHold');

test('family accounts may reset by email; the owner and the test seats may not', () => {
  assert.equal(resetHeldFor({ _id: '6a5ad176c1b837d2fafd4fe4', role: 'USER' }, {}), null);
  assert.equal(resetHeldFor({ _id: '6a3cba4d0b0afa92194e42f7', role: 'ADMIN' }, {}), 'owner');
  for (const id of TEST_SEATS) assert.equal(resetHeldFor({ _id: id, role: 'USER' }, {}), 'test-seat', id);
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER' }, { KADE_APP_REVIEW_USER_IDS: 'x, abc' }), 'test-seat');
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER' }, { KADE_RESET_HOLD_IDS: 'abc' }), 'listed');
  assert.equal(resetHeldFor(null, {}), null);
});

test('a link lasts an hour unless the variable says 15 minutes to a day', () => {
  assert.equal(resetLinkSeconds({}), 3600);
  assert.equal(resetLinkSeconds({ KADE_RESET_LINK_MINUTES: '15' }), 900);
  assert.equal(resetLinkSeconds({ KADE_RESET_LINK_MINUTES: '5' }), 3600);
  assert.equal(resetLinkSeconds({ KADE_RESET_LINK_MINUTES: 'soon' }), 3600);
  assert.equal(resetLinkSeconds({ KADE_RESET_LINK_MINUTES: '1440' }), 86400);
});

test('AuthService checks the hold before the cap, the token and the email', () => {
  const src = fs.readFileSync(path.join(__dirname, 'AuthService.js'), 'utf8');
  const body = src.slice(src.indexOf('const deliverPasswordReset = async'), src.indexOf('const resetPassword = async'));
  const hold = body.indexOf('resetHeldFor(user)');
  assert.ok(hold > 0, 'the hold is checked');
  assert.ok(hold < body.indexOf('resetCap().take('), 'before the cap');
  assert.ok(hold < body.indexOf('createToken('), 'before a token is made');
  assert.ok(hold < body.indexOf('sendEmail('), 'before any email');
  assert.match(body, /expiresIn: resetLinkSeconds\(\)/);
});

test('ids are matched whatever their case; the owner is held by id even without the role; phone accounts get no mail', () => {
  assert.equal(resetHeldFor({ _id: '6A3CBA4D0B0AFA92194E42F7', role: 'USER' }, {}), 'owner');
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER' }, { KADE_RESET_HOLD_IDS: 'ABC' }), 'listed');
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER' }, { NOTIFY_TEST_USER_IDS: 'abc' }), 'test-seat');
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER', email: 'p4175550101@phone.kade-ai.invalid' }, {}), 'no-mailbox');
  assert.equal(resetHeldFor({ _id: 'abc', role: 'USER', email: 'someone@example.com' }, {}), null);
});

test('resetPassword refuses a held account before it looks at any link', () => {
  const src = fs.readFileSync(path.join(__dirname, 'AuthService.js'), 'utf8');
  const body = src.slice(src.indexOf('const resetPassword = async'));
  assert.ok(body.indexOf('resetHeldFor(heldUser)') > 0);
  assert.ok(body.indexOf('resetHeldFor(heldUser)') < body.indexOf('findPasswordResetToken(userId)'));
});
