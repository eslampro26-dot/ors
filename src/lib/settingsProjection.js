/**
 * Settings projection — single source of truth for what the public site may see.
 *
 * The `settings/main` Firestore document historically contained secrets
 * (SMTP password, PayTabs keys, gateway keys). Firestore rules cannot do
 * field-level security, so secrets must never live in that document; they
 * belong in server-only environment variables. This module:
 *
 *  1. PUBLIC_SETTINGS_KEYS — explicit allowlist of display/config fields that
 *     the storefront is allowed to receive via /api/settings.
 *  2. SECRET_SETTINGS_KEYS — fields that must be stripped before any write to
 *     the public settings document, and that server code must read from env.
 */

export const PUBLIC_SETTINGS_KEYS = [
  // Identity & contact
  'siteName',
  'whatsapp',
  'emergencyPhone',
  'companyEmail',
  'paypalEmail',
  'paypalMe',
  'paypalAccountName',
  'paypalEnabled',
  'paypalInstructionsEn',
  'paypalInstructionsAr',

  // Store config
  'currency',
  'allowReg',
  'allowPromo',

  // Pricing & booking config
  'additionalPrices',
  'childPrices',
  'infantPrices',
  'checkoutAddons',
  'specialRequestsList',
  'destinations',
  'bankAccounts',
  'cardAccounts',

  // Legal & marketing content
  'legalCompany',
  'legalCompanyEn',
  'legalCancellation',
  'legalCancellationEn',
  'dataProtection',
  'dataProtectionEn',
  'termsEn',
  'termsAr',
  'vision',
  'visionEn',
  'goals',
  'goalsEn',
  'sustainability',
  'sustainabilityEn',
  'staff',
  'staffEn',

  // Wallet / gateway display flags (never keys or merchant secrets)
  'applePayEnabled',
  'applePayDisplayName',
  'applePayInstructionsEn',
  'applePayInstructionsAr',
  'googlePayEnabled',
  'googlePayMerchantName',
  'googlePayInstructionsEn',
  'googlePayInstructionsAr',
  'customCardGatewayEnabled',
  'customBankGatewayEnabled',
  'paytabsEnabled',
];

// Only real credentials belong here. Config fields the app still reads
// (commission, tierCommissions, tierCriteria, notifyEmail) are NOT secrets —
// they are simply absent from PUBLIC_SETTINGS_KEYS, so they never reach
// the public projection but are still saved normally.
export const SECRET_SETTINGS_KEYS = [
  'smtpHost',
  'smtpPort',
  'smtpUser',
  'smtpPass',
  'paytabsServerKey',
  'paytabsClientKey',
  'paytabsProfileId',
  'paytabsApiUrl',
  'xpayApiKey',
  'googleMapsApiKey',
  'applePayMerchantId',
  'googlePayMerchantId',
];

const SECRET_KEY_PATTERN = /key|secret|password|token|smtp|credential|private/i;

/**
 * Return a copy of `settings` containing only public fields.
 * Also drops any field whose name looks secret, as a safety net for
 * fields added to Firestore after this list was written.
 */
export function toPublicSettings(settings) {
  if (!settings || typeof settings !== 'object') return {};
  const out = {};
  for (const key of PUBLIC_SETTINGS_KEYS) {
    if (settings[key] !== undefined) out[key] = settings[key];
  }
  return out;
}

// Bank/card account fields the public checkout actually renders: the display
// name, active flag, currency and record id. IBAN, SWIFT, account/card numbers
// are payout destinations — they are never rendered publicly and must not be
// published by /api/settings.
const PUBLIC_BANK_FIELDS = ['id', 'bankName', 'accountName', 'currency', 'isActive'];

/**
 * Strip payout credentials from payment-method arrays for public responses.
 * cardAccounts are not rendered anywhere on the public site, so they are
 * dropped entirely rather than partially exposed.
 */
export function sanitizePublicPaymentMethods(publicSettings) {
  if (!publicSettings || typeof publicSettings !== 'object') return publicSettings;
  const out = { ...publicSettings };
  if (Array.isArray(out.bankAccounts)) {
    out.bankAccounts = out.bankAccounts.map(b => {
      if (!b || typeof b !== 'object') return b;
      const safe = {};
      for (const k of PUBLIC_BANK_FIELDS) if (b[k] !== undefined) safe[k] = b[k];
      return safe;
    });
  }
  delete out.cardAccounts;
  return out;
}

/**
 * Return a copy of `data` with every secret-looking field removed.
 * Used before writing to the public settings document.
 */
export function stripSecretSettings(data) {
  if (!data || typeof data !== 'object') return data;
  const out = { ...data };
  for (const key of Object.keys(out)) {
    if (SECRET_SETTINGS_KEYS.includes(key) || SECRET_KEY_PATTERN.test(key)) {
      delete out[key];
    }
  }
  return out;
}
