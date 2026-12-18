'use client';

import { useState, useEffect, useCallback } from 'react';
import { bundledPolicyText } from '@/lib/policyTexts';
import { getSettingsCached, invalidateSettingsCache } from '@/lib/settingsCache';

// The settings cache lives in a plain module so non-React callers (db.adapter)
// can share the same single request.
export { getSettingsCached, invalidateSettingsCache } from '@/lib/settingsCache';

export function useSettings() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getSettingsCached().then(data => {
      if (!alive) return;
      setSettings(data || {});
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const reload = useCallback(async () => {
    invalidateSettingsCache();
    const data = await getSettingsCached();
    setSettings(data);
  }, []);

  return { settings, loading, reload };
}

/**
 * Get a bilingual policy text based on locale.
 * Checks the DB field first (arField / enField), falls back to messages.js body via t().
 *
 * @param {object} settings - from useSettings()
 * @param {string} arField  - DB field name for Arabic, e.g. 'visionAr' or 'vision'
 * @param {string} enField  - DB field name for English, e.g. 'visionEn'
 * @param {string} locale   - current locale
 * @param {function} t      - translation function
 * @param {string} msgKey   - messages.js key, e.g. 'footer.visionBody'
 * @returns {string}
 */
export function getPolicyText(settings, arField, enField, locale, t, msgKey) {
  if (!settings) settings = {};

  // Normalize locale key for DB property lookup (e.g. 'De', 'Fr', 'Es', 'It', 'Ru', 'Tr', 'Zh', 'Ja')
  const localeSuffix = locale ? (locale.charAt(0).toUpperCase() + locale.slice(1).toLowerCase()) : 'En';
  const base = arField ? arField.replace(/Ar$/, '') : null;
  const customFieldForLocale = base ? base + localeSuffix : null;

  // 1. A value written for this exact locale in the admin wins, and so does the
  //    admin's own English box on the English site.
  if (locale === 'ar' && settings[arField]) return settings[arField];
  if (locale === 'en' && settings[enField]) return settings[enField];
  if (customFieldForLocale && settings[customFieldForLocale]) return settings[customFieldForLocale];

  // 2. A bundled full document for this locale (lib/policyTexts.js). Until one
  //    exists the page keeps the English document below rather than being shown
  //    a shortened version of it.
  const longText = bundledPolicyText(base, locale, 'long');
  if (longText) return longText;

  // 3. The English document the admin wrote: the text these pages show today.
  if (settings[enField]) return settings[enField];

  // 4. The bundled one-line summary for this locale, then the admin's other box.
  const shortText = bundledPolicyText(base, locale, 'short');
  if (shortText) return shortText;
  if (settings[arField]) return settings[arField];

  // 5. Fallback: try messages.js if no custom DB text exists
  if (msgKey && typeof t === 'function') {
    const translated = t(msgKey);
    if (translated && translated !== msgKey) return translated;
  }

  return '';
}

