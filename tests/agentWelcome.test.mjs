import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentWelcome,
  checkWelcomeToken,
  consumedTokenFields,
  hashWelcomeToken,
  issueWelcomeToken,
  partnerCode,
  setPasswordUrl,
  welcomeTokenFields,
  WELCOME_TOKEN_TTL_HOURS,
} from '../src/lib/agentWelcome.js';

const agent = {
  id: '12',
  name: 'Coral Bay Resort',
  username: 'coralbay',
  email: 'partner@example.com',
  promoCodes: ['CORAL4471'],
};

// The mail must carry the three things the partner needs to sign in, and never
// a password: the link is how a password gets set.
test('the welcome mail carries the code, the username and a one-time link, never a password', () => {
  const record = issueWelcomeToken();
  const link = setPasswordUrl('https://www.orluxus.com', record.token);
  const mail = buildAgentWelcome({ agent, setPasswordLink: link });
  assert.equal(mail.to, 'partner@example.com');
  assert.equal(mail.code, 'CORAL4471');
  assert.equal(mail.username, 'coralbay');
  assert.ok(mail.html.includes('CORAL4471'));
  assert.ok(mail.html.includes('coralbay'));
  assert.ok(mail.html.includes(encodeURIComponent(record.token)));
  assert.ok(mail.html.includes('/agent/login'));
  assert.ok(mail.html.includes(String(WELCOME_TOKEN_TTL_HOURS)));
  assert.equal(/password:\s*\S/i.test(mail.html), false);
  assert.equal(mail.html.includes(record.token + '</'), false);
});

test('a token works once: the stored hash matches, then the link is burnt', () => {
  const record = issueWelcomeToken();
  const stored = { id: '12', ...welcomeTokenFields(record) };
  assert.equal(checkWelcomeToken(stored, { token: record.token }).ok, true);
  assert.equal(checkWelcomeToken(stored, { token: 'not-the-token' }).ok, false);
  // After setting the password the hash is cleared, so the same link is dead.
  const after = { ...stored, ...consumedTokenFields() };
  assert.equal(checkWelcomeToken(after, { token: record.token }).ok, false);
  assert.equal(after.welcomeTokenHash, null);
});

test('an expired token is refused', () => {
  const record = issueWelcomeToken({ now: new Date('2026-12-01T10:00:00Z'), ttlHours: 1 });
  const stored = { id: '12', ...welcomeTokenFields(record, new Date('2026-12-01T10:00:00Z')) };
  assert.equal(checkWelcomeToken(stored, { token: record.token, now: new Date('2026-12-01T10:30:00Z') }).ok, true);
  const later = checkWelcomeToken(stored, { token: record.token, now: new Date('2026-12-01T11:30:00Z') });
  assert.equal(later.ok, false);
  assert.equal(later.reason, 'expired');
});

test('a resend overwrites the hash, so the previous link stops working', () => {
  const first = issueWelcomeToken();
  const second = issueWelcomeToken();
  const stored = { id: '12', ...welcomeTokenFields(first) };
  const afterResend = { ...stored, ...welcomeTokenFields(second) };
  assert.equal(checkWelcomeToken(afterResend, { token: first.token }).ok, false);
  assert.equal(checkWelcomeToken(afterResend, { token: second.token }).ok, true);
  assert.notEqual(first.hash, second.hash);
  assert.equal(hashWelcomeToken(first.token), first.hash);
});

test('the partner code falls back to the account id', () => {
  assert.equal(partnerCode({ promoCodes: ['ABC123'] }), 'ABC123');
  assert.equal(partnerCode({ promoCodes: [] , id: '9' }), 'AG-9');
  assert.equal(partnerCode({ id: '9' }), 'AG-9');
  assert.equal(partnerCode({}), '');
});
