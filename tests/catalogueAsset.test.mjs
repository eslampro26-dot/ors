import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogueBlobPath, currentCatalogueAssetUrl, currentCatalogueAssetUrls } from '../src/lib/catalogue-asset.js';

test('legacy URLs become distinct versioned request paths for two unrelated images', () => {
  const safari = currentCatalogueAssetUrl('/api/trip-image?path=trips%2Fhurghada%2Ffull-safari.webp');
  const venue = currentCatalogueAssetUrl('/api/trip-image?path=trips%2Fhurghada%2Ffull-venue.webp');
  assert.equal(safari, '/api/catalogue-asset/v2/trip-image/trips/hurghada/full-safari.webp');
  assert.equal(venue, '/api/catalogue-asset/v2/trip-image/trips/hurghada/full-venue.webp');
  assert.notEqual(safari, venue);
  assert.equal(currentCatalogueAssetUrl(safari), safari);
});

test('public asset namespaces do not serve receipts or switch blob prefixes', () => {
  assert.equal(catalogueBlobPath('trip-image', ['trips', 'hurghada', 'card.jpg']), 'trips/hurghada/card.jpg');
  assert.equal(catalogueBlobPath('media', ['settings', 'banner.webp']), 'settings/banner.webp');
  assert.equal(catalogueBlobPath('media', ['uploads', 'banner.webp']), 'uploads/banner.webp');
  for (const [kind, path] of [
    ['media', ['receipts', 'document.jpg']],
    ['media', ['trips', 'cover.jpg']],
    ['trip-image', ['uploads', 'cover.jpg']],
    ['trip-image', ['trips', 'file.pdf']],
    ['trip-image', ['trips', '../receipts', 'file.jpg']],
    ['trip-image', ['trips', 'hurghada/extra', 'file.jpg']],
    ['media', ['uploads', '', 'file.jpg']],
    ['other', ['trips', 'cover.jpg']],
  ]) assert.equal(catalogueBlobPath(kind, path), null);
});

test('normalizes stored covers, galleries and nested package images without changing the record', () => {
  const image = '/api/media?path=uploads%2Fcover.webp';
  const data = { image, images: [image, 'https://example.com/gallery.webp'], rooms: [{ images: [image] }], id: 'id' };
  const out = currentCatalogueAssetUrls(data);
  const expected = '/api/catalogue-asset/v2/media/uploads/cover.webp';
  assert.deepEqual(out, { image: expected, images: [expected, 'https://example.com/gallery.webp'], rooms: [{ images: [expected] }], id: 'id' });
  assert.equal(data.image, image);
});
