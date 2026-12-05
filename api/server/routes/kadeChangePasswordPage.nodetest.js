/* Dec 5 2026: the website's Change your password page (kadePages changePasswordHtml).
 * Run: node --test api/server/routes/kadeChangePasswordPage.nodetest.js (no network, no database). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const pages = require('./kadePages');

const html = pages.changePasswordHtml;

test('the page posts to the existing signed-in route, with the cookie, and keeps nothing unfilled', () => {
  assert.equal(typeof html, 'string');
  assert.match(html, /fetch\('\/api\/auth\/changePassword',\{method:'POST',credentials:'include'/);
  assert.match(html, /fetch\('\/api\/auth\/refresh',\{method:'POST',credentials:'include'/);
  assert.doesNotMatch(html, /\$\{/, 'no template placeholder left in the page');
  assert.doesNotMatch(html, /undefined/);
});

test('every field has a label and the right autocomplete, and status changes are announced', () => {
  for (const id of ['cur', 'pw1', 'pw2', 'show']) assert.match(html, new RegExp('<label[^>]*for="' + id + '"'), id);
  assert.match(html, /id="cur"[^>]*autocomplete="current-password"/);
  assert.match(html, /id="pw1"[^>]*autocomplete="new-password"/);
  assert.match(html, /id="pw2"[^>]*autocomplete="new-password"/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.match(html, /<html lang="en">/);
});

test('the You page links to it', () => {
  assert.match(pages.youHtml, /href="\/change-password"/);
});

test('the inline script compiles (a stray quote or placeholder would break the page)', () => {
  const vm = require('node:vm');
  const scripts = html.split('<script>');
  const js = scripts[scripts.length - 1].split('</script>')[0];
  assert.ok(js.includes("fetch('/api/auth/changePassword'"));
  new vm.Script(js);
});

test('the password fields never autocorrect or capitalize, and the page does not promise a sign-out it cannot keep', () => {
  for (const id of ['cur', 'pw1', 'pw2']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*autocapitalize="none" autocorrect="off" spellcheck="false"'), id);
  }
  assert.match(html, /id="who"[^>]*autocomplete="username"[^>]*hidden/);
  assert.doesNotMatch(html, /signs you out everywhere/);
  assert.match(html, /href="\/reset-by-phone"/);
});

test('errors take focus and name the field; signing in comes back here', () => {
  assert.match(html, /<p id="err" class="err" tabindex="-1" hidden><\/p>/);
  assert.match(html, /errEl\.focus\(\)/);
  assert.match(html, /setAttribute\('aria-invalid','true'\)/);
  assert.match(html, /href="\/login\?redirect_to=%2Fchange-password"/);
  assert.ok(html.indexOf('id="show"') < html.indexOf('id="cur"'), 'the show-passwords box comes before the fields');
  assert.doesNotMatch(html, /\.status\.err/, 'errors use the shared, high-contrast colours');
});
