// Site-chrome strings that used to be inline ar/en ternaries.
//
// Every locale the site offers has a value here, so a German or Russian page
// never falls back to an English label. Keys are stable; callers use
// chrome(locale, key) and get English when a locale is unknown.

const STRINGS = {
  en: {
    package: 'Package',
    trip: 'Trip',
    destination: 'Destination',
    luxuryDestination: 'Luxury Destination',
    ourDestinations: 'Our Destinations',
    moreTrips: 'More Trips',
    discoverFinest: 'Discover Egypt\u2019s Finest Experiences',
    searchPlaceholder: 'Search any trip, city, cruise, or experience...',
  },
  ar: {
    package: 'باقة',
    trip: 'رحلة',
    destination: 'وجهة',
    luxuryDestination: 'وجهة فاخرة',
    ourDestinations: 'وجهاتنا',
    moreTrips: 'المزيد من الرحلات',
    discoverFinest: 'اكتشف أجمل الوجهات والتجارب',
    searchPlaceholder: 'ابحث عن أي رحلة، مدينة، كروز، أو تجربة فاخرة...',
  },
  de: {
    package: 'Paket',
    trip: 'Tour',
    destination: 'Reiseziel',
    luxuryDestination: 'Luxusreiseziel',
    ourDestinations: 'Unsere Reiseziele',
    moreTrips: 'Weitere Touren',
    discoverFinest: 'Entdecken Sie die schönsten Erlebnisse Ägyptens',
    searchPlaceholder: 'Reise, Stadt, Kreuzfahrt oder Erlebnis suchen...',
  },
  fr: {
    package: 'Forfait',
    trip: 'Circuit',
    destination: 'Destination',
    luxuryDestination: 'Destination de luxe',
    ourDestinations: 'Nos destinations',
    moreTrips: 'Plus de circuits',
    discoverFinest: 'Découvrez les plus belles expériences d\u2019Égypte',
    searchPlaceholder: 'Rechercher un circuit, une ville, une croisière ou une expérience...',
  },
  es: {
    package: 'Paquete',
    trip: 'Viaje',
    destination: 'Destino',
    luxuryDestination: 'Destino de lujo',
    ourDestinations: 'Nuestros destinos',
    moreTrips: 'Más viajes',
    discoverFinest: 'Descubra las mejores experiencias de Egipto',
    searchPlaceholder: 'Buscar un viaje, ciudad, crucero o experiencia...',
  },
  it: {
    package: 'Pacchetto',
    trip: 'Tour',
    destination: 'Destinazione',
    luxuryDestination: 'Destinazione di lusso',
    ourDestinations: 'Le nostre destinazioni',
    moreTrips: 'Altri tour',
    discoverFinest: 'Scopri le esperienze più belle d\u2019Egitto',
    searchPlaceholder: 'Cerca un tour, una città, una crociera o un\u2019esperienza...',
  },
  ru: {
    package: 'Пакет',
    trip: 'Тур',
    destination: 'Направление',
    luxuryDestination: 'Роскошное направление',
    ourDestinations: 'Наши направления',
    moreTrips: 'Больше туров',
    discoverFinest: 'Откройте лучшие впечатления Египта',
    searchPlaceholder: 'Поиск тура, города, круиза или впечатления...',
  },
  tr: {
    package: 'Paket',
    trip: 'Tur',
    destination: 'Destinasyon',
    luxuryDestination: 'Lüks destinasyon',
    ourDestinations: 'Destinasyonlarımız',
    moreTrips: 'Daha fazla tur',
    discoverFinest: 'Mısır\u2019ın en seçkin deneyimlerini keşfedin',
    searchPlaceholder: 'Tur, şehir, kruvaziyer veya deneyim arayın...',
  },
  zh: {
    package: '套餐',
    trip: '行程',
    destination: '目的地',
    luxuryDestination: '奢华目的地',
    ourDestinations: '我们的目的地',
    moreTrips: '更多行程',
    discoverFinest: '探索埃及最精彩的体验',
    searchPlaceholder: '搜索行程、城市、邮轮或体验...',
  },
  ja: {
    package: 'パッケージ',
    trip: 'ツアー',
    destination: '目的地',
    luxuryDestination: 'ラグジュアリー・デスティネーション',
    ourDestinations: '私たちの目的地',
    moreTrips: 'その他のツアー',
    discoverFinest: 'エジプト最高の体験を発見',
    searchPlaceholder: 'ツアー、都市、クルーズ、体験を検索...',
  },
};

/** The string for a locale, falling back to English. */
export function chrome(locale, key) {
  const table = STRINGS[locale] || STRINGS.en;
  return table[key] !== undefined ? table[key] : STRINGS.en[key] || '';
}
