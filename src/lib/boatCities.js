// Which destination a boat belongs to.
//
// A boat is not assigned a city in the panel: it carries the ports it sails from
// and the routes it runs, and that is where its city comes from. The nav uses this
// to decide which destination tab gets a Boats branch, so a city with no boat in
// the records shows nothing new.
//
// Pure module: no imports, so the rule can be tested on its own.

/** "Marsa Alam" -> "marsa-alam"; "Sharm El Sheikh" -> "sharm-el-sheikh". */
export function citySlugFromPort(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Every city a boat sails from: its ports, its routes' departure ports, and its
 * stops when it is a Nile cruise (Luxor and Aswan are where those start and end).
 */
export function boatCitySlugs(boat = {}) {
  const out = new Set();
  const add = (value) => {
    const slug = citySlugFromPort(value);
    if (slug) out.add(slug);
  };
  for (const port of Array.isArray(boat.ports) ? boat.ports : []) add(port);
  for (const route of Array.isArray(boat.routes) ? boat.routes : []) add(route?.fromPort);
  return [...out];
}

/** The cities that have at least one active boat, sorted for stable rendering. */
export function citiesWithBoats(boats = []) {
  const out = new Set();
  for (const boat of Array.isArray(boats) ? boats : []) {
    if (boat?.active === false) continue;
    for (const slug of boatCitySlugs(boat)) out.add(slug);
  }
  return [...out].sort();
}
