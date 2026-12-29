'use client';

import { useState, useEffect } from 'react';
import { cities, internalPackages, categoryTranslations } from '@/lib/data';
import { getTripsForAdmin as getTrips, getTripForAdmin, getPackageForAdmin, addTrip, updateTrip, deleteTrip, getPackages, addPackage, updatePackage, deletePackage } from '@/lib/db';
import { useSettings } from '@/hooks/useSettings';
import { resolvedPackagePrice, packagePriceSource } from '@/lib/rooms';
import TranslationPanel from './TranslationPanel';
import RichTextEditor from '@/components/admin/RichTextEditor';
import HotelPricingPanel from './HotelPricingPanel';
import { validatePeriod, validatePromotion, validateStopSale } from '@/lib/hotelPricing';
import { arabicPricingError } from './hotelPricingText';
import styles from './page.module.css';

// Category Icons
const categoryIcons = {
  'sea-trips': '⛵',
  'desert-trips': '🏜️',
  'city-tours': '🏛️',
  'internal-packages': '📦',
  'restaurants': '🍽️',
  'cafes': '☕',
  'shopping': '🛍️',
  'transfers': '🚌',
  'entertainment': '🎭',
};

// The weekdays a service can run on, in the order a week reads. 1 is Monday,
// the same numbering the record stores, so the public page can name them in the
// visitor's language.
const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
];

// Fallback special requests
const PRESET_SPECIAL_REQUESTS = [
  { id: 'veg_food', labelEn: 'Vegetarian Food', labelAr: 'Vegetarian Food' },
  { id: 'halal_food', labelEn: 'Halal Food', labelAr: 'Halal Food' },
  { id: 'kids_menu', labelEn: 'Kids Menu', labelAr: 'Kids Menu' },
  { id: 'wheelchair', labelEn: 'Wheelchair Access', labelAr: 'Wheelchair Access' },
  { id: 'early_checkin', labelEn: 'Early Check-in', labelAr: 'Early Check-in' },
  { id: 'late_checkout', labelEn: 'Late Check-out', labelAr: 'Late Check-out' },
  { id: 'airport_pickup', labelEn: 'Airport Pickup', labelAr: 'Airport Pickup' },
  { id: 'private_guide', labelEn: 'Private Guide', labelAr: 'Private Guide' },
  { id: 'photography', labelEn: 'Professional Photography', labelAr: 'Professional Photography' },
  { id: 'birthday_cake', labelEn: 'Birthday Cake', labelAr: 'Birthday Cake' },
  { id: 'romantic_setup', labelEn: 'Romantic Setup', labelAr: 'Romantic Setup' },
  { id: 'snorkeling_gear', labelEn: 'Snorkeling Gear', labelAr: 'Snorkeling Gear' },
];

// The section name comes from the package type itself (Hotels, in every
// language), so the panel and the public site can never disagree again.
const adminPackageLabel = (pkg) => pkg.names?.ar || pkg.id;

// Restaurants and cafes are one section on the public site; the admin keeps the
// two stored categories but shows them as one list. Each item keeps its own
// category, so saves still land where the record already lives.
function mergeVenueCategories(list) {
  const hasMerged = (list || []).some(c => c.id === 'restaurants' || c.id === 'cafes');
  const out = [];
  let pushed = false;
  (list || []).forEach((cat) => {
    if (cat.id === 'restaurants' || cat.id === 'cafes') {
      if (hasMerged && !pushed) { out.push({ ...cat, id: 'restaurants-cafes', nameAr: 'مطاعم وكافيهات', nameEn: 'Restaurants & Cafés', icon: '🍽️' }); pushed = true; }
      return;
    }
    out.push(cat);
  });
  return out;
}

// The venues section is one choice in the panel but two stored categories in the
// data: the public city page reads /city/<city>/restaurants-cafes by querying
// both `restaurants` and `cafes`, so neither id can disappear. A new trip is
// written to the first of the two, and a trip that already lives under one of
// them keeps its own id when it is saved, so editing never moves it.
const VENUE_SECTION_ID = 'restaurants-cafes';
const VENUE_STORED_IDS = ['restaurants', 'cafes'];

function isVenueSection(id) {
  const value = String(id || '');
  return value === VENUE_SECTION_ID || VENUE_STORED_IDS.includes(value);
}

// The section the form shows: a trip stored under either venue id is shown as
// the merged section, so the selector never has two venue options.
function sectionForForm(category) {
  return isVenueSection(category) ? VENUE_SECTION_ID : category;
}

// The section written to the record. The merged choice becomes a real stored id.
function resolveStoredSection(section, originalCategory) {
  if (String(section || '') !== VENUE_SECTION_ID) return section;
  const original = String(originalCategory || '');
  return VENUE_STORED_IDS.includes(original) ? original : VENUE_STORED_IDS[0];
}

// Which fields the user actually edited: the form as it was when the modal
// opened against the form at save time. Only these are checked against the
// read-back, so untouched fields the server normalises (defaults, number
// coercion) cannot make a good save look unconfirmed, and an untouched save
// does not get blamed for values the user never set.
// A confirmed save wins over a list fetched after it. The admin list is served
// from a tagged cache, so a refresh can still hand back the pre-save copy and put
// the old row back on screen right after a save was confirmed. Only the row that
// was confirmed is replaced (or inserted); every other row is left untouched.
function withConfirmedRow(items, confirmed) {
  if (!Array.isArray(items)) return items;
  if (!confirmed || confirmed.id === undefined || confirmed.id === null) return items;
  const id = String(confirmed.id);
  const index = items.findIndex((item) => item && String(item.id) === id);
  if (index === -1) return [...items, confirmed];
  const next = items.slice();
  next[index] = { ...items[index], ...confirmed };
  return next;
}

// Prices typed into a per-person list, as the numbers the record stores. A
// blank row is a row the operator added and did not fill yet, so it is dropped
// rather than saved as a free person.
function cleanPriceInputs(list) {
  return (Array.isArray(list) ? list : [])
    .map((value) => parseFloat(value))
    .filter((n) => !isNaN(n) && n >= 0);
}

function editedFormKeys(payload, currentForm, openedForm) {
  const same = (a, b) => String(a ?? '') === String(b ?? '');
  return Object.keys(payload)
    .filter((k) => payload[k] === null || typeof payload[k] !== 'object')
    .filter((k) => !currentForm || Object.prototype.hasOwnProperty.call(currentForm, k))
    .filter((k) => !openedForm || !same(openedForm[k], currentForm[k]));
}

// Commission per category: four partner-tier rates for each of the three price
// categories. A record that has no matrix yet shows the single tier rates it
// already uses, so the operator starts from today's numbers.
function matrixFromRecord(rec) {
  const pick = (cat, i) => {
    const v = rec && rec.commissionByTier ? rec.commissionByTier[cat]?.[i] : undefined;
    if (v !== undefined && v !== null && v !== '') return String(v);
    const flat = rec ? rec[`commissionTier${i + 1}`] : undefined;
    return flat === undefined || flat === null ? '' : String(flat);
  };
  return {
    economy: [0, 1, 2, 3].map((i) => pick('economy', i)),
    business: [0, 1, 2, 3].map((i) => pick('business', i)),
    vip: [0, 1, 2, 3].map((i) => pick('vip', i)),
  };
}

// Group-based per-person pricing as the form holds it: one mode and one table
// per age band, plus the capacity for a single booking.
function emptyGroupBand(mode = 'fixed') {
  return { mode, fixedPrice: '', table: [] };
}

const GROUP_CATEGORIES = [
  { key: 'economy', label: 'Economy' },
  { key: 'business', label: 'Business' },
  { key: 'vip', label: 'VIP' },
];

function emptyGroupTable() {
  return {
    enabled: false,
    maxPerBooking: '',
    bands: { adult: emptyGroupBand('group'), child: emptyGroupBand('fixed'), infant: emptyGroupBand('free') },
  };
}

function groupTableFrom(source) {
  const g = source || {};
  const band = (key, fallbackMode) => {
    const b = g.bands?.[key] || {};
    return {
      mode: ['free', 'fixed', 'group'].includes(b.mode) ? b.mode : fallbackMode,
      fixedPrice: b.fixedPrice === undefined || b.fixedPrice === null ? '' : String(b.fixedPrice),
      table: Array.isArray(b.table)
        ? b.table.map((row) => ({ size: String(row.size ?? ''), price: String(row.price ?? '') }))
        : [],
    };
  };
  return {
    enabled: g.enabled === true,
    maxPerBooking: g.maxPerBooking ? String(g.maxPerBooking) : '',
    bands: {
      adult: band('adult', 'group'),
      child: band('child', 'fixed'),
      infant: band('infant', 'free'),
    },
  };
}

function groupPricingFromRecord(rec) {
  const g = rec && rec.groupPricing;
  if (!g || g.enabled !== true) {
    return { ...emptyGroupTable(), enabled: false, categories: {} };
  }
  const categories = {};
  for (const { key } of GROUP_CATEGORIES) {
    const c = g.categories?.[key];
    if (c && typeof c === 'object' && c.enabled === true) categories[key] = groupTableFrom(c);
  }
  return { ...groupTableFrom(g), enabled: true, categories };
}

function groupPricingPayload(group) {
  if (!group || group.enabled !== true) return null;
  const cleanBand = (b) => ({
    mode: ['free', 'fixed', 'group'].includes(b?.mode) ? b.mode : 'fixed',
    fixedPrice: b?.fixedPrice === '' || b?.fixedPrice === undefined || b?.fixedPrice === null ? 0 : (parseFloat(b.fixedPrice) || 0),
    table: (Array.isArray(b?.table) ? b.table : [])
      .map((row) => ({ size: parseInt(row.size, 10) || 0, price: parseFloat(row.price) }))
      .filter((row) => row.size > 0 && Number.isFinite(row.price) && row.price >= 0)
      .sort((a, b2) => a.size - b2.size),
  });
  const cleanTable = (t) => ({
    maxPerBooking: parseInt(t?.maxPerBooking, 10) || 0,
    bands: {
      adult: cleanBand(t?.bands?.adult),
      child: cleanBand(t?.bands?.child),
      infant: cleanBand(t?.bands?.infant),
    },
  });
  const categories = {};
  for (const { key } of GROUP_CATEGORIES) {
    const c = group.categories?.[key];
    if (!c || c.enabled !== true) continue;
    categories[key] = { enabled: true, ...cleanTable(c) };
  }
  return {
    enabled: true,
    ...cleanTable(group),
    ...(Object.keys(categories).length ? { categories } : {}),
  };
}

export default function AdminServices() {
  const { settings } = useSettings();
  const specialRequestsOptions = settings?.specialRequestsList?.length > 0 ? settings.specialRequestsList : PRESET_SPECIAL_REQUESTS;
  // The paid extras the checkout can charge for, from Settings. A service offers
  // the ones ticked on it, and only those.
  const paidAddonOptions = Array.isArray(settings?.checkoutAddons) ? settings.checkoutAddons : [];
  const [activeTab, setActiveTab] = useState('cities'); // 'cities' or 'packages'
  const [selectedCity, setSelectedCity] = useState(cities[0].id);
  const [selectedPkgType, setSelectedPkgType] = useState(internalPackages[0].id);
  
  // State for loaded data to allow immediate reactive UI updates
  const [tripsData, setTripsData] = useState({});
  const [packagesData, setPackagesData] = useState({});
  // Local set of deleted trip IDs – ensures static/default trips are hidden immediately
  // even if Firebase tombstone hasn't propagated yet or circuit-breaker is active
  const [localDeletedTripIds, setLocalDeletedTripIds] = useState(new Set());
  
  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState('trip'); // 'trip' or 'package'
  const [editingTrip, setEditingTrip] = useState(null); // {cityId, catId, tripId}
  const [editingPackage, setEditingPackage] = useState(null); // {pkgId, itemId}
  // Snapshot of the form at the moment the modal opened (see editedFormKeys).
  const [openedFormJson, setOpenedFormJson] = useState(null);
  useEffect(() => {
    setOpenedFormJson(modalOpen ? JSON.stringify(formData) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen]);

  
  // Form State
  const [formData, setFormData] = useState({
    titleAr: '',
    titleEn: '',
    titleDe: '',
    titleFr: '',
    titleEs: '',
    titleIt: '',
    titleRu: '',
    titleTr: '',
    titleZh: '',
    titleJa: '',
    price: '',
    displayPrice: '',
    economyPrice: '',
    businessPrice: '',
    vipPrice: '',
    childPrice: '',
    childPrice2: '',
    economyChildPrice: '',
    economyChildPrice2: '',
    businessChildPrice: '',
    businessChildPrice2: '',
    vipChildPrice: '',
    vipChildPrice2: '',
    infantPrice: '',
    economyInfantPrice: '',
    businessInfantPrice: '',
    vipInfantPrice: '',
    additionalPersonPrice: '',
    extraPersonTiers: [],
    economyAdditionalPersonPrice: '',
    businessAdditionalPersonPrice: '',
    vipAdditionalPersonPrice: '',
    // Persons 3, 4, 5... per category, each with its own price.
    economyExtraPersonPrices: [],
    businessExtraPersonPrices: [],
    vipExtraPersonPrices: [],
    commissionTier1: '10',
    commissionTier2: '15',
    commissionTier3: '20',
    commissionTier4: '25',
    commissionByTier: { economy: ['', '', '', ''], business: ['', '', '', ''], vip: ['', '', '', ''] },
    groupPricing: groupPricingFromRecord(null),
    confirmationType: 'instant',
    boatId: '',
    collectPayment: 'before',
    duration: '',
    category: '',
    city: '',
    description: '',
    descriptionEn: '',
    tripDescription: '',
    tripDescriptionEn: '',
    icon: '✈️',
    image: '',
    images: [],
    videos: [],
    locationUrl: '',
    videoUrl: '',
    economyDesc: '',
    businessDesc: '',
    vipDesc: '',
    specialRequests: [],
    // Which paid extras this service offers at checkout, and the weekdays it
    // runs on. Both are the operator's choice per service; empty means none.
    allowedAddons: [],
    availableDays: [],
    availableDates: [],
    stopSale: { on: false, from: '', to: '' },
    // Service Specific Custom Cancellation Policy
    customCancellationPolicy: '',
    // Hotel Specific System Fields
    hotelRating: '5',
    hotelCity: 'hurghada',
    hotelAddress: '',
    hotelDiscount: '',
    hotelCancellationPolicy: '',
    // No invented room categories. The old default list of five empty rooms was
    // written into every new record, and the public pages then offered "Standard
    // Room / Deluxe Room / Sea View Suite / Family Suite" on packages that have
    // nothing to do with rooms. A room category is added only when the operator
    // adds one, and it is shown only when it carries a rate.
    hotelRooms: [],
    // Date-based pricing: periods, offers and stop sales live on the hotel
    // record itself, so they save and read back with it.
    pricingPeriods: [],
    promotions: [],
    stopSales: []
  });
  const [useTierPrices, setUseTierPrices] = useState(false);
  // The boats, for linking a departure to the vessel it sails on.
  const [boatsList, setBoatsList] = useState([]);
  const [newDateDraft, setNewDateDraft] = useState('');

  // The boat list, for linking a departure to the vessel it sails on. Optional:
  // an empty list only means the selector offers "no boat".
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/boats', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && data?.success) setBoatsList(Array.isArray(data.boats) ? data.boats : []);
      } catch {
        /* ignore: the rest of the form still works */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const [activeLangTab, setActiveLangTab] = useState('ar');
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateProgress, setTranslateProgress] = useState('');
  // Where each stored translation of the record being edited came from
  // (translationMeta on the document), so the panel can label a language as
  // generated automatically or as written by hand.
  const [recordTranslationMeta, setRecordTranslationMeta] = useState(null);
  // Fields the operator asked to hand back to the translator ("reset to auto").
  // Sent with the save; the server drops the stored value and translates again.
  const [pendingResets, setPendingResets] = useState([]);
  const resetTranslation = (field) => setPendingResets((prev) => (prev.includes(field) ? prev : [...prev, field]));
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [uploadError, setUploadError] = useState('');

  // Load data only for the selected city (lazy loading for performance)
  const loadCityData = async (cityId) => {
    // Skip if already loaded
    if (tripsData[cityId]) return;
    
    try {
      const city = cities.find(c => c.id === cityId);
      if (!city) return;
      
      const cityTrips = {};
      // Load all categories for this city in parallel
      await Promise.all(
        city.categories.map(async (cat) => {
          const trips = await getTrips(cityId, cat.id);
          cityTrips[cat.id] = trips || [];
        })
      );
      setTripsData(prev => ({ ...prev, [cityId]: cityTrips }));
    } catch (err) {
      console.error('Error loading city trips:', err);
    }
  };

  const loadPackageData = async (pkgId) => {
    if (packagesData[pkgId]) return;
    try {
      const pkgs = await getPackages(pkgId);
      setPackagesData(prev => ({ ...prev, [pkgId]: pkgs || [] }));
    } catch (err) {
      console.error('Error loading packages:', err);
    }
  };

  // Load data for initial selections on mount
  useEffect(() => {
    loadCityData(selectedCity);
    loadPackageData(selectedPkgType);
  }, []);

  // Load when switching city
  useEffect(() => {
    loadCityData(selectedCity);
  }, [selectedCity]);

  // Load when switching package type
  useEffect(() => {
    loadPackageData(selectedPkgType);
  }, [selectedPkgType]);

  // Force reload after add/delete
  const reloadCurrentCity = async () => {
    const cityData = cities.find(c => c.id === selectedCity);
    if (!cityData) return;
    const cityTrips = {};
    for (const cat of cityData.categories) {
      const trips = await getTrips(selectedCity, cat.id);
      cityTrips[cat.id] = trips || [];
    }
    setTripsData(prev => ({ ...prev, [selectedCity]: cityTrips }));
  };

  // Translate all existing trips with progressive batches and live progress
  // Fill in the translations for records that were saved before translation
  // happened on save. It runs a few records per call so each request stays
  // inside the function limit, and it uses the same rules as a save: a language
  // a person edited is kept, only text this system generated is regenerated.
  // Fill in the translations for records that were saved before translation
  // happened on save. The server skips records that need nothing, walks the
  // rest with a cursor and says how much is left, so this loop always moves
  // forward and stops when the queue stops moving.
  const handleTranslateAllTrips = async () => {
    if (!confirm('Translate every stored trip and package into the other site languages? Languages you edited by hand are kept.')) {
      return;
    }

    setIsTranslating(true);
    let done = 0;
    let cursor = '';
    let lastRemaining = null;
    try {
      for (let pass = 0; pass < 200; pass += 1) {
        setTranslateProgress(`\u{1F310} Translating stored content: ${done} done, ${lastRemaining === null ? '?' : lastRemaining} left...`);
        const res = await fetch('/api/admin/translate-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'both', limit: 3, after: cursor || undefined }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.success !== true) {
          alert(data?.message || 'Translation stopped: the server did not confirm it.');
          break;
        }
        done += data.processed;
        cursor = data.nextCursor || cursor;
        if (data.processed === 0) {
          lastRemaining = data.remaining;
          break;
        }
        if (lastRemaining !== null && data.remaining >= lastRemaining) {
          alert('Translation stopped: the queue is not moving forward. Nothing more was changed.');
          break;
        }
        lastRemaining = data.remaining;
        if (data.remaining === 0) break;
      }
      alert(`\u2705 Finished. ${done} record${done === 1 ? '' : 's'} needed work and were checked; the panel now shows which languages are stored.`);
      await reloadCurrentCity();
      if (typeof reloadCurrentPackage === 'function') await reloadCurrentPackage();
    } catch (err) {
      console.error('Translation error:', err);
      alert('Translation failed: ' + (err.message || 'network error'));
    } finally {
      setIsTranslating(false);
      setTranslateProgress('');
    }
  };

  const reloadCurrentPackage = async () => {
    const pkgs = await getPackages(selectedPkgType);
    setPackagesData(prev => ({ ...prev, [selectedPkgType]: pkgs || [] }));
  };

  // Sync Category when the modal opens — only for a NEW record.
  // A package edit has editingTrip null too, so testing only that let this effect
  // run on package edits and overwrite what the edit handler had just loaded:
  // the duration came back empty and the category was replaced with whichever tab
  // was open. Both are values the user never touched.
  useEffect(() => {
    if (modalOpen && !editingTrip && !editingPackage) {
      if (modalType === 'trip') {
        const cityData = cities.find(c => c.id === selectedCity);
        setFormData(prev => {
          // A section the panel already chose for this form is kept: the merged
          // restaurants & cafes section has no category of its own in the data,
          // and defaulting here used to overwrite it with the city's first
          // section, so a trip added from the merged section was saved as a sea
          // trip. Only an empty or foreign section falls back to the default.
          const validSections = mergeVenueCategories(cityData ? cityData.categories : []).map(c => c.id);
          const current = sectionForForm(prev.category);
          const category = validSections.includes(current)
            ? prev.category
            : (cityData ? cityData.categories[0].id : '');
          return { ...prev, city: selectedCity, category };
        });
      } else {
        setFormData(prev => ({
          ...prev,
          category: selectedPkgType,
          // No invented duration: an empty field stays empty and is stored as
          // whatever the user chose, not as a default we made up.
          duration: '',
        }));
      }
    }
  }, [modalOpen, modalType, selectedCity, selectedPkgType]);

  // Uploads trip images under trips/<city>/ (served by /api/trip-image) and
  // everything else under uploads/ (served by /api/media). Never falls back to
  // base64 — public APIs strip data: URIs, so a failed upload must surface.
  const uploadImageToStorage = async (file, opts = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    if (opts.trip) {
      fd.append('scope', 'trip');
      fd.append('city', opts.city || formData.city || selectedCity || 'general');
    }
    const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Upload failed (HTTP ${res.status})`);
    }
    return data.url;
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingImages(true);
    setUploadError('');
    setUploadProgress('Uploading main image...');
    try {
      const url = await uploadImageToStorage(file, { trip: modalType === 'trip' });
      setFormData(prev => ({ ...prev, image: url }));
    } catch (err) {
      setUploadError(err.message || 'Image upload failed');
    } finally {
      setUploadingImages(false);
      setUploadProgress('');
      e.target.value = '';
    }
  };

  const handleRoomImageUpload = async (roomIdx, e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingImages(true);
    setUploadError('');
    setUploadProgress(`Uploading room #${roomIdx + 1} image...`);
    try {
      const url = await uploadImageToStorage(file);
      setFormData(prev => {
        const newRooms = [...(prev.hotelRooms || [])];
        if (newRooms[roomIdx]) {
          newRooms[roomIdx] = { ...newRooms[roomIdx], image: url };
        }
        return { ...prev, hotelRooms: newRooms };
      });
    } catch (err) {
      setUploadError(err.message || 'Image upload failed');
    } finally {
      setUploadingImages(false);
      setUploadProgress('');
      e.target.value = '';
    }
  };

  const handleMultipleImagesUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    // No limit on number of images - allow unlimited uploads
    setUploadingImages(true);
    setUploadError('');
    const errors = [];
    for (let i = 0; i < files.length; i++) {
      setUploadProgress(`Uploading image ${i + 1} of ${files.length}...`);
      try {
        const url = await uploadImageToStorage(files[i], { trip: modalType === 'trip' });
        setFormData(prev => ({ ...prev, images: [...(prev.images || []), url] }));
      } catch (err) {
        errors.push(`${files[i].name}: ${err.message || 'upload failed'}`);
      }
    }
    if (errors.length) setUploadError(errors.join(' · '));
    setUploadingImages(false);
    setUploadProgress('');
    e.target.value = '';
  };

  const handleRemoveGalleryImage = (idxToRemove) => {
    setFormData(prev => ({
      ...prev,
      images: (prev.images || []).filter((_, idx) => idx !== idxToRemove)
    }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // One cell of the per-category commission matrix.
  const setCommissionRate = (category, index, value) => {
    setFormData(prev => {
      const matrix = { ...(prev.commissionByTier || {}) };
      const list = [...(matrix[category] || ['', '', '', ''])];
      list[index] = value;
      matrix[category] = list;
      return { ...prev, commissionByTier: matrix };
    });
  };

  const commissionMatrixPayload = (source) => {
    const clean = (list) => (Array.isArray(list) ? list : []).map((v) => {
      if (v === '' || v === null || v === undefined) return null;
      const n = parseFloat(v);
      return Number.isFinite(n) && n >= 0 ? n : null;
    });
    const m = source || {};
    return { economy: clean(m.economy), business: clean(m.business), vip: clean(m.vip) };
  };

  // Group-based per-person pricing: the switch, the capacity, and one table per
  // age band. A service sold in the three categories can carry a table per
  // category; the edits below land on whichever table the admin picked.
  const [groupCategory, setGroupCategory] = useState('all');
  const patchGroup = (patchFn) => {
    setFormData((prev) => {
      const g = prev.groupPricing || groupPricingFromRecord(null);
      if (groupCategory === 'all') {
        return { ...prev, groupPricing: { ...g, ...patchFn({ maxPerBooking: g.maxPerBooking, bands: g.bands }) } };
      }
      const categories = { ...(g.categories || {}) };
      const current = categories[groupCategory] || emptyGroupTable();
      categories[groupCategory] = { ...current, ...patchFn(current) };
      return { ...prev, groupPricing: { ...g, categories } };
    });
  };
  const setGroupField = (patch) => {
    setFormData((prev) => {
      const g = prev.groupPricing || groupPricingFromRecord(null);
      if (groupCategory !== 'all') {
        const categories = { ...(g.categories || {}) };
        categories[groupCategory] = { ...(categories[groupCategory] || emptyGroupTable()), ...patch };
        return { ...prev, groupPricing: { ...g, categories } };
      }
      return { ...prev, groupPricing: { ...g, ...patch } };
    });
  };
  const setGroupBand = (key, patch) => {
    patchGroup((t) => ({ bands: { ...t.bands, [key]: { ...t.bands[key], ...patch } } }));
  };
  const setGroupRow = (key, index, field, value) => {
    patchGroup((t) => {
      const rows = [...(t.bands[key].table || [])];
      rows[index] = { ...(rows[index] || { size: '', price: '' }), [field]: value };
      return { bands: { ...t.bands, [key]: { ...t.bands[key], table: rows } } };
    });
  };
  const addGroupRow = (key) => {
    patchGroup((t) => {
      const rows = [...(t.bands[key].table || [])];
      rows.push({ size: String(rows.length + 1), price: '' });
      return { bands: { ...t.bands, [key]: { ...t.bands[key], table: rows } } };
    });
  };
  const removeGroupRow = (key, index) => {
    patchGroup((t) => {
      const rows = (t.bands[key].table || []).filter((_, i) => i !== index);
      return { bands: { ...t.bands, [key]: { ...t.bands[key], table: rows } } };
    });
  };

  // The table the group editor is showing: the single one, or a category's own.
  const groupEditTarget = groupCategory === 'all'
    ? (formData.groupPricing || groupPricingFromRecord(null))
    : ((formData.groupPricing?.categories?.[groupCategory]) || emptyGroupTable());

  // One translated field of one room category (nameRu, descriptionDe, ...).
  const setRoomField = (rIdx, field, value) => {
    setFormData(prev => {
      const rooms = [...(prev.hotelRooms || [])];
      rooms[rIdx] = { ...rooms[rIdx], [field]: value };
      return { ...prev, hotelRooms: rooms };
    });
  };

  // Handle Edit Package / Hotel Click
  const handleEditPackageClick = (pkgId, item) => {
    setEditingTrip(null);
    setEditingPackage({ pkgId, itemId: item.id });
    setModalType('package');
    setUseTierPrices(false);
    setGroupCategory('all');
    setFormData(prev => ({
      ...prev,
      category: pkgId,
      city: item.hotelCity || item.city || 'hurghada',
      titleAr: item.titleAr || '',
      titleEn: item.titleEn || '',
      titleDe: item.titleDe || '',
      titleFr: item.titleFr || '',
      titleEs: item.titleEs || '',
      titleIt: item.titleIt || '',
      titleRu: item.titleRu || '',
      titleTr: item.titleTr || '',
      titleZh: item.titleZh || '',
      titleJa: item.titleJa || '',
      descriptionDe: item.descriptionDe || '',
      descriptionFr: item.descriptionFr || '',
      descriptionEs: item.descriptionEs || '',
      descriptionIt: item.descriptionIt || '',
      descriptionRu: item.descriptionRu || '',
      descriptionTr: item.descriptionTr || '',
      descriptionZh: item.descriptionZh || '',
      descriptionJa: item.descriptionJa || '',
      price: String(item.price || ''),
      displayPrice: String(item.displayPrice || ''),
      // The package form shows the same price fields as the trip form, so it has
      // to load them from the record. It did not: opening a package showed an
      // empty child / infant / extra-person price and saving then wrote zeros
      // over the stored values, so an edit silently destroyed the package's
      // prices. Every price the form can save is loaded here.
      childPrice: String(item.childPrice ?? ''),
      childPrice2: item.childPrice2 !== undefined && item.childPrice2 !== null ? String(item.childPrice2) : '',
      infantPrice: String(item.infantPrice ?? ''),
      additionalPersonPrice: String(item.additionalPersonPrice ?? ''),
      extraPersonTiers: Array.isArray(item.extraPersonTiers) ? item.extraPersonTiers.map(String) : [],
      economyPrice: item.economyPrice !== undefined && item.economyPrice !== null ? String(item.economyPrice) : '',
      businessPrice: item.businessPrice !== undefined && item.businessPrice !== null ? String(item.businessPrice) : '',
      vipPrice: item.vipPrice !== undefined && item.vipPrice !== null ? String(item.vipPrice) : '',
      economyChildPrice: String(item.economyChildPrice ?? ''),
      economyChildPrice2: item.economyChildPrice2 !== undefined && item.economyChildPrice2 !== null ? String(item.economyChildPrice2) : '',
      businessChildPrice: String(item.businessChildPrice ?? ''),
      businessChildPrice2: item.businessChildPrice2 !== undefined && item.businessChildPrice2 !== null ? String(item.businessChildPrice2) : '',
      vipChildPrice: String(item.vipChildPrice ?? ''),
      vipChildPrice2: item.vipChildPrice2 !== undefined && item.vipChildPrice2 !== null ? String(item.vipChildPrice2) : '',
      economyInfantPrice: String(item.economyInfantPrice ?? ''),
      businessInfantPrice: String(item.businessInfantPrice ?? ''),
      vipInfantPrice: String(item.vipInfantPrice ?? ''),
      economyAdditionalPersonPrice: String(item.economyAdditionalPersonPrice ?? ''),
      businessAdditionalPersonPrice: String(item.businessAdditionalPersonPrice ?? ''),
      vipAdditionalPersonPrice: String(item.vipAdditionalPersonPrice ?? ''),
      economyExtraPersonPrices: Array.isArray(item.economyExtraPersonPrices) ? item.economyExtraPersonPrices.map(String) : [],
      businessExtraPersonPrices: Array.isArray(item.businessExtraPersonPrices) ? item.businessExtraPersonPrices.map(String) : [],
      vipExtraPersonPrices: Array.isArray(item.vipExtraPersonPrices) ? item.vipExtraPersonPrices.map(String) : [],
      economyDesc: item.economyDesc || '',
      businessDesc: item.businessDesc || '',
      vipDesc: item.vipDesc || '',
      specialRequests: Array.isArray(item.specialRequests) ? item.specialRequests : specialRequestsOptions.map((req) => req.id),
      allowedAddons: Array.isArray(item.allowedAddons) ? item.allowedAddons : paidAddonOptions.map((addon) => addon.id),
      availableDays: Array.isArray(item.availableDays) && item.availableDays.length ? item.availableDays : [1, 2, 3, 4, 5, 6, 7],
      availableDates: Array.isArray(item.availableDates) ? item.availableDates : [],
      stopSale: item.stopSale && typeof item.stopSale === 'object'
        ? { on: item.stopSale.on === true, from: item.stopSale.from || '', to: item.stopSale.to || '' }
        : { on: false, from: '', to: '' },
      duration: item.duration || '',
      description: item.description || '',
      descriptionEn: item.descriptionEn || item.description || '',
      tripDescription: item.tripDescription || item.description || '',
      tripDescriptionEn: item.tripDescriptionEn || item.descriptionEn || item.description || '',
      icon: item.icon || '✈️',
      image: item.image || '',
      images: item.images || [],
      videos: item.videos || [],
      locationUrl: item.locationUrl || '',
      videoUrl: item.videoUrl || '',
      commissionTier1: String(item.commissionTier1 ?? '10'),
      commissionTier2: String(item.commissionTier2 ?? '15'),
      commissionTier3: String(item.commissionTier3 ?? '20'),
      commissionTier4: String(item.commissionTier4 ?? '25'),
      commissionByTier: matrixFromRecord(item),
      groupPricing: groupPricingFromRecord(item),
      confirmationType: item.confirmationType === 'on-request' ? 'on-request' : 'instant',
      boatId: item.boatId || '',
      collectPayment: item.collectPayment === 'after' ? 'after' : 'before',
      hotelRating: String(item.hotelRating || '5'),
      hotelCity: item.hotelCity || 'hurghada',
      hotelAddress: item.hotelAddress || '',
      hotelDiscount: String(item.hotelDiscount || ''),
      hotelCancellationPolicy: item.hotelCancellationPolicy || item.customCancellationPolicy || '',
      customCancellationPolicy: item.customCancellationPolicy || item.hotelCancellationPolicy || '',
      // Rooms come from the record being edited, never from whatever the form
      // held before: falling back to prev.hotelRooms copied one package's rooms
      // into another package on save.
      hotelRooms: Array.isArray(item.hotelRooms) ? item.hotelRooms : [],
      pricingPeriods: Array.isArray(item.pricingPeriods) ? item.pricingPeriods : [],
      promotions: Array.isArray(item.promotions) ? item.promotions : [],
      stopSales: Array.isArray(item.stopSales) ? item.stopSales : []
    }));
    setRecordTranslationMeta(item.translationMeta || null);
    setPendingResets([]);
    setModalOpen(true);
  };

  // Handle Edit Trip Click
  const handleEditTripClick = (cityId, catId, trip) => {
    setEditingPackage(null);
    setEditingTrip({ cityId, catId, tripId: trip.id });
    setModalType('trip');
    setGroupCategory('all');
    const hasTiers = trip.enableTiers !== undefined ? trip.enableTiers === true : !!(trip.economyPrice && trip.businessPrice && trip.vipPrice && Number(trip.businessPrice) !== Number(trip.economyPrice));
    setUseTierPrices(hasTiers);
    setFormData({
      titleAr: trip.titleAr || '',
      titleEn: trip.titleEn || '',
      titleDe: trip.titleDe || '',
      titleFr: trip.titleFr || '',
      titleEs: trip.titleEs || '',
      titleIt: trip.titleIt || '',
      titleRu: trip.titleRu || '',
      titleTr: trip.titleTr || '',
      titleZh: trip.titleZh || '',
      titleJa: trip.titleJa || '',
      descriptionDe: trip.descriptionDe || '',
      descriptionFr: trip.descriptionFr || '',
      descriptionEs: trip.descriptionEs || '',
      descriptionIt: trip.descriptionIt || '',
      descriptionRu: trip.descriptionRu || '',
      descriptionTr: trip.descriptionTr || '',
      descriptionZh: trip.descriptionZh || '',
      descriptionJa: trip.descriptionJa || '',
      tripDescriptionDe: trip.tripDescriptionDe || '',
      tripDescriptionFr: trip.tripDescriptionFr || '',
      tripDescriptionEs: trip.tripDescriptionEs || '',
      tripDescriptionIt: trip.tripDescriptionIt || '',
      tripDescriptionRu: trip.tripDescriptionRu || '',
      tripDescriptionTr: trip.tripDescriptionTr || '',
      tripDescriptionZh: trip.tripDescriptionZh || '',
      tripDescriptionJa: trip.tripDescriptionJa || '',
      price: String(trip.price || ''),
      displayPrice: String(trip.displayPrice || ''),
      economyPrice: String(trip.economyPrice || trip.price || ''),
      businessPrice: String(trip.businessPrice || ''),
      vipPrice: String(trip.vipPrice || ''),
      childPrice: String(trip.childPrice || ''),
      childPrice2: String(trip.childPrice2 !== undefined && trip.childPrice2 !== null ? trip.childPrice2 : ''),
      economyChildPrice: String(trip.economyChildPrice || ''),
      economyChildPrice2: String(trip.economyChildPrice2 !== undefined && trip.economyChildPrice2 !== null ? trip.economyChildPrice2 : ''),
      businessChildPrice: String(trip.businessChildPrice || ''),
      businessChildPrice2: String(trip.businessChildPrice2 !== undefined && trip.businessChildPrice2 !== null ? trip.businessChildPrice2 : ''),
      vipChildPrice: String(trip.vipChildPrice || ''),
      vipChildPrice2: String(trip.vipChildPrice2 !== undefined && trip.vipChildPrice2 !== null ? trip.vipChildPrice2 : ''),
      infantPrice: String(trip.infantPrice || ''),
      economyInfantPrice: String(trip.economyInfantPrice || ''),
      businessInfantPrice: String(trip.businessInfantPrice || ''),
      vipInfantPrice: String(trip.vipInfantPrice || ''),
      additionalPersonPrice: String(trip.additionalPersonPrice || ''),
      extraPersonTiers: Array.isArray(trip.extraPersonTiers) ? trip.extraPersonTiers.map(String) : [],
      economyAdditionalPersonPrice: String(trip.economyAdditionalPersonPrice || trip.additionalPersonPrice || ''),
      businessAdditionalPersonPrice: String(trip.businessAdditionalPersonPrice || ''),
      vipAdditionalPersonPrice: String(trip.vipAdditionalPersonPrice || ''),
      economyExtraPersonPrices: Array.isArray(trip.economyExtraPersonPrices) ? trip.economyExtraPersonPrices.map(String) : [],
      businessExtraPersonPrices: Array.isArray(trip.businessExtraPersonPrices) ? trip.businessExtraPersonPrices.map(String) : [],
      vipExtraPersonPrices: Array.isArray(trip.vipExtraPersonPrices) ? trip.vipExtraPersonPrices.map(String) : [],
      commissionTier1: String(trip.commissionTier1 ?? '10'),
      commissionTier2: String(trip.commissionTier2 ?? '15'),
      commissionTier3: String(trip.commissionTier3 ?? '20'),
      commissionTier4: String(trip.commissionTier4 ?? '25'),
      commissionByTier: matrixFromRecord(trip),
      groupPricing: groupPricingFromRecord(trip),
      confirmationType: trip.confirmationType === 'on-request' ? 'on-request' : 'instant',
      boatId: trip.boatId || '',
      collectPayment: trip.collectPayment === 'after' ? 'after' : 'before',
      duration: trip.duration || '',
      category: catId,
      city: cityId,
      description: trip.description || '',
      tripDescription: trip.tripDescription || '',
      tripDescriptionEn: trip.tripDescriptionEn || trip.tripDescription || trip.descriptionEn || trip.description || '',
      icon: trip.icon || '✈️',
      image: trip.image || '',
      images: trip.images || [],
      videos: trip.videos || [],
      locationUrl: trip.locationUrl || '',
      videoUrl: trip.videoUrl || '',
      economyDesc: trip.economyDesc || '',
      businessDesc: trip.businessDesc || '',
      vipDesc: trip.vipDesc || '',
      specialRequests: Array.isArray(trip.specialRequests) ? trip.specialRequests : specialRequestsOptions.map((req) => req.id),
      // A record saved before these two fields existed has no choice stored, so
      // the form opens showing what the site does today: every extra and every
      // day. Saving then records the operator's own choice explicitly.
      allowedAddons: Array.isArray(trip.allowedAddons) ? trip.allowedAddons : paidAddonOptions.map((addon) => addon.id),
      availableDays: Array.isArray(trip.availableDays) && trip.availableDays.length ? trip.availableDays : [1, 2, 3, 4, 5, 6, 7],
      availableDates: Array.isArray(trip.availableDates) ? trip.availableDates : [],
      stopSale: trip.stopSale && typeof trip.stopSale === 'object'
        ? { on: trip.stopSale.on === true, from: trip.stopSale.from || '', to: trip.stopSale.to || '' }
        : { on: false, from: '', to: '' },
      customCancellationPolicy: trip.customCancellationPolicy || '',
      hotelRating: trip.hotelRating || '5',
      hotelCity: trip.hotelCity || cityId || 'hurghada',
      hotelAddress: trip.hotelAddress || '',
      hotelDiscount: trip.hotelDiscount || '',
      hotelCancellationPolicy: trip.hotelCancellationPolicy || '',
      // No seeded rooms: an empty list, so saving a trip never invents rooms
      // the operator did not enter.
      hotelRooms: Array.isArray(trip.hotelRooms) ? trip.hotelRooms : [],
      pricingPeriods: Array.isArray(trip.pricingPeriods) ? trip.pricingPeriods : [],
      promotions: Array.isArray(trip.promotions) ? trip.promotions : [],
      stopSales: Array.isArray(trip.stopSales) ? trip.stopSales : []
    });
    setRecordTranslationMeta(trip.translationMeta || null);
    setPendingResets([]);
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    if (modalType === 'trip') {
      const { city, category, titleEn, titleDe, titleAr, price, economyPrice, businessPrice, vipPrice, childPrice, childPrice2, economyChildPrice, economyChildPrice2, businessChildPrice, businessChildPrice2, vipChildPrice, vipChildPrice2, infantPrice, economyInfantPrice, businessInfantPrice, vipInfantPrice, additionalPersonPrice, economyAdditionalPersonPrice, businessAdditionalPersonPrice, vipAdditionalPersonPrice, duration, image, images, locationUrl, videoUrl, economyDesc, businessDesc, vipDesc, tripDescription, tripDescriptionEn, specialRequests } = formData;
      
      const targetCity = city || selectedCity || 'hurghada';
      const targetCategory = resolveStoredSection(category, editingTrip?.catId) || 'sea-trips';
      const basePrice = useTierPrices ? (parseFloat(economyPrice) || 0) : parseFloat(price);
      
      const effectiveTitleEn = titleEn || titleAr || titleDe;
      const effectiveDesc = tripDescriptionEn || tripDescription || '';

      if (!effectiveTitleEn || !(basePrice > 0)) {
        alert('Please fill in the title and base price!');
        return;
      }

      setIsTranslating(true);

      const tripPayload = {
        slug: targetCity,
        category: targetCategory,
        // Only a language a person typed is sent. Everything else is generated
        // on the server when the record is saved and stored on the document, so
        // an empty field never overwrites a stored translation and no language
        // is ever filled with the English text.
        titleAr: titleAr || undefined,
        titleEn: effectiveTitleEn,
        titleDe: titleDe || undefined,
        titleFr: formData.titleFr || undefined,
        titleEs: formData.titleEs || undefined,
        titleIt: formData.titleIt || undefined,
        titleRu: formData.titleRu || undefined,
        titleTr: formData.titleTr || undefined,
        titleZh: formData.titleZh || undefined,
        titleJa: formData.titleJa || undefined,
        price: basePrice,
        displayPrice: formData.displayPrice ? (parseFloat(formData.displayPrice) || null) : null,
        enableTiers: useTierPrices,
        economyPrice: useTierPrices ? (parseFloat(economyPrice) || basePrice) : basePrice,
        businessPrice: useTierPrices ? (parseFloat(businessPrice) || null) : null,
        vipPrice: useTierPrices ? (parseFloat(vipPrice) || null) : null,
        childPrice: parseFloat(childPrice) || 0,
        childPrice2: childPrice2 !== '' && childPrice2 !== undefined ? (parseFloat(childPrice2) || 0) : null,
        economyChildPrice: useTierPrices ? (parseFloat(economyChildPrice) || 0) : 0,
        economyChildPrice2: useTierPrices && economyChildPrice2 !== '' && economyChildPrice2 !== undefined ? (parseFloat(economyChildPrice2) || 0) : null,
        businessChildPrice: useTierPrices ? (parseFloat(businessChildPrice) || 0) : 0,
        businessChildPrice2: useTierPrices && businessChildPrice2 !== '' && businessChildPrice2 !== undefined ? (parseFloat(businessChildPrice2) || 0) : null,
        vipChildPrice: useTierPrices ? (parseFloat(vipChildPrice) || 0) : 0,
        vipChildPrice2: useTierPrices && vipChildPrice2 !== '' && vipChildPrice2 !== undefined ? (parseFloat(vipChildPrice2) || 0) : null,
        infantPrice: parseFloat(infantPrice) || 0,
        economyInfantPrice: useTierPrices ? (parseFloat(economyInfantPrice) || 0) : 0,
        businessInfantPrice: useTierPrices ? (parseFloat(businessInfantPrice) || 0) : 0,
        vipInfantPrice: useTierPrices ? (parseFloat(vipInfantPrice) || 0) : 0,
        additionalPersonPrice: parseFloat(additionalPersonPrice) || 0,
        extraPersonTiers: (formData.extraPersonTiers || []).map(v => parseFloat(v)).filter(v => !isNaN(v) && v >= 0),
        economyExtraPersonPrices: cleanPriceInputs(formData.economyExtraPersonPrices),
        businessExtraPersonPrices: cleanPriceInputs(formData.businessExtraPersonPrices),
        vipExtraPersonPrices: cleanPriceInputs(formData.vipExtraPersonPrices),
        commissionTier1: parseFloat(formData.commissionTier1) || 0,
        commissionTier2: parseFloat(formData.commissionTier2) || 0,
        commissionTier3: parseFloat(formData.commissionTier3) || 0,
        commissionTier4: parseFloat(formData.commissionTier4) || 0,
        commissionByTier: useTierPrices ? commissionMatrixPayload(formData.commissionByTier) : null,
        groupPricing: groupPricingPayload(formData.groupPricing),
        confirmationType: formData.confirmationType === 'on-request' ? 'on-request' : 'instant',
        boatId: String(formData.boatId || ''),
        collectPayment: formData.collectPayment === 'after' ? 'after' : 'before',
        economyAdditionalPersonPrice: useTierPrices ? (parseFloat(economyAdditionalPersonPrice) || parseFloat(additionalPersonPrice) || 0) : (parseFloat(additionalPersonPrice) || 0),
        businessAdditionalPersonPrice: useTierPrices ? (parseFloat(businessAdditionalPersonPrice) || 0) : 0,
        vipAdditionalPersonPrice: useTierPrices ? (parseFloat(vipAdditionalPersonPrice) || 0) : 0,
        duration,
        image: image || '/egypt_bg.webp',
        images: images || [],
        videos: formData.videos || [],
        locationUrl: locationUrl || '',
        videoUrl: videoUrl || '',
        tripDescription: effectiveDesc,
        tripDescriptionEn: effectiveDesc,
        tripDescriptionDe: formData.tripDescriptionDe || undefined,
        tripDescriptionFr: formData.tripDescriptionFr || undefined,
        tripDescriptionEs: formData.tripDescriptionEs || undefined,
        tripDescriptionIt: formData.tripDescriptionIt || undefined,
        tripDescriptionRu: formData.tripDescriptionRu || undefined,
        tripDescriptionTr: formData.tripDescriptionTr || undefined,
        tripDescriptionZh: formData.tripDescriptionZh || undefined,
        tripDescriptionJa: formData.tripDescriptionJa || undefined,
        economyDesc: economyDesc || '',
        businessDesc: businessDesc || '',
        vipDesc: vipDesc || '',
        specialRequests: specialRequests || [],
        allowedAddons: Array.isArray(formData.allowedAddons) ? formData.allowedAddons : [],
        availableDays: Array.isArray(formData.availableDays) ? formData.availableDays : [],
        availableDates: Array.isArray(formData.availableDates) ? formData.availableDates : [],
        stopSale: formData.stopSale && typeof formData.stopSale === 'object'
          ? { on: formData.stopSale.on === true, from: formData.stopSale.from || '', to: formData.stopSale.to || '' }
          : { on: false, from: '', to: '' },
        customCancellationPolicy: formData.customCancellationPolicy || '',
        // Languages the operator handed back to the translator; the server
        // translates them again on this save.
        resetTranslations: pendingResets.length ? pendingResets : undefined,
      };
      
      try {
        let result;
        if (editingTrip) {
          // --- EDIT TRIP ---
          const payloadWithMeta = {
            ...tripPayload,
            slug: targetCity,
            category: targetCategory,
            id: editingTrip.tripId,
          };
          result = await updateTrip(editingTrip.tripId, payloadWithMeta);

          if (result) {
            // ✅ Update local state directly
            setTripsData(prev => {
              const nextState = { ...prev };
              // Remove old trip entry if city/cat changed
              if (prev[editingTrip.cityId]?.[editingTrip.catId]) {
                const oldCatTrips = prev[editingTrip.cityId][editingTrip.catId].filter(
                  t => String(t.id) !== String(editingTrip.tripId)
                );
                nextState[editingTrip.cityId] = {
                  ...(nextState[editingTrip.cityId] || {}),
                  [editingTrip.catId]: oldCatTrips
                };
              }
              // Insert/update in target city & category
              const targetCityTrips = { ...(nextState[targetCity] || {}) };
              const targetCatTrips = [...(targetCityTrips[targetCategory] || [])];
              const existsIndex = targetCatTrips.findIndex(t => String(t.id) === String(editingTrip.tripId));
              if (existsIndex >= 0) {
                targetCatTrips[existsIndex] = { ...targetCatTrips[existsIndex], ...payloadWithMeta };
              } else {
                targetCatTrips.push({ ...payloadWithMeta });
              }
              targetCityTrips[targetCategory] = targetCatTrips;
              nextState[targetCity] = targetCityTrips;
              return nextState;
            });
          }
        } else {
          // --- ADD NEW TRIP ---
          result = await addTrip(targetCity, targetCategory, tripPayload);

          if (result) {
            // ✅ Immediately add new trip to local state - no Firebase reload needed
            const newTrip = { ...tripPayload, id: result.id || result, slug: targetCity, category: targetCategory };
            setTripsData(prev => {
              const cityTrips = prev[targetCity] || {};
              const catTrips = cityTrips[targetCategory] || [];
              return {
                ...prev,
                [targetCity]: { ...cityTrips, [targetCategory]: [...catTrips, newTrip] },
              };
            });
          }
        }

        if (!result) {
          alert('❌ Failed to save to database. Please check your internet connection and try again.');
          setIsTranslating(false);
          return;
        }

        const wasEditing = !!editingTrip;
        const savedTripId = wasEditing ? editingTrip.tripId : (result && (result.id || result));

        // Read-after-write. The editor stays open with the entered values until the
        // record it just wrote reads back with the same field values, so an
        // unconfirmed save never looks like a success and never loses the form.
        // Read the saved document itself, not the list: a warm list entry can
        // still hold the pre-save copy, and comparing old against old would call
        // an edit confirmed that never landed.
        let readBackTrip = null;
        let readBackFailed = false;
        try {
          const direct = await getTripForAdmin(savedTripId, targetCity, targetCategory);
          if (direct === null) readBackFailed = true;
          else if (direct && direct.found && direct.item) readBackTrip = direct.item;
        } catch (e) {
          readBackFailed = true;
        }
        const openedTripForm = openedFormJson ? JSON.parse(openedFormJson) : null;
        const changedKeys = editedFormKeys(tripPayload, formData, openedTripForm);
        const sameValue = (a, b) => String(a ?? '') === String(b ?? '');
        const differing = readBackTrip ? changedKeys.filter(k => !sameValue(readBackTrip[k], tripPayload[k])) : [];

        if (!readBackTrip || differing.length > 0) {
          alert(readBackFailed
            ? 'Saved, but not confirmed: the record could not be read back just now. Your values are still in the form; check again before relying on this change.'
            : (!readBackTrip
              ? 'Saved, but not confirmed: the record was not found when read back. Your values are still in the form; check again before relying on this change.'
              : `Saved, but not confirmed: the read-back still shows different values for ${differing.slice(0, 4).join(', ')}. Your values are still in the form; check again before relying on this change.`));
          // The list was updated optimistically; put it back to what is actually
          // stored so an unconfirmed save does not look applied in the table.
          await reloadCurrentCity();
          return;
        }

        setModalOpen(false);
        setEditingTrip(null);
        setFormData({ titleAr:'',titleEn:'',titleDe:'',titleFr:'',titleEs:'',titleIt:'',titleRu:'',titleTr:'',titleZh:'',titleJa:'',price:'',economyPrice:'',businessPrice:'',vipPrice:'',childPrice:'',economyChildPrice:'',businessChildPrice:'',vipChildPrice:'',infantPrice:'',economyInfantPrice:'',businessInfantPrice:'',vipInfantPrice:'',additionalPersonPrice:'',duration:'',category:'',city:'',description:'',descriptionEn:'',tripDescription:'',tripDescriptionEn:'',icon:'✈️',image:'',images:[],locationUrl:'',videoUrl:'', economyDesc:'', businessDesc:'', vipDesc:'', specialRequests:[], allowedAddons:[], availableDays:[1,2,3,4,5,6,7], availableDates:[], stopSale:{on:false,from:'',to:''} });
        setUseTierPrices(false);
        await reloadCurrentCity();
        // The reload can still return the pre-save copy from the tagged cache, so
        // put the record that was just verified back into its row.
        setTripsData(prev => {
          const cityTrips = prev[targetCity];
          if (!cityTrips) return prev;
          return {
            ...prev,
            [targetCity]: {
              ...cityTrips,
              [targetCategory]: withConfirmedRow(cityTrips[targetCategory] || [], readBackTrip),
            },
          };
        });
        alert(wasEditing ? '✅ Service updated successfully!' : '✅ Service added successfully!');
      } catch (err) {
        console.error('Error saving trip:', err);
        alert('❌ An error occurred while saving the service.');
      } finally {
        setIsTranslating(false);
      }
    } else {
      const { category, titleAr, titleEn, price, duration, descriptionEn, icon, image, images, economyPrice, businessPrice, vipPrice, childPrice, economyChildPrice, businessChildPrice, vipChildPrice, infantPrice, economyInfantPrice, businessInfantPrice, vipInfantPrice, additionalPersonPrice, economyAdditionalPersonPrice, businessAdditionalPersonPrice, vipAdditionalPersonPrice } = formData;
      // An empty base price is allowed for a package: its price can live in the
      // room categories instead. What is not allowed is a price that was typed
      // and is not a number - parseFloat('') is NaN, and NaN used to slip past
      // the old `basePrice <= 0` check and be stored as a null price.
      const typedPrice = String(price ?? '').trim();
      const basePrice = useTierPrices ? (parseFloat(economyPrice) || 0) : parseFloat(typedPrice);
      const hasUsablePrice = Number.isFinite(basePrice) && basePrice > 0;
      if (!useTierPrices && typedPrice !== '' && !Number.isFinite(basePrice)) {
        alert('The base price is not a valid number.');
        return;
      }
      
      const effectiveTitleEn = titleEn || titleAr;
      const effectiveTitleAr = titleAr || titleEn;
      if (!effectiveTitleEn) {
        alert('Please fill in the title!');
        return;
      }
      if (useTierPrices && !hasUsablePrice) {
        alert('Please fill in the economy price!');
        return;
      }

      setIsTranslating(true);

      try {
        const targetPkgId = editingPackage
          ? String(formData.category || editingPackage.pkgId || category)
          : String(category);
        // The record being edited, as the panel last read it. Used only for the
        // fields this form does not show: a package that carries tier prices
        // must not lose them just because the package form has no tier inputs.
        const originalPkgRecord = editingPackage
          ? (packagesData[editingPackage.pkgId] || []).find(i => String(i.id) === String(editingPackage.itemId)) || null
          : null;
        const pkgHadTiers = originalPkgRecord?.enableTiers === true;
        const packagePayload = {
          // Same rule as the trip form: only a language a person typed travels
          // with the save. The server generates and stores the rest.
          titleAr: effectiveTitleAr,
          titleEn: effectiveTitleEn,
          titleDe: formData.titleDe || undefined,
          titleFr: formData.titleFr || undefined,
          titleEs: formData.titleEs || undefined,
          titleIt: formData.titleIt || undefined,
          titleRu: formData.titleRu || undefined,
          titleTr: formData.titleTr || undefined,
          titleZh: formData.titleZh || undefined,
          titleJa: formData.titleJa || undefined,
          // Empty stays empty (null): a package priced by its room categories
          // must not be given a price nobody typed.
          price: hasUsablePrice ? basePrice : null,
          // The package form has the same "Display Starting From" field as the
          // trip form; it was simply never sent, so a package offer price was
          // dropped on save and the field came back empty on the next open.
          displayPrice: formData.displayPrice ? (parseFloat(formData.displayPrice) || null) : null,
          enableTiers: pkgHadTiers,
          economyPrice: pkgHadTiers
            ? (parseFloat(economyPrice) || Number(originalPkgRecord?.economyPrice) || (hasUsablePrice ? basePrice : null))
            : (hasUsablePrice ? basePrice : null),
          businessPrice: pkgHadTiers
            ? (parseFloat(businessPrice) || Number(originalPkgRecord?.businessPrice) || null)
            : null,
          vipPrice: pkgHadTiers
            ? (parseFloat(vipPrice) || Number(originalPkgRecord?.vipPrice) || null)
            : null,
          childPrice: parseFloat(childPrice) || 0,
          // Second-child price travels with the record too: the package form has
          // no field for it, and dropping it on save reset it for every edit.
          childPrice2: formData.childPrice2 === '' || formData.childPrice2 === undefined
            ? null
            : (parseFloat(formData.childPrice2) || 0),
          economyChildPrice: pkgHadTiers ? (parseFloat(economyChildPrice) || 0) : 0,
          businessChildPrice: pkgHadTiers ? (parseFloat(businessChildPrice) || 0) : 0,
          vipChildPrice: pkgHadTiers ? (parseFloat(vipChildPrice) || 0) : 0,
          infantPrice: parseFloat(infantPrice) || 0,
          economyInfantPrice: pkgHadTiers ? (parseFloat(economyInfantPrice) || 0) : 0,
          businessInfantPrice: pkgHadTiers ? (parseFloat(businessInfantPrice) || 0) : 0,
          vipInfantPrice: pkgHadTiers ? (parseFloat(vipInfantPrice) || 0) : 0,
          additionalPersonPrice: parseFloat(additionalPersonPrice) || 0,
        extraPersonTiers: (formData.extraPersonTiers || []).map(v => parseFloat(v)).filter(v => !isNaN(v) && v >= 0),
        economyExtraPersonPrices: cleanPriceInputs(formData.economyExtraPersonPrices),
        businessExtraPersonPrices: cleanPriceInputs(formData.businessExtraPersonPrices),
        vipExtraPersonPrices: cleanPriceInputs(formData.vipExtraPersonPrices),
        commissionTier1: parseFloat(formData.commissionTier1) || 0,
        commissionTier2: parseFloat(formData.commissionTier2) || 0,
        commissionTier3: parseFloat(formData.commissionTier3) || 0,
        commissionTier4: parseFloat(formData.commissionTier4) || 0,
        commissionByTier: pkgHadTiers ? commissionMatrixPayload(formData.commissionByTier) : null,
        groupPricing: groupPricingPayload(formData.groupPricing),
        confirmationType: formData.confirmationType === 'on-request' ? 'on-request' : 'instant',
        boatId: String(formData.boatId || ''),
        collectPayment: formData.collectPayment === 'after' ? 'after' : 'before',
          economyAdditionalPersonPrice: pkgHadTiers ? (parseFloat(economyAdditionalPersonPrice) || parseFloat(additionalPersonPrice) || 0) : (parseFloat(additionalPersonPrice) || 0),
          businessAdditionalPersonPrice: pkgHadTiers ? (parseFloat(businessAdditionalPersonPrice) || 0) : 0,
          vipAdditionalPersonPrice: pkgHadTiers ? (parseFloat(vipAdditionalPersonPrice) || 0) : 0,
          duration: duration || '',
          description: descriptionEn,
          descriptionEn: descriptionEn,
          descriptionDe: formData.descriptionDe || undefined,
          descriptionFr: formData.descriptionFr || undefined,
          descriptionEs: formData.descriptionEs || undefined,
          descriptionIt: formData.descriptionIt || undefined,
          descriptionRu: formData.descriptionRu || undefined,
          descriptionTr: formData.descriptionTr || undefined,
          descriptionZh: formData.descriptionZh || undefined,
          descriptionJa: formData.descriptionJa || undefined,
          icon: icon || '✈️',
          image: image || '',
          images: images || [],
          videos: formData.videos || [],
          specialRequests: Array.isArray(formData.specialRequests) ? formData.specialRequests : [],
          allowedAddons: Array.isArray(formData.allowedAddons) ? formData.allowedAddons : [],
          availableDays: Array.isArray(formData.availableDays) ? formData.availableDays : [],
          availableDates: Array.isArray(formData.availableDates) ? formData.availableDates : [],
          stopSale: formData.stopSale && typeof formData.stopSale === 'object'
            ? { on: formData.stopSale.on === true, from: formData.stopSale.from || '', to: formData.stopSale.to || '' }
            : { on: false, from: '', to: '' },
          // Hotel Specific Payload attributes
          isHotel: targetPkgId === 'relaxation',
          hotelRating: formData.hotelRating || '5',
          hotelCity: formData.hotelCity || 'hurghada',
          hotelAddress: formData.hotelAddress || '',
          hotelDiscount: parseFloat(formData.hotelDiscount) || 0,
          customCancellationPolicy: formData.customCancellationPolicy || formData.hotelCancellationPolicy || '',
          hotelCancellationPolicy: formData.hotelCancellationPolicy || '',
          // Spread the room first: a room carries its own translations
          // (nameDe, descriptionRu, ...) and the panel can edit them by hand.
          // Rebuilding the object from a fixed list dropped them on every save.
          hotelRooms: (formData.hotelRooms || []).map(r => ({
            ...r,
            id: r.id,
            nameAr: r.nameAr,
            nameEn: r.nameEn,
            priceSingle: parseFloat(r.priceSingle) || 0,
            priceDouble: parseFloat(r.priceDouble) || 0,
            priceTriple: parseFloat(r.priceTriple) || 0,
            descriptionAr: r.descriptionAr || '',
            descriptionEn: r.descriptionEn || '',
            image: r.image || ''
          })),
          // Date-based pricing, saved on the same record. Numbers are coerced
          // here so a field left as text never reaches the engine as a string
          // it cannot use.
          pricingPeriods: (formData.pricingPeriods || []).map((period) => ({
            ...period,
            roomId: String(period.roomId || ''),
            from: period.from || '',
            to: period.to || '',
            priceSingle: parseFloat(period.priceSingle) || 0,
            priceDouble: parseFloat(period.priceDouble) || 0,
            priceTriple: parseFloat(period.priceTriple) || 0,
            enabled: period.enabled !== false,
          })),
          promotions: (formData.promotions || []).map((promo) => ({
            ...promo,
            scope: promo.scope === 'room' ? 'room' : 'hotel',
            roomId: promo.scope === 'room' ? String(promo.roomId || '') : null,
            type: promo.type === 'fixed' ? 'fixed' : 'percent',
            value: parseFloat(promo.value) || 0,
            minNights: parseInt(promo.minNights, 10) || 0,
            dates: Array.isArray(promo.dates) ? promo.dates : [],
            stackable: promo.stackable === true,
            enabled: promo.enabled !== false,
          })),
          stopSales: (formData.stopSales || []).map((sale) => ({
            ...sale,
            scope: sale.scope === 'room' ? 'room' : 'hotel',
            roomId: sale.scope === 'room' ? String(sale.roomId || '') : null,
            from: sale.from || '',
            to: sale.to || '',
            reason: sale.reason || '',
            enabled: sale.enabled !== false,
          })),
          resetTranslations: pendingResets.length ? pendingResets : undefined
        };

        // The same validators the panels use, run once more over everything this
        // record is about to save: a clash must not reach the database because a
        // row was edited around the panel.
        {
          const roomIds = (formData.hotelRooms || []).map((room) => String(room.id));
          const problems = [];
          (packagePayload.pricingPeriods || []).forEach((period, index) => {
            const result = validatePeriod(period, { periods: packagePayload.pricingPeriods, roomIds, ignoreId: period.id });
            if (!result.ok) problems.push(`فترة سعر #${index + 1}: ${arabicPricingError(result.errors[0])}`);
          });
          (packagePayload.promotions || []).forEach((promo, index) => {
            const result = validatePromotion(promo, { roomIds });
            if (!result.ok) problems.push(`عرض #${index + 1} (${promo.name || 'بدون اسم'}): ${arabicPricingError(result.errors[0])}`);
          });
          (packagePayload.stopSales || []).forEach((sale, index) => {
            const result = validateStopSale(sale, { roomIds });
            if (!result.ok) problems.push(`إيقاف بيع #${index + 1}: ${arabicPricingError(result.errors[0])}`);
          });
          if (problems.length) {
            alert(`لم يتم الحفظ، صحّح الآتي أولاً:\n\n${problems.join('\n')}`);
            return;
          }
        }

        const wasEditingPkg = !!editingPackage;
        const previousPkgId = wasEditingPkg ? String(editingPackage.pkgId || category) : '';
        // A failed save now says why: the route already explains itself
        // ("the stored values do not match", "the database could not be
        // reached"), and the panel used to replace every one of those with a
        // generic "Error saving package", which made a real failure look random.
        let saveFailure = '';
        let success = null;
        if (wasEditingPkg) {
          const res = await updatePackage(targetPkgId, editingPackage.itemId, { ...packagePayload, pkgId: targetPkgId, id: editingPackage.itemId });
          if (res && res.ok) success = { id: editingPackage.itemId };
          else saveFailure = (res && res.message) || 'The server did not confirm the save.';
        } else {
          success = await addPackage(category, packagePayload);
          if (!success) saveFailure = 'The server did not confirm the save.';
        }

        if (success) {
          // Same read-after-write rule as trips, on the saved document itself.
          const savedPkgId = wasEditingPkg ? editingPackage.itemId : (success.id || null);
          let savedPkg = null;
          let pkgReadBackFailed = false;
          if (!savedPkgId) {
            pkgReadBackFailed = true;
          } else {
            try {
              const direct = await getPackageForAdmin(targetPkgId, savedPkgId);
              if (direct === null) pkgReadBackFailed = true;
              else if (direct && direct.found && direct.item) savedPkg = direct.item;
            } catch (e) {
              pkgReadBackFailed = true;
            }
          }
          const openedPkgForm = openedFormJson ? JSON.parse(openedFormJson) : null;
          const pkgChangedKeys = editedFormKeys(packagePayload, formData, openedPkgForm);
          // An empty price is stored as null. Comparing it against the NaN the
          // form produces for an empty number field used to report a successful
          // save as "not confirmed, the read-back still shows different values
          // for price". Every empty spelling counts as the same value here.
          const samePkgValue = (a, b) => {
            const norm = (v) => (v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v)) ? '' : String(v));
            return norm(a) === norm(b);
          };
          const pkgDiffering = savedPkg ? pkgChangedKeys.filter(k => !samePkgValue(savedPkg[k], packagePayload[k])) : [];
          if (!savedPkg || pkgDiffering.length > 0) {
            alert(pkgReadBackFailed
              ? 'Saved, but not confirmed: the package could not be read back just now. Your values are still in the form; check again before relying on this change.'
              : (!savedPkg
                ? 'Saved, but not confirmed: the package was not found when read back. Your values are still in the form; check again before relying on this change.'
                : `Saved, but not confirmed: the read-back still shows different values for ${pkgDiffering.slice(0, 4).join(', ')}. Your values are still in the form; check again before relying on this change.`));
            await reloadCurrentPackage();
            return;
          }
          alert(wasEditingPkg ? 'Package updated successfully!' : 'Package added successfully!');
          setModalOpen(false);
          setEditingPackage(null);
          setFormData({ titleAr:'',titleEn:'',titleDe:'',titleFr:'',titleEs:'',titleIt:'',titleRu:'',titleTr:'',titleZh:'',titleJa:'',price:'',economyPrice:'',businessPrice:'',vipPrice:'',childPrice:'',economyChildPrice:'',businessChildPrice:'',vipChildPrice:'',infantPrice:'',economyInfantPrice:'',businessInfantPrice:'',vipInfantPrice:'',additionalPersonPrice:'',duration:'',category:'',city:'',description:'',descriptionEn:'',tripDescription:'',tripDescriptionEn:'',icon:'✈️',image:'',images:[],videos:[] });
          setUseTierPrices(false);
          // A type change moves the card between tabs, so both the tab it left
          // and the tab it landed in have to be refetched.
          if (wasEditingPkg && previousPkgId && previousPkgId !== targetPkgId) {
            setPackagesData(prev => {
              const next = { ...prev };
              delete next[previousPkgId];
              delete next[targetPkgId];
              return next;
            });
            setSelectedPkgType(targetPkgId);
          }
          await reloadCurrentPackage();
          // Same reason as trips: the verified record wins over a stale list.
          setPackagesData(prev => ({
            ...prev,
            [targetPkgId]: withConfirmedRow(prev[targetPkgId] || [], savedPkg),
          }));
        } else {
          alert(`Error saving package: ${saveFailure}`);
        }
      } catch (err) {
        console.error('Error adding package:', err);
        alert('Error saving package.');
      } finally {
        setIsTranslating(false);
      }
    }
  };

  const handleDeleteTrip = async (cityId, catId, tripId) => {
    if (confirm('Are you sure you want to delete this service? This action cannot be undone.')) {
      // 1. Add to local deleted set IMMEDIATELY – prevents it re-appearing from static data
      setLocalDeletedTripIds(prev => new Set([...prev, String(tripId)]));

      // 2. Optimistically remove from screen state
      setTripsData(prev => {
        const cityTrips = prev[cityId];
        if (!cityTrips) return prev;
        return {
          ...prev,
          [cityId]: {
            ...cityTrips,
            [catId]: (cityTrips[catId] || []).filter(item => String(item.id) !== String(tripId))
          }
        };
      });

      try {
        const response = await deleteTrip(cityId, catId, tripId);
        // The removal above was optimistic. A delete that failed or could not be
        // confirmed has to put the row back instead of leaving it hidden.
        if (!response || !response.success) {
          setLocalDeletedTripIds(prev => {
            const next = new Set(prev);
            next.delete(String(tripId));
            return next;
          });
          await reloadCurrentCity();
          alert(!response
            ? 'Delete failed: the panel could not reach the server. Nothing was removed.'
            : (response.error === 'delete_not_confirmed'
              ? 'Delete not confirmed: the server reported the delete but the record is still stored. Nothing was removed.'
              : (response.error === 'delete_failed'
                ? 'Delete failed: the database could not be reached. Nothing was removed.'
                : 'Delete failed: the record was not removed.')));
          return;
        }
        await reloadCurrentCity();
        alert(response.already_absent
          ? 'Already removed: that service was no longer in the database.'
          : (response.tombstone === false
            ? 'Deleted, but the deletion marker could not be written: a sample trip may reappear in this city.'
            : 'Service deleted.'));
      } catch (err) {
        console.error('Error deleting trip:', err);
        setLocalDeletedTripIds(prev => {
          const next = new Set(prev);
          next.delete(String(tripId));
          return next;
        });
        await reloadCurrentCity();
        alert('Delete failed: the record was not removed.');
      }
    }
  };

  const handleDeletePackage = async (pkgId, itemUniqueId) => {
    if (confirm('Are you sure you want to delete this package?')) {
      try {
        // Optimistically remove from UI state immediately. The lists are kept per
        // package type (packagesData[pkgId]), so the row has to be taken out of
        // that list: writing `items` created an unused key and left the row on
        // screen, which looked like the delete had failed.
        setPackagesData(prev => {
          const current = prev?.[pkgId];
          if (!Array.isArray(current)) return prev;
          return {
            ...prev,
            [pkgId]: current.filter(item => String(item.id) !== String(itemUniqueId))
          };
        });

        const response = await deletePackage(pkgId, itemUniqueId);
        if (!response || !response.success) {
          await reloadCurrentPackage();
          alert(!response
            ? 'Delete failed: the panel could not reach the server. Nothing was removed.'
            : (response.error === 'delete_not_confirmed'
              ? 'Delete not confirmed: the server reported the delete but the record is still stored. Nothing was removed.'
              : (response.error === 'delete_failed'
                ? 'Delete failed: the database could not be reached. Nothing was removed.'
                : 'Delete failed: the record was not removed.')));
          return;
        }
        await reloadCurrentPackage();
        alert(response.already_absent ? 'Already removed: that package was no longer in the database.' : 'Package deleted.');
      } catch (err) {
        console.error('Error deleting package:', err);
        await reloadCurrentPackage();
        alert('Delete failed: the record was not removed.');
      }
    }
  };

  return (
    <div className={styles.servicesPage}>
      {/* Top Header */}
      <div className={styles.header}>
        <div>
          <h2>Services & Trips Management</h2>
          <p className={styles.subtitle}>Control all trips and tour packages available on the platform.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
          <button 
            className="btn btn-primary" 
            onClick={() => {
              setEditingTrip(null);
              setModalType('trip');
              // The header button is the "no section in mind" entry point, so it
              // starts from the city's first section.
              const cityData = cities.find(c => c.id === selectedCity);
              setFormData(prev => ({ ...prev, city: selectedCity, category: cityData ? cityData.categories[0].id : '' }));
              setRecordTranslationMeta(null);
              setPendingResets([]);
              setModalOpen(true);
            }}
          >
            <span>➕</span> Add New Trip
          </button>
          <button
            onClick={handleTranslateAllTrips}
            disabled={isTranslating}
            style={{
              background: isTranslating ? 'rgba(16,185,129,0.15)' : 'linear-gradient(135deg,#059669,#10b981)',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              padding: '0.6rem 1.1rem',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: isTranslating ? 'not-allowed' : 'pointer',
              opacity: isTranslating ? 0.7 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 8px rgba(16,185,129,0.25)',
              transition: 'all 0.2s ease'
            }}
          >
            {isTranslating ? (translateProgress || '⏳ Translating...') : '🌐 Translate stored content'}
          </button>
          <button 
            className="btn btn-ocean" 
            onClick={() => { 
              setModalType('package'); 
              setFormData(prev => ({ ...prev, category: selectedPkgType }));
              setRecordTranslationMeta(null);
              setPendingResets([]);
              setModalOpen(true); 
            }}
          >
            <span>✈️</span> Add New Package
          </button>
        </div>
      </div>

      {/* Main Mode Tabs */}
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border-medium)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
        <button 
          className={`${styles.mainTab} ${activeTab === 'cities' ? styles.activeMainTab : ''}`}
          onClick={() => setActiveTab('cities')}
        >
          🏖️ Trips by Cities
        </button>
        <button 
          className={`${styles.mainTab} ${activeTab === 'packages' ? styles.activeMainTab : ''}`}
          onClick={() => setActiveTab('packages')}
        >
          📦 Egypt Comprehensive Packages
        </button>
      </div>

      {/* -------------------- CITIES TAB CONTENT -------------------- */}
      {activeTab === 'cities' && (
        <>
          {/* City Tabs */}
          <div className={styles.cityTabs}>
            {cities.map(city => (
              <button 
                key={city.id}
                className={`${styles.cityTab} ${selectedCity === city.id ? styles.activeTab : ''}`}
                onClick={() => setSelectedCity(city.id)}
              >
                {city.emoji} {city.nameAr}
              </button>
            ))}
          </div>

          {/* Categories and Trips for selected city */}
          {cities.map(city => (
            city.id === selectedCity && (
              <div key={city.id} className={`${styles.categoriesList} animate-fade-in-up`}>
                {mergeVenueCategories(city.categories).map((cat, catIdx) => {
                  // Restaurants and cafes are one section here, as they are on the
                  // public city page. Both categories' items are listed together
                  // and each item keeps its own category for edit, delete and save.
                  const mergedIds = cat.id === 'restaurants-cafes' ? ['restaurants', 'cafes'] : [cat.id];
                  const catForItem = (t) => (t && mergedIds.includes(t.category) ? t.category : mergedIds[0]);
                  const trips = mergedIds.flatMap(id => (tripsData[city.id] && tripsData[city.id][id]) || []);
                  
                  return (
                    <div key={cat.id} className={styles.categorySection} style={{ marginBottom: '2.5rem' }}>
                      <div className={styles.catHeader} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div className={styles.catTitle} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '1.8rem' }}>{cat.icon}</span>
                          <h3 style={{ fontSize: '1.25rem', color: 'var(--text-primary)' }}>
                            {cat.nameAr} <span style={{ fontSize: '0.9rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-en)' }}>({cat.nameEn})</span>
                          </h3>
                        </div>

                        {/* Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          {/* One Add for the one section: restaurants and cafes are
                              merged here, so the panel does not ask which of the two
                              stored categories to write. */}
                          {cat.id === VENUE_SECTION_ID && (
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem' }}
                              onClick={() => {
                                setEditingTrip(null);
                                setFormData(prev => ({ ...prev, city: city.id, category: VENUE_SECTION_ID }));
                                setModalType('trip');
                                setModalOpen(true);
                              }}
                            >
                              ➕ Add
                            </button>
                          )}
                          {/* Translate All Button - only show on first category */}
                          {catIdx === 0 && (
                            <button
                              onClick={handleTranslateAllTrips}
                              disabled={isTranslating}
                              className="btn btn-secondary btn-sm"
                              style={{
                                padding: '0.4rem 0.8rem',
                                fontSize: '0.8rem',
                                opacity: isTranslating ? 0.6 : 1,
                                cursor: isTranslating ? 'not-allowed' : 'pointer'
                              }}
                            >
                              {isTranslating ? '⏳ Translating...' : '🌐 Translate All Trips'}
                            </button>
                          )}

                          {/* Active count */}
                          <span className="badge badge-gold" style={{ fontSize: '0.75rem' }}>
                            {trips.length} Active Services
                          </span>
                        </div>
                      </div>

                      {/* Trips list in this category */}
                      {(() => {
                        // Apply local deletion filter – hides static trips even if Firebase tombstone
                        // hasn't fully propagated yet (circuit breaker / offline / cache issue)
                        const visibleTrips = (trips || []).filter(
                          t => !localDeletedTripIds.has(String(t.id))
                        );
                        return visibleTrips.length > 0 ? (
                        <div className={styles.tripsGrid}>
                          {visibleTrips.map(trip => (
                            <div key={trip.id} className="glass-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', position: 'relative' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                  <h4 style={{ color: 'var(--text-primary)', fontSize: '1rem', fontWeight: '700' }}>{trip.titleAr}</h4>
                                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', fontFamily: 'var(--font-en)' }}>{trip.titleEn}</span>
                                  {/* In the merged section, show which stored category
                                      this item belongs to, so Edit and Delete act on
                                      the category it actually lives in. */}
                                  {cat.id === 'restaurants-cafes' && (
                                    <span style={{ display: 'inline-block', marginTop: '0.35rem', padding: '1px 8px', borderRadius: '999px', fontSize: '0.7rem', background: 'rgba(251,191,36,0.12)', color: 'var(--gold-400)' }}>
                                      {catForItem(trip) === 'cafes' ? '☕ Café' : '🍽️ Restaurant'}
                                    </span>
                                  )}
                                </div>
                                <div style={{ textAlign: 'right', fontFamily: 'var(--font-en)' }}>
                                  <div style={{ color: 'var(--gold-600)', fontWeight: 'bold' }}>€{trip.price}</div>
                                  {Number(trip.displayPrice) > 0 && (
                                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                                      Offer €{trip.displayPrice} shown on the site · charged €{trip.price}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                <span>⏱️ {trip.duration}</span>
                                <span>⭐ {trip.rating || '5.0'}</span>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem' }}>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                                  {trip.id.toString().startsWith('custom') ? '✏️ Manually Added' : '📌 Default'}
                                </span>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button 
                                    className="btn btn-secondary btn-sm" 
                                    style={{ padding: '2px 8px', color: 'var(--gold-400)', borderColor: 'rgba(251,191,36,0.3)', fontSize: '0.8rem' }}
                                    onClick={() => handleEditTripClick(city.id, catForItem(trip), trip)}
                                  >
                                    ✏️ Edit
                                  </button>
                                  <button 
                                    className="btn btn-secondary btn-sm" 
                                    style={{ padding: '2px 8px', color: 'var(--coral-600)', borderColor: 'rgba(244, 63, 94, 0.2)', fontSize: '0.8rem' }}
                                    onClick={() => handleDeleteTrip(city.id, catForItem(trip), trip.id)}
                                  >
                                    🗑️ Delete
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', borderStyle: 'dashed', opacity: 0.7 }}>
                          <p style={{ color: 'var(--text-secondary)' }}>No services added to this section yet.</p>
                          <button 
                            className="btn btn-secondary btn-sm" 
                            style={{ marginTop: '0.5rem' }}
                            onClick={() => {
                              setEditingTrip(null);
                              setFormData(prev => ({ ...prev, city: city.id, category: cat.id }));
                              setModalType('trip');
                              setModalOpen(true);
                            }}
                          >
                            ➕ {cat.id === VENUE_SECTION_ID ? 'Add a Restaurant or Café' : 'Add First Service Now'}
                          </button>
                        </div>
                      )})()}
                    </div>
                  );
                })}
              </div>
            )
          ))}
        </>
      )}

      {/* -------------------- PACKAGES TAB CONTENT -------------------- */}
      {activeTab === 'packages' && (
        <>
          {/* Package Type Switcher */}
          <div className={styles.cityTabs}>
            {internalPackages.map(pkg => (
              <button 
                key={pkg.id}
                className={`${styles.cityTab} ${selectedPkgType === pkg.id ? styles.activeTab : ''}`}
                onClick={() => setSelectedPkgType(pkg.id)}
              >
                {pkg.icon} {adminPackageLabel(pkg)}
              </button>
            ))}
          </div>

          {/* Rendering Packages under selected type */}
          {internalPackages.map(pkg => {
            if (pkg.id !== selectedPkgType) return null;
            const items = packagesData[pkg.id] || [];
            
            return (
              <div key={pkg.id} className="animate-fade-in-up" style={{ marginTop: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <div>
                    <h3 style={{ color: 'var(--text-primary)' }}>{adminPackageLabel(pkg)}</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{pkg.descriptions?.ar || ''}</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                    <span className="badge badge-ocean">{items.length} Active Packages</span>
                    <button
                      className="btn btn-primary"
                      style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
                      onClick={() => {
                        setModalType('package');
                        setFormData(prev => ({ ...prev, category: pkg.id }));
                        setModalOpen(true);
                      }}
                    >
                      ➕ Add
                    </button>
                  </div>
                </div>

                {items.length > 0 ? (
                  <div className={styles.tripsGrid}>
                    {items.map(item => (
                      <div key={item.id} className="glass-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <span style={{ fontSize: '2rem' }}>{item.icon || '✈️'}</span>
                            <h4 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: '700', marginTop: '0.5rem' }}>{item.titleAr}</h4>
                            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}>{item.titleEn}</span>
                          </div>
                          <div style={{ textAlign: 'right', fontFamily: 'var(--font-en)' }}>
                            {/* A package priced by its room categories has no
                                package-level price: show the resolved price
                                (cheapest room rate) instead of a blank. */}
                            {(() => {
                              const resolved = resolvedPackagePrice(item);
                              const fromRooms = packagePriceSource(item) === 'rooms';
                              if (!resolved) {
                                return (
                                  <div style={{ color: 'var(--coral-600)', fontWeight: 700, fontSize: '0.85rem' }}>
                                    No price set
                                  </div>
                                );
                              }
                              return (
                                <div style={{ color: 'var(--gold-600)', fontWeight: 'bold', fontSize: '1.1rem' }}>
                                  {fromRooms ? `from €${resolved}` : `€${resolved}`}
                                </div>
                              );
                            })()}
                            {Number(item.displayPrice) > 0 && (
                              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                                Offer €{item.displayPrice} shown on the site · charged €{item.price}
                              </div>
                            )}
                          </div>
                        </div>

                        {item.description && (
                          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                            {item.description}
                          </p>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                          <span>⏱️ {item.duration || 'Not specified'}</span>
                          <span>⭐ {item.rating}</span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.8rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Manually added</span>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '2px 8px', color: 'var(--gold-400)', borderColor: 'rgba(201, 162, 39, 0.35)' }}
                              onClick={() => handleEditPackageClick(pkg.id, item)}
                            >
                              ✏️ Edit
                            </button>
                            <button 
                              className="btn btn-secondary btn-sm" 
                              style={{ padding: '2px 8px', color: 'var(--coral-600)', borderColor: 'rgba(244, 63, 94, 0.2)' }}
                              onClick={() => handleDeletePackage(pkg.id, item.id)}
                            >
                              🗑️ Delete Package
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="glass-card" style={{ padding: '4rem 2rem', textAlign: 'center', borderStyle: 'dashed', opacity: 0.7 }}>
                    <span style={{ fontSize: '3rem', opacity: 0.5 }}>{pkg.icon}</span>
                    <h3 style={{ marginTop: '1rem', color: 'var(--text-primary)' }}>No packages added to this section yet</h3>
                    <p style={{ color: 'var(--text-secondary)', maxWidth: '450px', margin: '0.5rem auto 1.5rem auto' }}>
                      You can add comprehensive tourism offers (hotel + flights + trips) and set special prices for them to appear to the public.
                    </p>
                    <button 
                      className="btn btn-primary"
                      onClick={() => {
                        setFormData(prev => ({ ...prev, category: pkg.id }));
                        setModalType('package');
                        setModalOpen(true);
                      }}
                    >
                      ➕ Add package to this section
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {/* -------------------- ADD TRIP / PACKAGE MODAL -------------------- */}
      {modalOpen && (
        <div className={styles.modalOverlay}>
          <div className={`${styles.modalCard} glass-card animate-scale-in`}>
            <div className={styles.modalHeader}>
              <h3>
                {modalType === 'trip' 
                  ? (editingTrip ? '✏️ Edit trip data' : '➕ Add new tourist trip') 
                  : (editingPackage ? '✏️ Edit package / hotel data' : '✈️ Add new tourism package')}
              </h3>
              <button className={styles.closeBtn} onClick={() => { setModalOpen(false); setEditingTrip(null); setEditingPackage(null); }}>×</button>
            </div>
            
            <form onSubmit={handleFormSubmit} className={styles.modalForm}>
              {modalType === 'trip' ? (
                <>
                  {/* Select City */}
                  <div className={styles.formGroup}>
                    <label>Target tourist city</label>
                    <select
                      name="city"
                      value={formData.city}
                      onChange={handleInputChange}
                      className={styles.input}
                      style={{ backgroundColor: '#0c0f17', color: '#f8fafc', colorScheme: 'dark' }}
                    >
                      {cities.map(c => (
                        <option key={c.id} value={c.id} style={{ backgroundColor: '#0c0f17', color: '#f8fafc' }}>{c.emoji} {c.nameAr}</option>
                      ))}
                    </select>
                  </div>

                  {/* Select Category */}
                  <div className={styles.formGroup}>
                    <label>Trip type (section)</label>
                    <select
                      name="category"
                      value={sectionForForm(formData.category)}
                      onChange={handleInputChange}
                      className={styles.input}
                      style={{ backgroundColor: '#0c0f17', color: '#f8fafc', colorScheme: 'dark' }}
                    >
                      {mergeVenueCategories(cities.find(c => c.id === formData.city)?.categories || []).map(cat => {
                        const isVenue = cat.id === VENUE_SECTION_ID;
                        const icon = cat.icon || categoryIcons[cat.id] || '📍';
                        const nameAr = isVenue ? cat.nameAr : (categoryTranslations[cat.id]?.ar || cat.id);
                        const nameEn = isVenue ? cat.nameEn : (categoryTranslations[cat.id]?.en || cat.id);
                        return (
                          <option key={cat.id} value={cat.id} style={{ backgroundColor: '#0c0f17', color: '#f8fafc' }}>
                            {icon} {nameAr} ({nameEn})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </>
              ) : (
                /* Select Package Category */
                <div className={styles.formGroup}>
                  <label>Package type</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleInputChange}
                    className={styles.input}
                    style={{ backgroundColor: '#0c0f17', color: '#f8fafc', colorScheme: 'dark' }}
                  >
                    {internalPackages.map(pkg => (
                      <option key={pkg.id} value={pkg.id} style={{ backgroundColor: '#0c0f17', color: '#f8fafc' }}>{pkg.icon} {adminPackageLabel(pkg)}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Title Section - Only English and German */}
              <div style={{ marginBottom: '1rem' }}>

                <div className={styles.formGroup}>
                  <label>English Title *</label>
                  <input
                    type="text"
                    name="titleEn"
                    value={formData.titleEn}
                    onChange={handleInputChange}
                    placeholder="Example: Luxury Yacht Sunset Cruise"
                    className={styles.input}
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>German Title</label>
                  <input
                    type="text"
                    name="titleDe"
                    value={formData.titleDe}
                    onChange={handleInputChange}
                    placeholder="Beispiel: Luxus-Yacht-Sonnenuntergangskreuzfahrt"
                    className={styles.input}
                  />
                  {modalType === 'trip' && editingTrip && !formData.titleDe && (
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                      No German title is stored for this service. Leaving it empty keeps the stored value and does
                      not block the save; use Translate to fill it in.
                    </p>
                  )}
                </div>

                {/* Automatic translation of everything this record carries */}
                <div style={{
                  background: 'rgba(201, 162, 39, 0.1)',
                  border: '1px solid #c9a227',
                  borderRadius: '8px',
                  padding: '12px',
                  marginBottom: '12px'
                }}>
                  <p style={{ margin: '0', fontSize: '0.85rem', color: '#c9a227' }}>
                    ℹ️ On save, this record&apos;s title, description and every room name and description are translated into the other eight site languages and stored on the record, so a page opens in the visitor&apos;s language without translating anything at load time.
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    A language you edit below is kept as yours: it is never overwritten again, not even when the English text changes.
                  </p>
                </div>

                <TranslationPanel
                  title="Title translations"
                  fields={[{ key: 'title', label: 'Title' }]}
                  values={formData}
                  meta={recordTranslationMeta?.fields}
                  pendingResets={pendingResets}
                  onReset={resetTranslation}
                  onChange={(field, value) => setFormData(prev => ({ ...prev, [field]: value }))}
                />
              </div>

              {/* Trip Description */}
              {modalType === 'trip' && (
                <>
                  <div className={styles.formGroup}>
                    <label>Detailed trip description in English (shown to customers, translated into the other languages when you save)</label>
                    <RichTextEditor
                      name="tripDescriptionEn"
                      value={formData.tripDescriptionEn}
                      onChange={(html) => setFormData(prev => ({ ...prev, tripDescriptionEn: html }))}
                      placeholder="Write a comprehensive description of the trip: what the program includes, main landmarks, features... Or paste the text you already have."
                      minHeight={220}
                    />
                  </div>
                  <TranslationPanel
                    title="Trip description translations"
                    fields={[{ key: 'tripDescription', label: 'Description', multiline: true, rows: 4 }]}
                    values={formData}
                    meta={recordTranslationMeta?.fields}
                    pendingResets={pendingResets}
                    onReset={resetTranslation}
                    onChange={(field, value) => setFormData(prev => ({ ...prev, [field]: value }))}
                  />
                </>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                {/* Duration */}
                <div className={styles.formGroup}>
                  <label>Duration</label>
                  <input 
                    type="text" 
                    name="duration" 
                    value={formData.duration} 
                    onChange={handleInputChange}
                    placeholder={modalType === 'trip' ? "Full day, 3 hours..." : "3 nights / 4 days..."}
                    className={styles.input}
                  />
                </div>

                {/* Base Price */}
                {(!useTierPrices || modalType === 'package') && (
                  <div className={styles.formGroup}>
                    <label>Real Booking Base Price (€) * <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 'normal' }}>(Price from 1 person)</span></label>
                    <input 
                      type="number" 
                      name="price" 
                      value={formData.price} 
                      onChange={handleInputChange}
                      placeholder="Example: 45"
                      className={styles.input}
                      min="1"
                    />
                  </div>
                )}

                {/* Display "Starting From" Price (Showcase Only) */}
                <div className={styles.formGroup}>
                  <label style={{ color: 'var(--gold-400)' }}>🏷️ Your own offer note (€) <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>(for your records only - not shown on the site and never used in the booking)</span></label>
                  <input 
                    type="number" 
                    name="displayPrice" 
                    value={formData.displayPrice || ''} 
                    onChange={handleInputChange}
                    placeholder="optional, for your records"
                    className={styles.input}
                    min="0"
                  />
                  <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    The site shows one price on the card and charges that same price at booking. It is the first person&apos;s price of the service, or of its cheapest category; a service with no price shows no price. Nothing typed in this box reaches the customer.
                  </p>
                </div>
              </div>

              {/* Child, 2nd+ Child, Infant, Additional Person Prices — always visible */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.8rem', padding: '0.8rem 1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div className={styles.formGroup} style={{ margin: 0 }}>
                  <label style={{ fontSize: '0.82rem', color: 'var(--emerald-400)' }}>👶 1st Child Price (€) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Ages 2-12</span></label>
                  <input
                    type="number"
                    name="childPrice"
                    value={formData.childPrice}
                    onChange={handleInputChange}
                    placeholder="e.g. 25 (or 0 for free)"
                    className={styles.input}
                    min="0"
                  />
                </div>
                <div className={styles.formGroup} style={{ margin: 0 }}>
                  <label style={{ fontSize: '0.82rem', color: 'var(--emerald-400)' }}>👶👶 2nd+ Child Price (€) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Flexible (optional)</span></label>
                  <input
                    type="number"
                    name="childPrice2"
                    value={formData.childPrice2 || ''}
                    onChange={handleInputChange}
                    placeholder="Leave blank to match 1st child"
                    className={styles.input}
                    min="0"
                  />
                </div>
                <div className={styles.formGroup} style={{ margin: 0 }}>
                  <label style={{ fontSize: '0.82rem', color: 'var(--pink-400)' }}>👼 Infant Price (€) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Under 2</span></label>
                  <input
                    type="number"
                    name="infantPrice"
                    value={formData.infantPrice}
                    onChange={handleInputChange}
                    placeholder="e.g. 0"
                    className={styles.input}
                    min="0"
                  />
                </div>
                <div className={styles.formGroup} style={{ margin: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <label style={{ fontSize: '0.82rem', color: 'var(--gold-400)', margin: 0 }}>
                      Extra Person (€) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>2nd adult · used when categories are off, or a category has no prices of its own</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, extraPersonTiers: [...(prev.extraPersonTiers || []), ''] }))}
                      title="Add 3rd, 4th, 5th... adult price"
                      style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(16, 185, 129, 0.18)',
                        border: '1px solid #10b981',
                        color: '#10b981',
                        fontSize: '0.75rem',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      ➕ {(formData.extraPersonTiers || []).length + 3}{((formData.extraPersonTiers || []).length + 3) === 3 ? 'rd' : 'th'}
                    </button>
                  </div>
                  <input
                    type="number"
                    name="additionalPersonPrice"
                    value={formData.additionalPersonPrice || ''}
                    onChange={handleInputChange}
                    placeholder="e.g. 40"
                    className={styles.input}
                    min="0"
                  />
                  {(formData.extraPersonTiers || []).length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                      {(formData.extraPersonTiers || []).map((tierVal, tIdx) => {
                        const personNum = tIdx + 3;
                        const suffix = personNum === 3 ? 'rd' : 'th';
                        return (
                          <div key={tIdx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.74rem', color: 'var(--gold-400)', minWidth: '68px', fontWeight: '700' }}>
                              {personNum}{suffix} Adult (€)
                            </span>
                            <input
                              type="number"
                              value={tierVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormData(prev => {
                                  const next = [...(prev.extraPersonTiers || [])];
                                  next[tIdx] = val;
                                  return { ...prev, extraPersonTiers: next };
                                });
                              }}
                              placeholder={`e.g. ${Math.max(10, 40 - (tIdx + 1) * 5)}`}
                              className={styles.input}
                              style={{ padding: '0.35rem 0.55rem', fontSize: '0.82rem' }}
                              min="0"
                            />
                            <button
                              type="button"
                              onClick={() => setFormData(prev => ({
                                ...prev,
                                extraPersonTiers: (prev.extraPersonTiers || []).filter((_, i) => i !== tIdx)
                              }))}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                background: 'rgba(239, 68, 68, 0.15)',
                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                color: '#f87171',
                                fontSize: '0.74rem',
                                cursor: 'pointer'
                              }}
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Tier Prices Toggle */}
              {modalType === 'trip' && (
                <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', marginBottom: useTierPrices ? '1rem' : 0 }}>
                    <input
                      type="checkbox"
                      checked={useTierPrices}
                      onChange={(e) => setUseTierPrices(e.target.checked)}
                      style={{ width: '18px', height: '18px' }}
                    />
                    <span style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>Enable Tiered Categories (2 or 3 Tiers: Economy / Business / optional VIP)</span>
                  </label>
                  {useTierPrices && (
                    <p style={{ margin: '0 0 0.8rem 0', fontSize: '0.78rem', color: 'var(--gold-400)' }}>
                      💡 Tip: Fill Economy &amp; Business (price + description) to offer 2 categories only, or fill all 3 including VIP for 3 categories.
                    </p>
                  )}

                  {useTierPrices && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem' }}>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>💰 Economy (€)</label>
                        <input
                          type="number"
                          name="economyPrice"
                          value={formData.economyPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 45"
                          className={styles.input}
                          min="1"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--gold-400)', fontSize: '0.85rem' }}>💼 Business (€)</label>
                        <input
                          type="number"
                          name="businessPrice"
                          value={formData.businessPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 75"
                          className={styles.input}
                          min="1"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--coral-400)', fontSize: '0.85rem' }}>👑 VIP (€)</label>
                        <input
                          type="number"
                          name="vipPrice"
                          value={formData.vipPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 120"
                          className={styles.input}
                          min="1"
                        />
                      </div>
                    </div>
                  )}

                  {useTierPrices && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem', marginTop: '0.8rem' }}>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 Economy Child (€)</label>
                        <input
                          type="number"
                          name="economyChildPrice"
                          value={formData.economyChildPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 25"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 Business Child (€)</label>
                        <input
                          type="number"
                          name="businessChildPrice"
                          value={formData.businessChildPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 40"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 VIP Child (€)</label>
                        <input
                          type="number"
                          name="vipChildPrice"
                          value={formData.vipChildPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 60"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                    </div>
                  )}

                  {useTierPrices && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem', marginTop: '0.8rem' }}>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 Economy Infant (€)</label>
                        <input
                          type="number"
                          name="economyInfantPrice"
                          value={formData.economyInfantPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 10"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 Business Infant (€)</label>
                        <input
                          type="number"
                          name="businessInfantPrice"
                          value={formData.businessInfantPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 20"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                      <div className={styles.formGroup} style={{ margin: 0 }}>
                        <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 VIP Infant (€)</label>
                        <input
                          type="number"
                          name="vipInfantPrice"
                          value={formData.vipInfantPrice}
                          onChange={handleInputChange}
                          placeholder="Example: 30"
                          className={styles.input}
                          min="0"
                        />
                      </div>
                    </div>
                  )}

                  {useTierPrices && (
                    <div style={{ marginTop: '0.9rem' }}>
                      <h4 style={{ margin: '0 0 0.35rem 0', color: 'var(--text-primary)', fontSize: '0.95rem' }}>👥 People &amp; prices in each category</h4>
                      <p style={{ margin: '0 0 0.7rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                        Every category takes any number of people, each at its own price: 1st person, 2nd person, 3rd person and so on.
                        Add a person to set their price. The price of the last person you add is what everyone after them pays, so a
                        group of ten always has a price.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.8rem' }}>
                        {[
                          { label: 'Economy', color: 'var(--text-secondary)', priceField: 'economyPrice', secondField: 'economyAdditionalPersonPrice', listField: 'economyExtraPersonPrices' },
                          { label: 'Business', color: 'var(--gold-400)', priceField: 'businessPrice', secondField: 'businessAdditionalPersonPrice', listField: 'businessExtraPersonPrices' },
                          { label: 'VIP', color: 'var(--coral-400)', priceField: 'vipPrice', secondField: 'vipAdditionalPersonPrice', listField: 'vipExtraPersonPrices' },
                        ].map((category) => {
                          const extraPrices = formData[category.listField] || [];
                          const personLabel = (n) => `${n}${n === 3 ? 'rd' : 'th'}`;
                          return (
                            <div key={category.listField} style={{ padding: '0.7rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.02)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '0.5rem' }}>
                                <label style={{ color: category.color, fontSize: '0.85rem', margin: 0, fontWeight: '700' }}>{category.label}</label>
                                <button
                                  type="button"
                                  onClick={() => setFormData(prev => ({
                                    ...prev,
                                    [category.listField]: [...(prev[category.listField] || []), ''],
                                  }))}
                                  title={`Add a person to ${category.label}`}
                                  style={{
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: 'rgba(16, 185, 129, 0.18)',
                                    border: '1px solid #10b981',
                                    color: '#10b981',
                                    fontSize: '0.75rem',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                  }}
                                >
                                  ➕ Add person
                                </button>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', minWidth: '84px', flexShrink: 0 }}>1st person (€)</span>
                                <input
                                  type="number"
                                  name={category.priceField}
                                  value={formData[category.priceField] || ''}
                                  onChange={handleInputChange}
                                  placeholder="Example: 45"
                                  className={styles.input}
                                  style={{ padding: '0.35rem 0.55rem', fontSize: '0.82rem', flex: '1 1 auto', minWidth: 0, width: '100%' }}
                                  min="1"
                                />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', minWidth: '84px', flexShrink: 0 }}>2nd person (€)</span>
                                <input
                                  type="number"
                                  name={category.secondField}
                                  value={formData[category.secondField] || ''}
                                  onChange={handleInputChange}
                                  placeholder="Example: 30"
                                  className={styles.input}
                                  style={{ padding: '0.35rem 0.55rem', fontSize: '0.82rem', flex: '1 1 auto', minWidth: 0, width: '100%' }}
                                  min="0"
                                />
                              </div>
                              {extraPrices.map((value, index) => (
                                <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', minWidth: '84px', flexShrink: 0 }}>{personLabel(index + 3)} person (€)</span>
                                  <input
                                    type="number"
                                    value={value}
                                    onChange={(e) => {
                                      const next = e.target.value;
                                      setFormData(prev => {
                                        const list = [...(prev[category.listField] || [])];
                                        list[index] = next;
                                        return { ...prev, [category.listField]: list };
                                      });
                                    }}
                                    placeholder={`Example: ${Math.max(5, 45 - (index + 1) * 5)}`}
                                    className={styles.input}
                                    style={{ padding: '0.35rem 0.55rem', fontSize: '0.82rem', flex: '1 1 auto', minWidth: 0, width: '100%' }}
                                    min="0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setFormData(prev => ({
                                      ...prev,
                                      [category.listField]: (prev[category.listField] || []).filter((_, i) => i !== index),
                                    }))}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: '6px',
                                      background: 'rgba(239, 68, 68, 0.15)',
                                      border: '1px solid rgba(239, 68, 68, 0.4)',
                                      color: '#f87171',
                                      fontSize: '0.74rem',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    ✕
                                  </button>
                                </div>
                              ))}
                              {extraPrices.length === 0 && (
                                <p style={{ margin: '6px 0 0', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                                  From the 3rd person everyone pays the 2nd person&apos;s price until you add a price for them.
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {useTierPrices && (modalType === 'trip' || modalType === 'package') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <h4 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.05rem' }}>Category details and descriptions (Rich Descriptions)</h4>
                  
                  <div className={styles.formGroup}>
                    <label style={{ color: 'var(--text-secondary)' }}>Economy class description (Economy)</label>
<RichTextEditor
                      name="economyDesc"
                      value={formData.economyDesc}
                      onChange={(html) => setFormData(prev => ({ ...prev, economyDesc: html }))}
                      placeholder="Write all the details offered by economy class here, or paste the text you already have."
                      minHeight={170}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label style={{ color: 'var(--gold-400)' }}>Business class description (Business)</label>
<RichTextEditor
                      name="businessDesc"
                      value={formData.businessDesc}
                      onChange={(html) => setFormData(prev => ({ ...prev, businessDesc: html }))}
                      placeholder="Write all the details offered by business class here, or paste the text you already have."
                      minHeight={170}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label style={{ color: 'var(--coral-400)' }}>VIP class description (VIP)</label>
<RichTextEditor
                      name="vipDesc"
                      value={formData.vipDesc}
                      onChange={(html) => setFormData(prev => ({ ...prev, vipDesc: html }))}
                      placeholder="Write all the details offered by vip class here, or paste the text you already have."
                      minHeight={170}
                    />
                  </div>
                </div>
              )}

              {/* Special Requests, paid extras and availability (Trips and Packages) */}
              {(modalType === 'trip' || modalType === 'package') && (
                <>
                  <div className={styles.formGroup} style={{ marginTop: '1rem' }}>
                    <label style={{ color: 'var(--gold-400)', fontWeight: 'bold' }}>
                      📜 Custom Cancellation & Refund Policy (Optional - shown at checkout)
                    </label>
                    <textarea
                      name="customCancellationPolicy"
                      value={formData.customCancellationPolicy}
                      onChange={handleInputChange}
                      placeholder="Example: Free cancellation up to 48 hours before service, 50% refund afterwards..."
                      className={styles.input}
                      rows="2"
                    ></textarea>
                  </div>

                  <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: 'var(--text-primary)', fontSize: '0.95rem' }}>🎯 Special requests available to customers (select what applies to your trip)</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.5rem' }}>
                      {specialRequestsOptions.map(req => (
                        <label key={req.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '0.4rem 0.5rem', borderRadius: '6px', background: formData.specialRequests.includes(req.id) ? 'rgba(217,119,6,0.1)' : 'transparent', border: formData.specialRequests.includes(req.id) ? '1px solid var(--gold-500)' : '1px solid transparent', transition: 'all 0.15s' }}>
                          <input
                            type="checkbox"
                            checked={formData.specialRequests.includes(req.id)}
                            onChange={(e) => {
                              setFormData(prev => ({
                                ...prev,
                                specialRequests: e.target.checked
                                  ? [...prev.specialRequests, req.id]
                                  : prev.specialRequests.filter(r => r !== req.id)
                              }));
                            }}
                            style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                          />
                          <span>{req.labelEn} ({req.labelAr})</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', marginTop: '0.8rem' }}>
                    <h4 style={{ margin: '0 0 0.35rem 0', color: 'var(--text-primary)', fontSize: '0.95rem' }}>💳 Paid extras offered on this service</h4>
                    <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                      Only the extras ticked here appear on this service&apos;s checkout, at the prices set in Settings. Untick everything and the extras block is not shown for this service at all.
                    </p>
                    {paidAddonOptions.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                        No paid extras are defined yet. Add them in Settings &gt; Checkout add-ons first.
                      </p>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.5rem' }}>
                        {paidAddonOptions.map(addon => {
                          const ticked = (formData.allowedAddons || []).some(id => String(id) === String(addon.id));
                          return (
                            <label key={addon.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '0.4rem 0.5rem', borderRadius: '6px', background: ticked ? 'rgba(217,119,6,0.1)' : 'transparent', border: ticked ? '1px solid var(--gold-500)' : '1px solid transparent', transition: 'all 0.15s' }}>
                              <input
                                type="checkbox"
                                checked={ticked}
                                onChange={(e) => {
                                  setFormData(prev => ({
                                    ...prev,
                                    allowedAddons: e.target.checked
                                      ? [...(prev.allowedAddons || []), addon.id]
                                      : (prev.allowedAddons || []).filter(id => String(id) !== String(addon.id))
                                  }));
                                }}
                                style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                              />
                              <span>{addon.nameEn}{Number(addon.price) > 0 ? ` (+€${addon.price})` : ''}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', marginTop: '0.8rem' }}>
                    <h4 style={{ margin: '0 0 0.35rem 0', color: 'var(--text-primary)', fontSize: '0.95rem' }}>📅 Available days</h4>
                    <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                      Which weekdays this service runs. The service page states them. &quot;Every day&quot; is the usual choice.
                    </p>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                      <input
                        type="checkbox"
                        checked={(formData.availableDays || []).length === 7}
                        onChange={(e) => setFormData(prev => ({ ...prev, availableDays: e.target.checked ? [1, 2, 3, 4, 5, 6, 7] : [] }))}
                        style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                      />
                      <span style={{ fontWeight: 600 }}>Every day (all week)</span>
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.5rem' }}>
                      {WEEKDAY_OPTIONS.map(day => {
                        const ticked = (formData.availableDays || []).map(Number).includes(day.value);
                        return (
                          <label key={day.value} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            <input
                              type="checkbox"
                              checked={ticked}
                              onChange={(e) => {
                                setFormData(prev => {
                                  const days = (prev.availableDays || []).map(Number).filter(d => d >= 1 && d <= 7);
                                  return {
                                    ...prev,
                                    availableDays: e.target.checked
                                      ? [...new Set([...days, day.value])].sort((a, b) => a - b)
                                      : days.filter(d => d !== day.value)
                                  };
                                });
                              }}
                              style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            <span>{day.label}</span>
                          </label>
                        );
                      })}
                    </div>

                    {/* Specific dates: a dated departure is a single sailing, so a
                        list here means only those dates are bookable. */}
                    <div style={{ marginTop: '0.9rem', paddingTop: '0.8rem', borderTop: '1px dashed var(--border-subtle)' }}>
                      <h5 style={{ margin: '0 0 0.25rem 0', color: 'var(--text-primary)', fontSize: '0.9rem' }}>Specific dates (optional)</h5>
                      <p style={{ margin: '0 0 0.6rem 0', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                        Leave this empty to use the weekdays above. Add dates and only those dates can be booked, whatever weekdays are ticked.
                      </p>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="date"
                          value={newDateDraft}
                          onChange={(e) => setNewDateDraft(e.target.value)}
                          style={{ padding: '0.5rem 0.7rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            const value = String(newDateDraft || '').trim();
                            if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
                            setFormData(prev => ({
                              ...prev,
                              availableDates: [...new Set([...(prev.availableDates || []), value])].sort()
                            }));
                            setNewDateDraft('');
                          }}
                          style={{ padding: '0.45rem 0.9rem' }}
                        >
                          Add date
                        </button>
                        {(formData.availableDates || []).length === 0 ? (
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>No specific dates: the weekdays above decide.</span>
                        ) : null}
                      </div>
                      {(formData.availableDates || []).length > 0 ? (
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
                          {(formData.availableDates || []).map((date) => (
                            <span key={date} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.25rem 0.6rem', borderRadius: '999px', background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.35)', fontSize: '0.8rem' }}>
                              {date}
                              <button
                                type="button"
                                onClick={() => setFormData(prev => ({ ...prev, availableDates: (prev.availableDates || []).filter(d => d !== date) }))}
                                style={{ background: 'none', border: 'none', color: 'var(--coral-500)', cursor: 'pointer', fontSize: '0.9rem', lineHeight: 1 }}
                                aria-label={`Remove ${date}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {/* Stop selling: takes the service off sale, now or for a window. */}
                    <div style={{ marginTop: '0.9rem', paddingTop: '0.8rem', borderTop: '1px dashed var(--border-subtle)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                        <input
                          type="checkbox"
                          checked={formData.stopSale?.on === true}
                          onChange={(e) => setFormData(prev => ({ ...prev, stopSale: { ...(prev.stopSale || {}), on: e.target.checked } }))}
                          style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                        />
                        <span style={{ fontWeight: 600 }}>Stop selling this service</span>
                      </label>
                      {formData.stopSale?.on === true ? (
                        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            From
                            <input
                              type="date"
                              value={formData.stopSale?.from || ''}
                              onChange={(e) => setFormData(prev => ({ ...prev, stopSale: { ...(prev.stopSale || {}), from: e.target.value } }))}
                              style={{ marginInlineStart: '0.4rem', padding: '0.4rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                            />
                          </label>
                          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            To
                            <input
                              type="date"
                              value={formData.stopSale?.to || ''}
                              onChange={(e) => setFormData(prev => ({ ...prev, stopSale: { ...(prev.stopSale || {}), to: e.target.value } }))}
                              style={{ marginInlineStart: '0.4rem', padding: '0.4rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                            />
                          </label>
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                            Leave both empty to stop selling from now on.
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </>
              )}

              {/* 4-Tier Partner Commission Rates (Applies to Trips, Hotels, and Packages) */}
              <div style={{ padding: '1rem', background: 'rgba(16,185,129,0.06)', borderRadius: '10px', border: '1px solid rgba(16,185,129,0.3)', marginTop: '0.8rem', marginBottom: '0.8rem' }}>
                <h4 style={{ margin: '0 0 0.35rem 0', color: '#10b981', fontSize: '0.95rem' }}>
                  💼 Partner Commission Rates by Tier (% of Total Booking)
                </h4>
                <p style={{ margin: '0 0 0.8rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  Set fixed commission % per service/hotel for all 4 partner tiers (automatically credited to partner profile upon confirmed booking).
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.8rem' }}>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem', color: '#fb923c' }}>🥉 Tier 1 (Bronze %)</label>
                    <input
                      type="number"
                      name="commissionTier1"
                      value={formData.commissionTier1}
                      onChange={handleInputChange}
                      placeholder="e.g. 10"
                      className={styles.input}
                      min="0"
                      max="100"
                      step="0.5"
                    />
                  </div>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem', color: '#94a3b8' }}>🥈 Tier 2 (Silver %)</label>
                    <input
                      type="number"
                      name="commissionTier2"
                      value={formData.commissionTier2}
                      onChange={handleInputChange}
                      placeholder="e.g. 15"
                      className={styles.input}
                      min="0"
                      max="100"
                      step="0.5"
                    />
                  </div>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem', color: '#fbbf24' }}>🥇 Tier 3 (Gold %)</label>
                    <input
                      type="number"
                      name="commissionTier3"
                      value={formData.commissionTier3}
                      onChange={handleInputChange}
                      placeholder="e.g. 20"
                      className={styles.input}
                      min="0"
                      max="100"
                      step="0.5"
                    />
                  </div>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem', color: '#38bdf8' }}>💎 Tier 4 (Platinum %)</label>
                    <input
                      type="number"
                      name="commissionTier4"
                      value={formData.commissionTier4}
                      onChange={handleInputChange}
                      placeholder="e.g. 25"
                      className={styles.input}
                      min="0"
                      max="100"
                      step="0.5"
                    />
                  </div>
                </div>
              </div>

              {/* Commission per category: only when the three categories are on */}
              {useTierPrices && (
                <div style={{ padding: '1rem', background: 'rgba(59,130,246,0.06)', borderRadius: '10px', border: '1px solid rgba(59,130,246,0.3)', marginBottom: '0.8rem' }}>
                  <h4 style={{ margin: '0 0 0.35rem 0', color: '#60a5fa', fontSize: '0.95rem' }}>
                    💼 Commission per category (4 partner tiers each)
                  </h4>
                  <p style={{ margin: '0 0 0.7rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    With the three categories on, every category pays its own four rates: a Standard booking uses the Standard row, Business the Business row, VIP the VIP row. An empty cell falls back to the single rate above for that tier.
                  </p>
                  {/* One card per category, its four rates in a 2 x 2 grid. A single
                      row of five columns squeezed the inputs to nothing inside the
                      form panel, which is how they came out invisible. */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.6rem' }}>
                    {[
                      { key: 'economy', label: 'Standard' },
                      { key: 'business', label: 'Business' },
                      { key: 'vip', label: 'VIP' },
                    ].map(({ key, label }) => (
                      <div key={key} style={{ border: '1px solid rgba(59,130,246,0.25)', borderRadius: '8px', padding: '0.6rem', background: 'rgba(255,255,255,0.02)' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>{label} %</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.45rem' }}>
                          {[
                            { i: 0, name: 'Bronze', color: '#fb923c' },
                            { i: 1, name: 'Silver', color: '#94a3b8' },
                            { i: 2, name: 'Gold', color: '#fbbf24' },
                            { i: 3, name: 'Platinum', color: '#38bdf8' },
                          ].map(({ i, name, color }) => (
                            <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                              <span style={{ fontSize: '0.7rem', color }}>{name}</span>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                className={styles.input}
                                aria-label={`${label} commission for tier ${i + 1}`}
                                value={formData.commissionByTier?.[key]?.[i] ?? ''}
                                onChange={(e) => setCommissionRate(key, i, e.target.value)}
                                style={{ minWidth: 0, width: '100%', boxSizing: 'border-box' }}
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirmation type and when the money is collected */}
              <div style={{ padding: '1rem', background: 'rgba(14,165,233,0.06)', borderRadius: '10px', border: '1px solid rgba(14,165,233,0.3)', marginBottom: '0.8rem' }}>
                <h4 style={{ margin: '0 0 0.35rem 0', color: '#38bdf8', fontSize: '0.95rem' }}>
                  📅 Confirmation and payment timing
                </h4>
                <p style={{ margin: '0 0 0.7rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  Instant: the booking is confirmed the moment the customer books. On request: it waits in the admin until you accept or refuse the availability.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.8rem' }}>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem' }}>Booking confirmation</label>
                    <select
                      className={styles.input}
                      value={formData.confirmationType || 'instant'}
                      onChange={(e) => setFormData((prev) => ({ ...prev, confirmationType: e.target.value }))}
                    >
                      <option value="instant">Instant confirmation</option>
                      <option value="on-request">On request (you confirm availability)</option>
                    </select>
                  </div>
                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem' }}>Boat (liveaboard / Nile cruise)</label>
                    <select
                      className={styles.input}
                      value={formData.boatId || ''}
                      onChange={(e) => setFormData((prev) => ({ ...prev, boatId: e.target.value }))}
                    >
                      <option value="">No boat — this departure keeps its own price</option>
                      {boatsList.map((boat) => (
                        <option key={boat.id} value={boat.id}>
                          {(boat.kind === 'nile-cruise' ? 'Nile Cruise · ' : 'Liveaboard · ') + (boat.nameEn || boat.nameAr)}
                          {boat.active === false ? ' (hidden)' : ''}
                          {boat.pricePerPerson ? ` · ${boat.pricePerPerson} EUR` : ' · no price set'}
                        </option>
                      ))}
                    </select>
                    {formData.boatId ? (
                      <span style={{ fontSize: '0.72rem', color: '#f59e0b' }}>
                        Linked: this departure is priced by the boat, and the price fields on this form are not used for it.
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        A departure with no boat is priced by its own fields, exactly as today.
                      </span>
                    )}
                  </div>

                  <div className={styles.formGroup} style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.82rem' }}>When the customer pays</label>
                    <select
                      className={styles.input}
                      value={formData.collectPayment || 'before'}
                      onChange={(e) => setFormData((prev) => ({ ...prev, collectPayment: e.target.value }))}
                      disabled={(formData.confirmationType || 'instant') !== 'on-request'}
                    >
                      <option value="before">Before the answer (pay then wait)</option>
                      <option value="after">After you accept (request first, then a pay link)</option>
                    </select>
                    {(formData.confirmationType || 'instant') !== 'on-request' && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Only used when the booking is on request.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Group-based per-person pricing */}
              <div style={{ padding: '1rem', background: 'rgba(168,85,247,0.06)', borderRadius: '10px', border: '1px solid rgba(168,85,247,0.3)', marginBottom: '0.8rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <input
                    type="checkbox"
                    checked={formData.groupPricing?.enabled === true}
                    onChange={(e) => setGroupField({ enabled: e.target.checked })}
                  />
                  <h4 style={{ margin: 0, color: '#c084fc', fontSize: '0.95rem' }}>
                    👥 Group-Based Per-Person Pricing
                  </h4>
                </div>
                <p style={{ margin: '0.35rem 0 0.7rem 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  One price per person for the whole party, decided by how many people are in that age band. Each band is free, a fixed price, or its own size table. The per-person prices above stay as they are and are not used while this is on.
                </p>

                {formData.groupPricing?.enabled && (
                  <>
                    {useTierPrices && (
                      <div dir="ltr" style={{ marginBottom: '0.9rem', padding: '0.7rem', background: 'rgba(168,85,247,0.07)', borderRadius: '8px', border: '1px solid rgba(168,85,247,0.25)', textAlign: 'left' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.82rem' }}>Which table am I editing?</strong>
                          <select
                            className={styles.input}
                            style={{ maxWidth: '340px', minWidth: '260px' }}
                            value={groupCategory}
                            onChange={(e) => setGroupCategory(e.target.value)}
                          >
                            <option value="all">One table for every category</option>
                            {GROUP_CATEGORIES.map(({ key, label }) => (
                              <option key={key} value={key}>
                                {label}{formData.groupPricing?.categories?.[key]?.enabled ? ' ✓ has its own table' : ''}
                              </option>
                            ))}
                          </select>
                          {groupCategory !== 'all' && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
                              <input
                                type="checkbox"
                                checked={groupEditTarget.enabled === true}
                                onChange={(e) => setGroupField({ enabled: e.target.checked })}
                              />
                              Use a separate table for {GROUP_CATEGORIES.find((c) => c.key === groupCategory)?.label}
                            </label>
                          )}
                        </div>
                        <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                          {groupCategory === 'all'
                            ? 'This table prices a booking in any category that has no table of its own.'
                            : groupEditTarget.enabled
                              ? 'A booking in this category is priced by this table instead of the shared one. The category price ladder above is not used for it.'
                              : 'Off: a booking in this category is priced by the shared table.'}
                        </p>
                      </div>
                    )}

                    <div className={styles.formGroup} style={{ maxWidth: '260px', marginBottom: '0.8rem' }}>
                      <label style={{ fontSize: '0.82rem' }}>Maximum capacity per booking</label>
                      <input
                        type="number"
                        min="0"
                        className={styles.input}
                        value={groupEditTarget.maxPerBooking ?? ''}
                        onChange={(e) => setGroupField({ maxPerBooking: e.target.value })}
                        placeholder="e.g. 10"
                      />
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Leave it empty for no limit. Adults, children and infants count together.
                      </span>
                    </div>

                    {[
                      { key: 'adult', label: 'Adults' },
                      { key: 'child', label: 'Children' },
                      { key: 'infant', label: 'Infants' },
                    ].map(({ key, label }) => {
                      const band = groupEditTarget.bands?.[key] || emptyGroupBand();
                      return (
                        <div key={key} style={{ border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '0.7rem', marginBottom: '0.6rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.85rem', minWidth: '70px' }}>{label}</strong>
                            <select
                              className={styles.input}
                              style={{ maxWidth: '240px', minWidth: '170px' }}
                              value={band.mode}
                              onChange={(e) => setGroupBand(key, { mode: e.target.value })}
                            >
                              <option value="free">Free</option>
                              <option value="fixed">Fixed price per person</option>
                              <option value="group">Price by group size</option>
                            </select>
                            {band.mode === 'fixed' && (
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                className={styles.input}
                                style={{ maxWidth: '140px' }}
                                value={band.fixedPrice ?? ''}
                                onChange={(e) => setGroupBand(key, { fixedPrice: e.target.value })}
                                placeholder="price per person"
                              />
                            )}
                          </div>

                          {band.mode === 'group' && (
                            <div style={{ marginTop: '0.6rem' }}>
                              {(band.table || []).map((row, idx) => (
                                <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.35rem' }}>
                                  <input
                                    type="number"
                                    min="1"
                                    className={styles.input}
                                    style={{ maxWidth: '100px' }}
                                    value={row.size ?? ''}
                                    onChange={(e) => setGroupRow(key, idx, 'size', e.target.value)}
                                    placeholder="people"
                                  />
                                  <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>people →</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    className={styles.input}
                                    style={{ maxWidth: '120px' }}
                                    value={row.price ?? ''}
                                    onChange={(e) => setGroupRow(key, idx, 'price', e.target.value)}
                                    placeholder="per person"
                                  />
                                  <button type="button" className="btn btn-secondary" style={{ padding: '0.3rem 0.6rem' }} onClick={() => removeGroupRow(key, idx)}>✕</button>
                                </div>
                              ))}
                              <button type="button" className="btn btn-secondary" style={{ padding: '0.35rem 0.8rem', marginTop: '0.2rem' }} onClick={() => addGroupRow(key)}>
                                ➕ Add a size row
                              </button>
                              <span style={{ marginLeft: '0.6rem', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                                A party between two rows pays the lower row; above the table pays the last row.
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              {modalType === 'package' ? (
                <>
                  {/* Hotel fields stay with Hotels; the room editor is offered for
                      the package types that sell rooms too. Room prices are not
                      priced differently by this: the quote path is unchanged. */}
                  {['relaxation', 'nile-cruise', 'beach'].includes(formData.category) && (
                    <div style={{
                      padding: '1.25rem',
                      background: 'rgba(201, 162, 39, 0.05)',
                      borderRadius: '12px',
                      border: '1.5px solid rgba(201, 162, 39, 0.35)',
                      marginBottom: '1.5rem',
                      direction: 'rtl'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
                        <span style={{ fontSize: '1.5rem' }}>🏨</span>
                        <div>
                          <h4 style={{ margin: 0, color: 'var(--gold-400)', fontSize: '1.1rem', fontWeight: '800' }}>
                            Advanced Hotel & Room Categories System
                          </h4>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            Configure star rating, location, room categories, single/double nightly rates, discounts, and cancellation policy
                          </span>
                        </div>
                      </div>

                      {/* Hotel-only fields */}
                      {formData.category === 'relaxation' && (
                        <>
                      {/* City Target & Star Rating */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>📍 Hotel City</label>
                          <select
                            name="hotelCity"
                            value={formData.hotelCity}
                            onChange={handleInputChange}
                            className={styles.input}
                            style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                          >
                            {cities.map(c => (
                              <option key={c.id} value={c.id}>{c.nameAr || c.name} ({c.name})</option>
                            ))}
                          </select>
                        </div>

                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>⭐ Hotel Star Rating</label>
                          <select
                            name="hotelRating"
                            value={formData.hotelRating}
                            onChange={handleInputChange}
                            className={styles.input}
                            style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                          >
                            <option value="5">⭐⭐⭐⭐⭐ 5 Stars (Luxury)</option>
                            <option value="4">⭐⭐⭐⭐ 4 Stars (Deluxe)</option>
                            <option value="3">⭐⭐⭐ 3 Stars (Standard)</option>
                            <option value="7">⭐⭐⭐⭐⭐⭐⭐ 7 Stars (Ultra Luxury)</option>
                          </select>
                        </div>

                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>🏷️ Discount Percentage % (Optional)</label>
                          <input
                            type="number"
                            name="hotelDiscount"
                            value={formData.hotelDiscount}
                            onChange={handleInputChange}
                            placeholder="Example: 15 (15% off)"
                            className={styles.input}
                            min="0"
                            max="90"
                          />
                        </div>
                      </div>

                      {/* Hotel Address / Location Details */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>📌 Hotel Address / Area</label>
                          <input
                            type="text"
                            name="hotelAddress"
                            value={formData.hotelAddress}
                            onChange={handleInputChange}
                            placeholder="Example: El Mamsha Promenade, Hurghada"
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>🗺️ Hotel Location Link (Google Maps)</label>
                          <input
                            type="text"
                            name="locationUrl"
                            value={formData.locationUrl}
                            onChange={handleInputChange}
                            placeholder="https://maps.google.com/..."
                            className={styles.input}
                          />
                        </div>
                      </div>

                      {/* Hotel Cancellation Policy */}
                      <div className={styles.formGroup} style={{ marginBottom: '1.2rem' }}>
                        <label style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>
                          📜 Hotel Cancellation & Refund Policy (Shown at booking & checkout)
                        </label>
                        <textarea
                          name="hotelCancellationPolicy"
                          value={formData.hotelCancellationPolicy}
                          onChange={handleInputChange}
                          placeholder="Example: Free cancellation up to 48 hours prior to check-in. Late cancellation charges first night."
                          className={styles.input}
                          rows="2"
                        ></textarea>
                      </div>

                        </>
                      )}

                      {/* Editable Room Categories */}
                      <div style={{ borderTop: '1px solid rgba(201, 162, 39, 0.25)', paddingTop: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '8px' }}>
                          <h5 style={{ color: 'var(--gold-400)', margin: 0, fontSize: '0.95rem', fontWeight: '800' }}>
                            🛏️ Room Categories (Custom Names, Single/Double/Triple Rates &amp; Descriptions)
                          </h5>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({
                                ...prev,
                                hotelRooms: [
                                  ...(prev.hotelRooms || []),
                                  { id: `room_${Date.now()}`, nameEn: 'New Room Category', nameAr: 'New Room Category', priceSingle: '', priceDouble: '', priceTriple: '', descriptionAr: '', descriptionEn: '' }
                                ]
                              }));
                            }}
                            style={{ padding: '5px 12px', borderRadius: '6px', background: 'rgba(16,185,129,0.18)', border: '1px solid #10b981', color: '#10b981', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                          >
                            ➕ Add Room Category
                          </button>
                        </div>

                        {formData.category === 'relaxation' && (formData.hotelRooms || []).length === 0 && (
                          <p style={{ margin: '0 0 0.8rem 0', padding: '8px 10px', borderRadius: '6px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.45)', color: '#f87171', fontSize: '0.8rem' }}>
                            This hotel has no room categories. The public page will show no room choice and no price until one is added.
                          </p>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                          {(formData.hotelRooms || []).map((room, rIdx) => (
                            <div key={room.id || rIdx} style={{
                              background: 'rgba(255, 255, 255, 0.03)',
                              border: '1px solid rgba(255, 255, 255, 0.1)',
                              borderRadius: '8px',
                              padding: '0.85rem'
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '0.6rem' }}>
                                <div style={{ flex: 1 }}>
                                  <label style={{ fontSize: '0.75rem', color: 'var(--gold-400)', display: 'block', marginBottom: '3px' }}>
                                    #{rIdx + 1} Room Category Name (e.g. Standard Room, Superior Room, Deluxe Room)
                                  </label>
                                  <input
                                    type="text"
                                    value={room.nameEn || room.nameAr || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormData(prev => {
                                        const newRooms = [...prev.hotelRooms];
                                        newRooms[rIdx] = { ...newRooms[rIdx], nameEn: val, nameAr: val };
                                        return { ...prev, hotelRooms: newRooms };
                                      });
                                    }}
                                    placeholder="e.g. Superior Room"
                                    className={styles.input}
                                    style={{ padding: '0.45rem 0.65rem', fontSize: '0.88rem', fontWeight: '700' }}
                                  />
                                </div>
                                {(formData.hotelRooms || []).length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormData(prev => ({
                                        ...prev,
                                        hotelRooms: prev.hotelRooms.filter((_, idx) => idx !== rIdx)
                                      }));
                                    }}
                                    style={{ padding: '6px 10px', borderRadius: '6px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', fontSize: '0.78rem', cursor: 'pointer', marginTop: '16px' }}
                                  >
                                    🗑️ Remove
                                  </button>
                                )}
                              </div>

                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '0.5rem' }}>
                                <div>
                                  <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Single Nightly Rate (€)</label>
                                  <input
                                    type="number"
                                    value={room.priceSingle}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormData(prev => {
                                        const newRooms = [...prev.hotelRooms];
                                        newRooms[rIdx] = { ...newRooms[rIdx], priceSingle: val };
                                        return { ...prev, hotelRooms: newRooms };
                                      });
                                    }}
                                    placeholder="e.g. 80"
                                    className={styles.input}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}
                                    min="0"
                                  />
                                </div>

                                <div>
                                  <label style={{ fontSize: '0.75rem', color: 'var(--gold-400)' }}>Double Nightly Rate (€)</label>
                                  <input
                                    type="number"
                                    value={room.priceDouble}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormData(prev => {
                                        const newRooms = [...prev.hotelRooms];
                                        newRooms[rIdx] = { ...newRooms[rIdx], priceDouble: val };
                                        return { ...prev, hotelRooms: newRooms };
                                      });
                                    }}
                                    placeholder="e.g. 120"
                                    className={styles.input}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}
                                    min="0"
                                  />
                                </div>

                                <div>
                                  <label style={{ fontSize: '0.75rem', color: 'var(--coral-400)' }}>Triple Nightly Rate (€)</label>
                                  <input
                                    type="number"
                                    value={room.priceTriple || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormData(prev => {
                                        const newRooms = [...prev.hotelRooms];
                                        newRooms[rIdx] = { ...newRooms[rIdx], priceTriple: val };
                                        return { ...prev, hotelRooms: newRooms };
                                      });
                                    }}
                                    placeholder="e.g. 155"
                                    className={styles.input}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}
                                    min="0"
                                  />
                                </div>
                              </div>

                              <div>
                                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Room Services &amp; Description (Meals, View, Features)</label>
                                <textarea
                                  rows={3}
                                  value={room.descriptionAr || room.descriptionEn || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setFormData(prev => {
                                      const newRooms = [...prev.hotelRooms];
                                      newRooms[rIdx] = { ...newRooms[rIdx], descriptionAr: val, descriptionEn: val };
                                      return { ...prev, hotelRooms: newRooms };
                                    });
                                  }}
                                  placeholder="e.g. Breakfast included, Sea View, King Bed, High-speed Wi-Fi..."
                                  className={styles.input}
                                  style={{ width: '100%', minHeight: '82px', padding: '0.55rem 0.75rem', fontSize: '0.86rem', lineHeight: 1.5, resize: 'vertical' }}
                                />
                              </div>

                              <TranslationPanel
                                title={`Room translations: ${room.nameEn || room.nameAr || 'room'}`}
                                fields={[
                                  { key: 'name', label: 'Room name' },
                                  { key: 'description', label: 'Description', multiline: true, rows: 2 },
                                ]}
                                values={room}
                                meta={recordTranslationMeta?.rooms?.[room.id]}
                                fieldPrefix={`rooms.${room.id}.`}
                                pendingResets={pendingResets}
                                onReset={resetTranslation}
                                onChange={(field, value) => setRoomField(rIdx, field, value)}
                              />

                              <div style={{ marginTop: '0.6rem' }}>
                                <label style={{ fontSize: '0.78rem', color: 'var(--gold-400)', display: 'block', marginBottom: '4px' }}>
                                  🖼️ Room Category Image (Optional)
                                </label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleRoomImageUpload(rIdx, e)}
                                    className={styles.input}
                                    style={{ flex: 1, minWidth: '180px', padding: '0.35rem 0.55rem', fontSize: '0.8rem' }}
                                  />
                                  {room.image && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <img
                                        src={room.image}
                                        alt={room.nameEn || 'Room'}
                                        style={{ width: '56px', height: '42px', objectFit: 'cover', borderRadius: '6px', border: '1px solid rgba(201,162,39,0.4)' }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFormData(prev => {
                                            const newRooms = [...prev.hotelRooms];
                                            newRooms[rIdx] = { ...newRooms[rIdx], image: '' };
                                            return { ...prev, hotelRooms: newRooms };
                                          });
                                        }}
                                        style={{ padding: '3px 7px', borderRadius: '6px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', fontSize: '0.72rem', cursor: 'pointer' }}
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {formData.category === 'relaxation' && (
                    <HotelPricingPanel formData={formData} setFormData={setFormData} />
                  )}

                  {formData.category !== 'relaxation' && (
                    <div className={styles.formGroup}>
                      <label style={{ color: 'var(--gold-400)', fontWeight: 'bold' }}>
                        📜 سياسة الإلغاء والاسترداد الخاصة بهذه الباقة (اختياري - تظهر للعميل في مرحلة الدفع)
                      </label>
                      <textarea
                        name="customCancellationPolicy"
                        value={formData.customCancellationPolicy}
                        onChange={handleInputChange}
                        placeholder="مثال: إلغاء مجاني حتى 7 أيام قبل موعد الرحلة..."
                        className={styles.input}
                        rows="2"
                      ></textarea>
                    </div>
                  )}

                  {/* Description */}
                  <div className={styles.formGroup}>
                    <label>Description in English (translated into the other languages when you save)</label>
                    <RichTextEditor
                      name="descriptionEn"
                      value={formData.descriptionEn}
                      onChange={(html) => setFormData(prev => ({ ...prev, descriptionEn: html }))}
                      placeholder="Example: 5-star hotel accommodation + round-trip flights + airport transfer"
                      minHeight={180}
                    />
                  </div>

                  {modalType === 'package' && (
                    <TranslationPanel
                      title="Description translations"
                      fields={[{ key: 'description', label: 'Description', multiline: true, rows: 4 }]}
                      values={formData}
                      meta={recordTranslationMeta?.fields}
                      pendingResets={pendingResets}
                      onReset={resetTranslation}
                      onChange={(field, value) => setFormData(prev => ({ ...prev, [field]: value }))}
                    />
                  )}


                  {/* Tier Prices Toggle for Package */}
                  <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', marginBottom: useTierPrices ? '1rem' : 0 }}>
                      <input
                        type="checkbox"
                        checked={useTierPrices}
                        onChange={(e) => setUseTierPrices(e.target.checked)}
                        style={{ width: '18px', height: '18px' }}
                      />
                      <span style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>Enable separate prices for each category (Economy / Business / VIP)</span>
                    </label>

                    {useTierPrices && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem' }}>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>💰 Economy (€)</label>
                          <input
                            type="number"
                            name="economyPrice"
                            value={formData.economyPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 45"
                            className={styles.input}
                            min="1"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--gold-400)', fontSize: '0.85rem' }}>💼 Business (€)</label>
                          <input
                            type="number"
                            name="businessPrice"
                            value={formData.businessPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 75"
                            className={styles.input}
                            min="1"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--coral-400)', fontSize: '0.85rem' }}>👑 VIP (€)</label>
                          <input
                            type="number"
                            name="vipPrice"
                            value={formData.vipPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 120"
                            className={styles.input}
                            min="1"
                          />
                        </div>
                      </div>
                    )}

                    {useTierPrices && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem', marginTop: '0.8rem' }}>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 Economy Child (€)</label>
                          <input
                            type="number"
                            name="economyChildPrice"
                            value={formData.economyChildPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 25"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 Business Child (€)</label>
                          <input
                            type="number"
                            name="businessChildPrice"
                            value={formData.businessChildPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 40"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>👶 VIP Child (€)</label>
                          <input
                            type="number"
                            name="vipChildPrice"
                            value={formData.vipChildPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 60"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                      </div>
                    )}

                    {useTierPrices && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem', marginTop: '0.8rem' }}>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 Economy Infant (€)</label>
                          <input
                            type="number"
                            name="economyInfantPrice"
                            value={formData.economyInfantPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 10"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 Business Infant (€)</label>
                          <input
                            type="number"
                            name="businessInfantPrice"
                            value={formData.businessInfantPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 20"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                        <div className={styles.formGroup} style={{ margin: 0 }}>
                          <label style={{ color: 'var(--pink-400)', fontSize: '0.85rem' }}>👼 VIP Infant (€)</label>
                          <input
                            type="number"
                            name="vipInfantPrice"
                            value={formData.vipInfantPrice}
                            onChange={handleInputChange}
                            placeholder="Example: 30"
                            className={styles.input}
                            min="0"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Icon */}
                  <div className={styles.formGroup}>
                    <label>Distinctive emoji</label>
                    <input 
                      type="text" 
                      name="icon" 
                      value={formData.icon} 
                      onChange={handleInputChange}
                      placeholder="Example: 🛳️, 🧖, 🏨"
                      className={styles.input}
                    />
                  </div>
                  {/* Main Image Upload for Package */}
                  <div className={styles.formGroup}>
                    <label>Main package image (automatically compressed and saved)</label>
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleImageUpload}
                      className={styles.input}
                    />
                    {formData.image && (
                      <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <img src={formData.image} alt="Preview" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '4px' }} />
                        <span style={{ fontSize: '0.8rem', color: 'var(--emerald-400)' }}>Main image attached successfully ✓</span>
                        <button type="button" onClick={() => setFormData(prev => ({ ...prev, image: '' }))} style={{ background: 'none', border: 'none', color: 'var(--coral-500)', cursor: 'pointer', fontSize: '0.8rem' }}>Remove</button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Image Upload for Trip */}
                  <div className={styles.formGroup}>
                    <label>Main trip image (automatically compressed and saved)</label>
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleImageUpload}
                      className={styles.input}
                    />
                    {formData.image && (
                      <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <img src={formData.image} alt="Preview" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '4px' }} />
                        <span style={{ fontSize: '0.8rem', color: 'var(--emerald-400)' }}>Main image attached successfully ✓</span>
                        <button type="button" onClick={() => setFormData(prev => ({ ...prev, image: '' }))} style={{ background: 'none', border: 'none', color: 'var(--coral-500)', cursor: 'pointer', fontSize: '0.8rem' }}>Remove</button>
                      </div>
                    )}
                  </div>

                  {/* Location URL */}
                  <div className={styles.formGroup}>
                    <label>Geographic location link for restaurant/place (Google Maps URL) (optional)</label>
                    <input 
                      type="text" 
                      name="locationUrl" 
                      value={formData.locationUrl} 
                      onChange={handleInputChange}
                      placeholder="Example: https://maps.google.com/..."
                      className={styles.input}
                    />
                  </div>

                  {/* Video URL (main) */}
                  <div className={styles.formGroup}>
                    <label>Trip video link (YouTube/Vimeo or direct link) (optional)</label>
                    <input 
                      type="text" 
                      name="videoUrl" 
                      value={formData.videoUrl} 
                      onChange={handleInputChange}
                      placeholder="Example: https://www.youtube.com/watch?v=..."
                      className={styles.input}
                    />
                  </div>

                  {/* Multiple Video URLs */}
                  <div className={styles.formGroup} style={{ padding: '0.85rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px dashed var(--border-medium)' }}>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.6rem', color: 'var(--gold-400)' }}>🎬 Additional video links (YouTube/Vimeo - unlimited)</label>
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.6rem' }}>
                      <input
                        type="text"
                        value={newVideoUrl}
                        onChange={e => setNewVideoUrl(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (newVideoUrl.trim()) {
                              setFormData(prev => ({ ...prev, videos: [...(prev.videos || []), newVideoUrl.trim()] }));
                              setNewVideoUrl('');
                            }
                          }
                        }}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={styles.input}
                        style={{ flex: 1 }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ whiteSpace: 'nowrap', padding: '0 1rem', fontSize: '0.9rem' }}
                        onClick={() => {
                          if (newVideoUrl.trim()) {
                            setFormData(prev => ({ ...prev, videos: [...(prev.videos || []), newVideoUrl.trim()] }));
                            setNewVideoUrl('');
                          }
                        }}
                      >+ Add</button>
                    </div>
                    {(formData.videos || []).length === 0 && (
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: 0 }}>No videos added yet. Paste a YouTube or Vimeo link and click Add.</p>
                    )}
                    {(formData.videos || []).map((vUrl, vIdx) => (
                      <div key={vIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem', background: 'rgba(255,255,255,0.04)', padding: '0.4rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ flex: 1, fontSize: '0.78rem', color: 'var(--gold-400)', wordBreak: 'break-all', fontFamily: 'var(--font-en)', direction: 'ltr' }}>🎥 {vUrl}</span>
                        <button type="button" onClick={() => setFormData(prev => ({ ...prev, videos: prev.videos.filter((_, i) => i !== vIdx) }))} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1rem', flexShrink: 0 }}>×</button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Multiple Images Gallery for both Trip and Package */}
              <div className={styles.formGroup} style={{ width: '100%', marginTop: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px dashed var(--border-medium)', boxSizing: 'border-box' }}>
                <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem', color: 'var(--gold-400)' }}>📷 Images gallery — unlimited (upload as many as you want)</label>
                {uploadingImages && uploadProgress && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem', color: 'var(--gold-400)', fontSize: '0.85rem', fontWeight: '600' }}>
                    <span style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid var(--gold-400)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                    {uploadProgress}
                  </div>
                )}
                {uploadError && (
                  <div style={{ marginBottom: '0.6rem', color: '#f87171', fontSize: '0.85rem', fontWeight: '600' }}>
                    ⚠️ {uploadError}
                  </div>
                )}
                <input 
                  type="file" 
                  accept="image/*"
                  multiple
                  disabled={uploadingImages}
                  onChange={handleMultipleImagesUpload}
                  className={styles.input}
                  style={{ marginBottom: '1rem', opacity: uploadingImages ? 0.5 : 1 }}
                />
                {formData.images && formData.images.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem' }}>
                    {formData.images.map((imgSrc, idx) => (
                      <div key={idx} style={{ position: 'relative', width: '80px', height: '80px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                        <img src={imgSrc} alt={`Gallery ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button 
                          type="button" 
                          onClick={() => handleRemoveGalleryImage(idx)} 
                          style={{ position: 'absolute', top: '2px', right: '2px', width: '20px', height: '20px', borderRadius: '50%', background: 'rgba(239,68,68,0.85)', color: 'white', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 'bold' }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', justifyContent: 'flex-end', width: '100%' }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setModalOpen(false); setEditingTrip(null); setEditingPackage(null); }} disabled={isTranslating}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={isTranslating}>
                  {isTranslating ? '⏳ Saving & Translating...' : ((editingTrip || editingPackage) ? '💾 Save Changes' : '➕ Confirm Addition')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
