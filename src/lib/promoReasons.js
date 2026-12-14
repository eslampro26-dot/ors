// The promo validator speaks Arabic: its reasons are the strings the admin sees.
// A guest must not be told their code is wrong in a language they did not pick,
// so a reason is reduced to a code here and the page renders it in its own
// language. Unknown text falls through to "could not check", never to "invalid".
export function promoReasonCode(reason) {
  const text = String(reason || '');
  if (!text) return 'INVALID';
  if (/منتهي الصلاحية|expired/i.test(text)) return 'EXPIRED';
  if (/الحد الأقصى|max(imum)?\s*(uses|usage)/i.test(text)) return 'MAX_USES';
  if (/وكيل غير نشط|agent.*(inactive|suspended)/i.test(text)) return 'AGENT_INACTIVE';
  if (/غير نشط|inactive/i.test(text)) return 'INACTIVE';
  if (/غير صحيح|invalid|not valid/i.test(text)) return 'INVALID';
  return 'ERROR';
}

/** The message key a code maps to. */
export function promoMessageKey(code) {
  if (code === 'EXPIRED') return 'promoExpired';
  if (code === 'INACTIVE' || code === 'MAX_USES' || code === 'AGENT_INACTIVE') return 'promoInactive';
  if (code === 'ERROR') return 'promoCheckFailed';
  return 'promoInvalid';
}
