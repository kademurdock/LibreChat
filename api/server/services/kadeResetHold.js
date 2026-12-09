'use strict';
/* ----------------------------------------------------------------------------
 * PASSWORD RESET BY EMAIL: WHICH ACCOUNTS NEVER GET A LINK (Dec 9 2026).
 *
 * Email reset was switched off on Nov 29 (ALLOW_PASSWORD_RESET=false) because the
 * mailbox behind the App Review seat could not be trusted after the break-in: whoever
 * reads that mailbox could take the seat with one reset link. But with it off, the
 * family had no way back in except typing an emailed temporary password exactly, and by
 * Dec 9 nobody had managed it (Amber Lacey tried six times).
 *
 * So reset by email is back on for people, and held for the accounts where a mailbox
 * must not be the key:
 *   - the owner (role ADMIN): Kade sets her own password with her own script, and an
 *     outsider asking for links in her name now sends her nothing;
 *   - the test seats (App Review, tester, Party Test, and any id in
 *     KADE_APP_REVIEW_USER_IDS): services sign in with their stored passwords;
 *   - any id listed in KADE_RESET_HOLD_IDS (comma separated).
 * A held account gets no email and no token, and the caller hears the same words as for
 * everyone else (AuthService.requestPasswordReset answers before any of this runs).
 *
 * No '~' requires, so node --test loads it.
 * -------------------------------------------------------------------------- */

const TEST_SEATS = [
  '6a6125d73939d20b95251078', // App Review / Visibility Test (vischeck)
  '6a572e3be680dcdaadca0f04', // tester (evalclean)
  '6a69074cc74d975de21f5b2a', // Party Test (evalfixture)
];

/* The owner by id too, so a lost or changed role field cannot open her account. */
const OWNER_DEFAULT = '6a3cba4d0b0afa92194e42f7';

function listOf(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Accounts that sign in with a phone number carry a made-up address nothing can be mailed to. */
function placeholderEmail(email) {
  return /@phone\.kade-ai\.invalid$/i.test(String(email || '').trim()) || /\.invalid$/i.test(String(email || '').trim());
}

/**
 * Why this account gets no reset email, or null when it may have one.
 * @param {{ _id?: unknown, id?: unknown, role?: string } | null | undefined} user
 * @param {Record<string, string | undefined>} [env]
 * @returns {'owner' | 'test-seat' | 'listed' | 'no-mailbox' | null}
 */
function resetHeldFor(user, env = process.env) {
  if (!user) return null;
  const id = String(user._id || user.id || '').toLowerCase();
  if (String(user.role || '').toUpperCase() === 'ADMIN') return 'owner';
  if ([OWNER_DEFAULT, ...listOf(env.KADE_OWNER_USER_ID), ...listOf(env.ADMIN_USER_ID)].includes(id)) return 'owner';
  if (
    TEST_SEATS.includes(id) ||
    listOf(env.KADE_APP_REVIEW_USER_IDS).includes(id) ||
    listOf(env.NOTIFY_TEST_USER_IDS).includes(id)
  ) {
    return 'test-seat';
  }
  if (listOf(env.KADE_RESET_HOLD_IDS).includes(id)) return 'listed';
  if (user.email !== undefined && placeholderEmail(user.email)) return 'no-mailbox';
  return null;
}

/** How long a reset link lasts, in seconds. KADE_RESET_LINK_MINUTES, 15 to 1440; default 60. */
function resetLinkSeconds(env = process.env) {
  const n = Number(env.KADE_RESET_LINK_MINUTES);
  const minutes = Number.isFinite(n) && n >= 15 && n <= 1440 ? Math.floor(n) : 60;
  return minutes * 60;
}

module.exports = { resetHeldFor, resetLinkSeconds, placeholderEmail, TEST_SEATS };
