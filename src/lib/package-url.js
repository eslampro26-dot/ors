// One place that turns a package into a URL, so the card on the package page,
// the package detail page and the sitemap can never disagree.
//
// A package document has no slug of its own, and its `pkgId` is the category it
// belongs to, not the package. The readable part comes from the English title,
// and a short suffix from the package id keeps two packages with the same title
// apart.
import { slugifyTitle } from '@/lib/trip-url';

export function packageSlug(pkg) {
  const base = slugifyTitle(pkg?.titleEn || pkg?.title || 'package');
  const id = String(pkg?.id || pkg?.firestoreDocId || '');
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
  return suffix ? `${base}-${suffix}` : base;
}

export function packagePath(pkgId, pkg) {
  return `/packages/${pkgId}/${packageSlug(pkg)}`;
}

export function findPackageBySlug(items, slug) {
  const target = String(slug || '').toLowerCase();
  return (items || []).find((i) => i.kind === 'package' && packageSlug(i.pkg) === target) || null;
}
