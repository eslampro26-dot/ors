import { translateHtml } from './src/lib/contentTranslation.js';

const html = `<h3>Schedule: 09:00 AM – 04:00 PM</h3><p>Pick-up from your hotel in El Gouna, then a boat to the island.</p><h3>What's Included</h3><ul><li>Hotel transfer</li><li>Lunch on board</li><li>Snorkeling gear</li></ul><h3>What's Not Included</h3><ul><li>Drinks</li><li>Photos</li></ul>`;

for (const locale of ['de', 'fr', 'ru']) {
  const res = await translateHtml(html, locale);
  console.log('---', locale, res.ok ? '' : res.error);
  console.log(res.text);
  const tags = (res.text || '').match(/<\/?(h3|p|ul|li)>/g) || [];
  console.log('tags in order:', tags.join(' '));
  console.log('same shape as english:', tags.join(' ') === (html.match(/<\/?(h3|p|ul|li)>/g) || []).join(' '));
}
