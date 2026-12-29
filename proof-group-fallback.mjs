import { normalizeGroupPricing, quoteGroup } from './src/lib/groupPricing.js';

const row = (size, price) => ({ size, price });
const band = (mode, table = [], fixedPrice = 0) => ({ mode, table, fixedPrice });

const empty = { mode: 'group', fixedPrice: 0, table: [] };
const blankBands = { adult: empty, child: { mode: 'fixed', fixedPrice: 0, table: [] }, infant: { mode: 'free', fixedPrice: 0, table: [] } };

const cases = {
  'switch on, shared table empty (the broken shape)': { enableTiers: true, groupPricing: { enabled: true, maxPerBooking: 8, bands: blankBands, categories: { economy: { enabled: true, maxPerBooking: 8, bands: blankBands } } } },
  'switch on, category empty but shared filled': { enableTiers: true, groupPricing: { enabled: true, maxPerBooking: 8, bands: { adult: band('group', [row(1, 90), row(4, 60)]), child: { mode: 'fixed', fixedPrice: 20, table: [] }, infant: { mode: 'free', fixedPrice: 0, table: [] } }, categories: { economy: { enabled: true, maxPerBooking: 8, bands: blankBands } } } },
  'switch on, category filled': { enableTiers: true, groupPricing: { enabled: true, maxPerBooking: 8, bands: blankBands, categories: { economy: { enabled: true, maxPerBooking: 6, bands: { adult: band('group', [row(1, 179), row(2, 100), row(3, 70)]), child: { mode: 'fixed', fixedPrice: 20, table: [] }, infant: { mode: 'free', fixedPrice: 0, table: [] } } } } } },
  'switch on, adult table all zeros': { enableTiers: true, groupPricing: { enabled: true, maxPerBooking: 8, bands: { adult: band('group', [row(1, 0), row(4, 0)]), child: { mode: 'fixed', fixedPrice: 0, table: [] }, infant: { mode: 'free', fixedPrice: 0, table: [] } }, categories: {} } },
  'switch on, adults filled children blank (partial)': { enableTiers: true, groupPricing: { enabled: true, maxPerBooking: 0, bands: { adult: band('group', [row(1, 179), row(2, 100)]), child: blankBands.child, infant: blankBands.infant }, categories: {} } },
  'switch off': { enableTiers: true, groupPricing: { enabled: false, maxPerBooking: 8, bands: blankBands, categories: {} } },
};

for (const [name, record] of Object.entries(cases)) {
  const config = normalizeGroupPricing(record, 'economy');
  const q = quoteGroup({ record, adults: 2, children: 1, infants: 0, category: 'economy' });
  console.log(
    (config ? 'GROUP' : 'LADDER').padEnd(7),
    '|', name,
    '|', config ? `perCategory=${config.perCategory} max=${config.maxPerBooking} adultRate=${q.bands[0].rate} total=${q.total}` : 'falls back to the per-person ladder'
  );
}
