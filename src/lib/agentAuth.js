// Agent account status, password updates and lockout copy.
//
// One place for the rules the admin screen and the agent login route both
// depend on. They disagreed before: the admin table compared the status to the
// English 'Active' and wrote it back, while the login route only accepted the
// Arabic 'نشط', so activating an agent in the admin locked it out of its own
// portal with no way back.

export const AGENT_ACTIVE = 'نشط';
export const AGENT_SUSPENDED = 'موقوف';

// Older admin writes stored the English words. Both spellings mean active, so
// an agent already switched to 'Active' can sign in again after this ships.
export function isAgentActive(status) {
  const value = String(status ?? '').trim();
  if (!value) return false;
  if (value === AGENT_ACTIVE) return true;
  const lower = value.toLowerCase();
  return lower === 'active' || lower === 'نشط';
}

export function isAgentSuspended(status) {
  const value = String(status ?? '').trim().toLowerCase();
  return value === AGENT_SUSPENDED || value === 'suspended' || value === 'inactive';
}

// The admin toggle must always write one of the two canonical values.
export function nextAgentStatus(status) {
  return isAgentActive(status) ? AGENT_SUSPENDED : AGENT_ACTIVE;
}

// An edit form opens with the password box empty because the API never returns
// stored passwords. Empty therefore means "leave the password alone", never
// "set it to nothing".
export function passwordForUpdate(raw) {
  const value = raw === undefined || raw === null ? '' : String(raw);
  return value.trim() ? value : null;
}

// Arabic plural for the lockout message: 1 minute, 2 minutes, 3-10 minutes,
// then back to the singular noun.
export function lockoutMessage(retryAfterSeconds) {
  const seconds = Math.max(0, Math.ceil(Number(retryAfterSeconds) || 0));
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  let unit;
  if (minutes === 1) unit = 'دقيقة';
  else if (minutes === 2) unit = 'دقيقتين';
  else if (minutes <= 10) unit = 'دقائق';
  else unit = 'دقيقة';
  return `تم تجاوز الحد الأقصى لمحاولات الدخول. انتظر ${minutes} ${unit}.`;
}
