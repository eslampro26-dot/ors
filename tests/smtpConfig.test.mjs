import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSmtp,
  encryptSecret,
  decryptSecret,
  maskEmail,
  secureForPort,
  publicSmtpView,
} from '../src/lib/smtpConfig.js';

// The admin saves an SMTP account in the panel. These tests pin the rule that
// decides which account actually sends mail, because getting it wrong either
// stops booking email or silently ignores what the admin saved.

const envAccount = { SMTP_HOST: 'smtp.env.test', SMTP_PORT: '587', SMTP_USER: 'env@test', SMTP_PASS: 'envpass' };

test('an active saved account wins over the server environment', () => {
  const stored = { active: true, host: 'smtp.gmail.com', port: 465, user: 'saved@test', pass: 'savedpass' };
  const r = resolveSmtp({ stored, env: envAccount });
  assert.equal(r.source, 'admin');
  assert.equal(r.host, 'smtp.gmail.com');
  assert.equal(r.user, 'saved@test');
  assert.equal(r.pass, 'savedpass');
  assert.equal(r.secure, true);
});

test('a saved but inactive account leaves the environment in charge', () => {
  const stored = { active: false, host: 'smtp.gmail.com', port: 465, user: 'saved@test', pass: 'savedpass' };
  const r = resolveSmtp({ stored, env: envAccount });
  assert.equal(r.source, 'env');
  assert.equal(r.user, 'env@test');
  assert.equal(r.port, 587);
  assert.equal(r.secure, false);
});

test('an active account with no password falls back instead of breaking mail', () => {
  const stored = { active: true, host: 'smtp.gmail.com', port: 465, user: 'saved@test', pass: '' };
  const r = resolveSmtp({ stored, env: envAccount });
  assert.equal(r.source, 'env');
});

test('legacy settings fields are the last resort before giving up', () => {
  const r = resolveSmtp({ stored: null, env: {}, settings: { smtpHost: 'smtp.old', smtpPort: '465', smtpUser: 'old@test', smtpPass: 'oldpass' } });
  assert.equal(r.source, 'settings');
  assert.equal(r.host, 'smtp.old');
  assert.equal(r.secure, true);
});

test('nothing configured returns null so the caller can report it', () => {
  assert.equal(resolveSmtp({ stored: null, env: {}, settings: {} }), null);
});

test('the sender name falls back rather than going out blank', () => {
  const stored = { active: true, host: 'h', port: 465, user: 'u@test', pass: 'p' };
  const r = resolveSmtp({ stored, env: {} });
  assert.equal(r.fromName, 'ORLUXUS');
  assert.equal(r.fromEmail, 'u@test');
});

test('465 means implicit SSL and 587 does not', () => {
  assert.equal(secureForPort(465), true);
  assert.equal(secureForPort(587), false);
});

test('the saved password round-trips through encryption', () => {
  process.env.API_SECRET_TOKEN = 'test-secret-value';
  const blob = encryptSecret('app-password-123');
  assert.equal(typeof blob.ct, 'string');
  assert.ok(!JSON.stringify(blob).includes('app-password-123'));
  assert.equal(decryptSecret(blob), 'app-password-123');
});

test('an unreadable ciphertext reads as no password instead of throwing', () => {
  process.env.API_SECRET_TOKEN = 'test-secret-value';
  const blob = encryptSecret('app-password-123');
  process.env.API_SECRET_TOKEN = 'a-different-secret';
  assert.equal(decryptSecret(blob), '');
  assert.equal(decryptSecret(null), '');
  assert.equal(decryptSecret({}), '');
});

test('the admin view never carries the password', () => {
  const stored = { active: true, host: 'h', port: 465, user: 'u@test', pass: 'secret', hasPassword: true };
  const view = publicSmtpView(stored, resolveSmtp({ stored, env: {} }));
  const json = JSON.stringify(view);
  assert.ok(!json.includes('"secret"'));
  assert.equal(view.saved.hasPassword, true);
});

test('the environment account is shown masked to the admin', () => {
  const view = publicSmtpView(null, resolveSmtp({ stored: null, env: envAccount }));
  assert.equal(view.effective.user, maskEmail('env@test'));
  assert.ok(view.effective.user.includes('***'));
});
