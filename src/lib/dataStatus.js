// Client-side record of which public datasets failed to load.
//
// The API answers 503 when Firestore cannot be read. Before this, pages treated
// that as "there is nothing here" and rendered an empty catalogue, so a visitor
// could not tell an empty shop from a broken one. This module keeps the last
// failure per dataset so the UI can say what is happening.

const listeners = new Set();
let status = {};

function emit() {
  const snapshot = { ...status };
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch (e) {
      // A broken listener must never break the page.
    }
  });
}

export function reportDataFailure(dataset, message) {
  if (!dataset) return;
  status = { ...status, [dataset]: { ok: false, message: message || null, at: Date.now() } };
  emit();
}

export function reportDataSuccess(dataset) {
  if (!dataset) return;
  const prev = status[dataset];
  if (prev && prev.ok) return;
  status = { ...status, [dataset]: { ok: true, message: null, at: Date.now() } };
  emit();
}

export function getDataStatus() {
  return { ...status };
}

export function subscribeDataStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Report the outcome of a raw fetch() so pages that do not go through the API
// client still feed the notice. A 503 is the only status that means "we could
// not read the catalogue"; everything else stays quiet.
export async function reportFetchOutcome(dataset, res) {
  if (!dataset || !res) return;
  if (res.ok) {
    reportDataSuccess(dataset);
    return;
  }
  if (res.status === 503) {
    let message = null;
    try {
      message = (await res.clone().json())?.message || null;
    } catch (e) {
      // Not JSON: the notice falls back to its generic line.
    }
    reportDataFailure(dataset, message);
  }
}
