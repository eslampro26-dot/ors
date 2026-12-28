import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPartnerWelcome, partnerWelcomeSubject, partnerFirstName, PARTNER_WELCOME_FROM_NAME } from '../src/lib/partnerWelcome.js';

// The welcome mail a new partner gets. It is built in one place so the admin
// preview and the real send can never disagree, and it carries no password.
test('the welcome mail greets the partner in both languages and carries no password', () => {
  const mail = buildPartnerWelcome({
    partner: {
      nameEn: 'Coral Bay Resort',
      nameAr: 'منتجع كورال باي',
      cityLabelEn: 'Hurghada',
      cityLabelAr: 'الغردقة',
      categoryLabelEn: 'Luxury Resort & Hotel',
      categoryLabelAr: 'فندق ومنتج فاخر',
      contactEmail: 'partner@example.com',
    },
  });
  assert.ok(mail.subject.includes('Coral'));
  assert.ok(mail.html.includes('Coral Bay Resort'));
  assert.ok(mail.html.includes('منتجع كورال باي'));
  assert.ok(mail.html.includes('Hurghada'));
  assert.ok(mail.html.includes('info@orluxus.com'));
  assert.equal(mail.to, 'partner@example.com');
  assert.equal(mail.fromName, 'ORLUXUS Team');
  // No credentials, and no set-password link: partners have no login to set up.
  assert.equal(/password|passcode|set-password|كلمة المرور/i.test(mail.html), false);
});

test('a name with markup cannot break the mail', () => {
  const mail = buildPartnerWelcome({ partner: { nameEn: '<script>alert(1)</script>', nameAr: 'شريك' } });
  assert.equal(mail.html.includes('<script>'), false);
  assert.ok(mail.html.includes('&lt;script&gt;'));
});

test('a partner with no email yields no recipient, so nothing is sent', () => {
  const mail = buildPartnerWelcome({ partner: { nameEn: 'No Mail Partner' } });
  assert.equal(mail.to, '');
});

test('the subject and greeting fall back when a name is missing', () => {
  assert.equal(partnerWelcomeSubject({}), 'Welcome to ORLUXUS');
  assert.equal(partnerFirstName({ nameEn: 'Blue Marine Diving Center' }), 'Blue');
  assert.equal(PARTNER_WELCOME_FROM_NAME, 'ORLUXUS Team');
});
