// Labels for the trip page and the package pages, in every supported language.
//
// Those pages are server components: they cannot read the client's language
// context, so the language has to arrive as a cookie (see serverLocale.js) and
// the labels have to be plain data the server can pick from. Keeping them here
// means one list to review instead of strings scattered through the JSX.

// Labels added for availability, the details-backed FAQ answers and the
// per-service wording. Kept in their own table so the long-standing block above
// stays untouched; detailLabel falls back to English for any key missing here.
const EXTRA_LABELS = {
  en: {
    availability: 'Availability', everyDay: 'Every day',
    faqIncludedQ: 'What is included in {title}?',
    faqDetailsQ: 'What should I know about {title}?',
    serviceDate: 'Service date',
  },
  de: {
    availability: 'Verf\u00fcgbarkeit', everyDay: 'T\u00e4glich',
    faqIncludedQ: 'Was ist bei {title} inklusive?',
    faqDetailsQ: 'Was sollte ich \u00fcber {title} wissen?',
    serviceDate: 'Servicedatum',
  },
  fr: {
    availability: 'Disponibilit\u00e9', everyDay: 'Tous les jours',
    faqIncludedQ: "Qu'est-ce qui est inclus dans {title} ?",
    faqDetailsQ: 'Que faut-il savoir sur {title} ?',
    serviceDate: 'Date du service',
  },
  es: {
    availability: 'Disponibilidad', everyDay: 'Todos los d\u00edas',
    faqIncludedQ: '\u00bfQu\u00e9 incluye {title}?',
    faqDetailsQ: '\u00bfQu\u00e9 debo saber sobre {title}?',
    serviceDate: 'Fecha del servicio',
  },
  it: {
    availability: 'Disponibilit\u00e0', everyDay: 'Tutti i giorni',
    faqIncludedQ: 'Cosa include {title}?',
    faqDetailsQ: 'Cosa devo sapere su {title}?',
    serviceDate: 'Data del servizio',
  },
  ru: {
    availability: '\u0414\u043e\u0441\u0442\u0443\u043f\u043d\u043e\u0441\u0442\u044c', everyDay: '\u0415\u0436\u0435\u0434\u043d\u0435\u0432\u043d\u043e',
    faqIncludedQ: '\u0427\u0442\u043e \u0432\u0445\u043e\u0434\u0438\u0442 \u0432 {title}?',
    faqDetailsQ: '\u0427\u0442\u043e \u043d\u0443\u0436\u043d\u043e \u0437\u043d\u0430\u0442\u044c \u043e {title}?',
    serviceDate: '\u0414\u0430\u0442\u0430 \u0443\u0441\u043b\u0443\u0433\u0438',
  },
  tr: {
    availability: 'Uygunluk', everyDay: 'Her g\u00fcn',
    faqIncludedQ: '{title} fiyat\u0131na neler dahil?',
    faqDetailsQ: '{title} hakk\u0131nda ne bilmeliyim?',
    serviceDate: 'Hizmet tarihi',
  },
  zh: {
    availability: '\u53ef\u7528\u65e5\u671f', everyDay: '\u6bcf\u5929',
    faqIncludedQ: '{title}\u5305\u542b\u4ec0\u4e48\uff1f',
    faqDetailsQ: '\u5173\u4e8e{title}\u9700\u8981\u4e86\u89e3\u4ec0\u4e48\uff1f',
    serviceDate: '\u670d\u52a1\u65e5\u671f',
  },
  ja: {
    availability: '\u50ac\u884c\u65e5', everyDay: '\u6bce\u65e5',
    faqIncludedQ: '{title}\u306b\u306f\u4f55\u304c\u542b\u307e\u308c\u307e\u3059\u304b\uff1f',
    faqDetailsQ: '{title}\u306b\u3064\u3044\u3066\u77e5\u3063\u3066\u304a\u304f\u3079\u304d\u3053\u3068\u306f\uff1f',
    serviceDate: '\u30b5\u30fc\u30d3\u30b9\u65e5',
  },
};

const LABELS = {
  en: {
    perPerson: 'per person', duration: 'Duration',
    aboutThisTrip: 'About this trip', aboutThisPlace: 'About this place',
    priceAndWhatYouGet: 'Price and what you get', goodToKnow: 'Good to know',
    standardPrice: '{tier} price: {price} per person', offerPrice: 'Offer price: {price}',
    childPrice: 'Child price: {price}', infantPrice: 'Infant price: {price}',
    optionalExtras: 'Optional extras can be requested during checkout',
    optionalExtrasTitle: 'Optional extras',
    meetingPoint: 'Meeting point', openMeetingPoint: 'Open the meeting point on the map',
    bookThisTrip: 'Book this trip', seeAll: 'See all {category} in {city}',
    questionsPeopleAsk: 'Questions people ask', moreIn: 'More {category} in {city}',
    roomOptions: 'Room options in this package', bookThisPackage: 'Book this package',
    price: 'Price', pricePerNight: 'From, per night', night: 'night', nights: 'nights',
    faqDurationQ: 'How long does {title} take?', faqDurationA: 'It runs for {duration}.',
    faqPriceQ: 'How much does {title} cost?',
    faqMeetingQ: 'Where does {title} start?', faqMeetingA: 'The meeting point is shown on this page.',
    packageOne: 'package', packageMany: 'packages', eachWith: 'each with its own price, duration and inclusions',
    nothingListed: 'Nothing is listed in this package yet.',
    home: 'Home',
    packages: 'Packages',
    curatedBy: 'Curated by ORLUXUS',
    curatedByIn: 'Curated by ORLUXUS in {city}',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} in {city}, {eachWith}.',
    viewDetails: 'View Details',
    offerBadge: 'Offer {price}',
    fromPrice: 'from {price}',
    room: 'Room',
    perNightShort: '/ night',
    totalOf: '{total} total',
    chooseRoom: 'Choose a room',
    occSingle: 'Single',
    occDouble: 'Double',
    occTriple: 'Triple',
    packageOne: 'package',
    packageFew: 'packages',
    packageMany: 'packages',
    nightOne: 'night',
    nightFew: 'nights',
    nightMany: 'nights',
    perNightFrom: 'From {price} per night',
  },
  de: {
    perPerson: 'pro Person', duration: 'Dauer',
    aboutThisTrip: 'Über diese Tour', aboutThisPlace: 'Über diesen Ort',
    priceAndWhatYouGet: 'Preis und Leistungen', goodToKnow: 'Gut zu wissen',
    standardPrice: '{tier}-Preis: {price} pro Person', offerPrice: 'Angebotspreis: {price}',
    childPrice: 'Kinderpreis: {price}', infantPrice: 'Kleinkindpreis: {price}',
    optionalExtras: 'Optionale Extras können an der Kasse gewählt werden',
    optionalExtrasTitle: 'Optionale Extras',
    meetingPoint: 'Treffpunkt', openMeetingPoint: 'Treffpunkt auf der Karte öffnen',
    bookThisTrip: 'Diese Tour buchen', seeAll: 'Alle {category} in {city} ansehen',
    questionsPeopleAsk: 'Häufige Fragen', moreIn: 'Mehr {category} in {city}',
    roomOptions: 'Zimmeroptionen in diesem Paket', bookThisPackage: 'Dieses Paket buchen',
    price: 'Preis', pricePerNight: 'Ab, pro Nacht', night: 'Nacht', nights: 'Nächte',
    faqDurationQ: 'Wie lange dauert {title}?', faqDurationA: 'Die Tour dauert {duration}.',
    faqPriceQ: 'Was kostet {title}?',
    faqMeetingQ: 'Wo startet {title}?', faqMeetingA: 'Der Treffpunkt steht auf dieser Seite.',
    packageOne: 'Paket', packageMany: 'Pakete', eachWith: 'jedes mit eigenem Preis, Dauer und Leistungen',
    nothingListed: 'In diesem Paket ist noch nichts aufgeführt.',
    home: 'Startseite',
    packages: 'Pakete',
    curatedBy: 'Von ORLUXUS kuratiert',
    curatedByIn: 'Von ORLUXUS in {city} kuratiert',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} in {city}, {eachWith}.',
    viewDetails: 'Details ansehen',
    offerBadge: 'Angebot {price}',
    fromPrice: 'ab {price}',
    room: 'Zimmer',
    perNightShort: '/ Nacht',
    totalOf: '{total} gesamt',
    chooseRoom: 'Zimmer wählen',
    occSingle: 'Einzelzimmer',
    occDouble: 'Doppelzimmer',
    occTriple: 'Dreibettzimmer',
    packageOne: 'Paket',
    packageFew: 'Pakete',
    packageMany: 'Pakete',
    nightOne: 'Nacht',
    nightFew: 'Nächte',
    nightMany: 'Nächte',
    perNightFrom: 'Ab {price} pro Nacht',
  },
  fr: {
    perPerson: 'par personne', duration: 'Durée',
    aboutThisTrip: 'À propos de cette excursion', aboutThisPlace: 'À propos de ce lieu',
    priceAndWhatYouGet: 'Prix et prestations', goodToKnow: 'Bon à savoir',
    standardPrice: 'Prix {tier} : {price} par personne', offerPrice: 'Prix de l’offre : {price}',
    childPrice: 'Prix enfant : {price}', infantPrice: 'Prix bébé : {price}',
    optionalExtras: 'Des extras optionnels sont proposés au paiement',
    optionalExtrasTitle: 'Extras optionnels',
    meetingPoint: 'Point de rendez-vous', openMeetingPoint: 'Ouvrir le point de rendez-vous sur la carte',
    bookThisTrip: 'Réserver cette excursion', seeAll: 'Voir tous les {category} à {city}',
    questionsPeopleAsk: 'Questions fréquentes', moreIn: 'Plus de {category} à {city}',
    roomOptions: 'Options de chambre dans ce forfait', bookThisPackage: 'Réserver ce forfait',
    price: 'Prix', pricePerNight: 'À partir de, par nuit', night: 'nuit', nights: 'nuits',
    faqDurationQ: 'Combien de temps dure {title} ?', faqDurationA: 'La sortie dure {duration}.',
    faqPriceQ: 'Combien coûte {title} ?',
    faqMeetingQ: 'Où commence {title} ?', faqMeetingA: 'Le point de rendez-vous est indiqué sur cette page.',
    packageOne: 'forfait', packageMany: 'forfaits', eachWith: 'chacun avec son prix, sa durée et ses inclusions',
    nothingListed: 'Aucun élément dans ce forfait pour le moment.',
    home: 'Accueil',
    packages: 'Forfaits',
    curatedBy: 'Sélection ORLUXUS',
    curatedByIn: 'Sélection ORLUXUS à {city}',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} à {city}, {eachWith}.',
    viewDetails: 'Voir les détails',
    offerBadge: 'Offre {price}',
    fromPrice: 'à partir de {price}',
    room: 'Chambre',
    perNightShort: '/ nuit',
    totalOf: '{total} au total',
    chooseRoom: 'Choisir une chambre',
    occSingle: 'Single',
    occDouble: 'Double',
    occTriple: 'Triple',
    packageOne: 'forfait',
    packageFew: 'forfaits',
    packageMany: 'forfaits',
    nightOne: 'nuit',
    nightFew: 'nuits',
    nightMany: 'nuits',
    perNightFrom: 'À partir de {price} par nuit',
  },
  es: {
    perPerson: 'por persona', duration: 'Duración',
    aboutThisTrip: 'Sobre esta excursión', aboutThisPlace: 'Sobre este lugar',
    priceAndWhatYouGet: 'Precio y qué incluye', goodToKnow: 'Bueno saberlo',
    standardPrice: 'Precio {tier}: {price} por persona', offerPrice: 'Precio de oferta: {price}',
    childPrice: 'Precio infantil: {price}', infantPrice: 'Precio bebé: {price}',
    optionalExtras: 'Los extras opcionales se eligen al pagar',
    optionalExtrasTitle: 'Extras opcionales',
    meetingPoint: 'Punto de encuentro', openMeetingPoint: 'Abrir el punto de encuentro en el mapa',
    bookThisTrip: 'Reservar esta excursión', seeAll: 'Ver todos los {category} en {city}',
    questionsPeopleAsk: 'Preguntas frecuentes', moreIn: 'Más {category} en {city}',
    roomOptions: 'Opciones de habitación en este paquete', bookThisPackage: 'Reservar este paquete',
    price: 'Precio', pricePerNight: 'Desde, por noche', night: 'noche', nights: 'noches',
    faqDurationQ: '¿Cuánto dura {title}?', faqDurationA: 'Dura {duration}.',
    faqPriceQ: '¿Cuánto cuesta {title}?',
    faqMeetingQ: '¿Dónde empieza {title}?', faqMeetingA: 'El punto de encuentro aparece en esta página.',
    packageOne: 'paquete', packageMany: 'paquetes', eachWith: 'cada uno con su precio, duración e inclusiones',
    nothingListed: 'Todavía no hay nada en este paquete.',
    home: 'Inicio',
    packages: 'Paquetes',
    curatedBy: 'Selección de ORLUXUS',
    curatedByIn: 'Selección de ORLUXUS en {city}',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} en {city}, {eachWith}.',
    viewDetails: 'Ver detalles',
    offerBadge: 'Oferta {price}',
    fromPrice: 'desde {price}',
    room: 'Habitación',
    perNightShort: '/ noche',
    totalOf: '{total} en total',
    chooseRoom: 'Elige una habitación',
    occSingle: 'Individual',
    occDouble: 'Doble',
    occTriple: 'Triple',
    packageOne: 'paquete',
    packageFew: 'paquetes',
    packageMany: 'paquetes',
    nightOne: 'noche',
    nightFew: 'noches',
    nightMany: 'noches',
    perNightFrom: 'Desde {price} por noche',
  },
  it: {
    perPerson: 'a persona', duration: 'Durata',
    aboutThisTrip: 'Informazioni su questa escursione', aboutThisPlace: 'Informazioni su questo luogo',
    priceAndWhatYouGet: 'Prezzo e cosa include', goodToKnow: 'Da sapere',
    standardPrice: 'Prezzo {tier}: {price} a persona', offerPrice: 'Prezzo offerta: {price}',
    childPrice: 'Prezzo bambino: {price}', infantPrice: 'Prezzo neonato: {price}',
    optionalExtras: 'Gli extra opzionali si scelgono al pagamento',
    optionalExtrasTitle: 'Extra opzionali',
    meetingPoint: 'Punto di incontro', openMeetingPoint: 'Apri il punto di incontro sulla mappa',
    bookThisTrip: 'Prenota questa escursione', seeAll: 'Vedi tutti i {category} a {city}',
    questionsPeopleAsk: 'Domande frequenti', moreIn: 'Altri {category} a {city}',
    roomOptions: 'Opzioni camera in questo pacchetto', bookThisPackage: 'Prenota questo pacchetto',
    price: 'Prezzo', pricePerNight: 'Da, a notte', night: 'notte', nights: 'notti',
    faqDurationQ: 'Quanto dura {title}?', faqDurationA: 'L’escursione dura {duration}.',
    faqPriceQ: 'Quanto costa {title}?',
    faqMeetingQ: 'Dove inizia {title}?', faqMeetingA: 'Il punto di incontro è indicato in questa pagina.',
    packageOne: 'pacchetto', packageMany: 'pacchetti', eachWith: 'ognuno con prezzo, durata e inclusioni',
    nothingListed: 'Non c’è ancora nulla in questo pacchetto.',
    home: 'Home',
    packages: 'Pacchetti',
    curatedBy: 'Selezione ORLUXUS',
    curatedByIn: 'Selezione ORLUXUS a {city}',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} a {city}, {eachWith}.',
    viewDetails: 'Vedi dettagli',
    offerBadge: 'Offerta {price}',
    fromPrice: 'da {price}',
    room: 'Camera',
    perNightShort: '/ notte',
    totalOf: '{total} in totale',
    chooseRoom: 'Scegli una camera',
    occSingle: 'Singola',
    occDouble: 'Doppia',
    occTriple: 'Tripla',
    packageOne: 'pacchetto',
    packageFew: 'pacchetti',
    packageMany: 'pacchetti',
    nightOne: 'notte',
    nightFew: 'notti',
    nightMany: 'notti',
    perNightFrom: 'Da {price} a notte',
  },
  ru: {
    perPerson: 'с человека', duration: 'Длительность',
    aboutThisTrip: 'Об этой экскурсии', aboutThisPlace: 'Об этом месте',
    priceAndWhatYouGet: 'Цена и что включено', goodToKnow: 'Полезно знать',
    standardPrice: 'Цена {tier}: {price} с человека', offerPrice: 'Цена по акции: {price}',
    childPrice: 'Детская цена: {price}', infantPrice: 'Цена для младенцев: {price}',
    optionalExtras: 'Дополнительные услуги выбираются при оплате',
    optionalExtrasTitle: 'Дополнительные услуги',
    meetingPoint: 'Место встречи', openMeetingPoint: 'Открыть место встречи на карте',
    bookThisTrip: 'Забронировать экскурсию', seeAll: 'Все {category} в {city}',
    questionsPeopleAsk: 'Частые вопросы', moreIn: 'Больше {category} в {city}',
    roomOptions: 'Варианты номеров в этом пакете', bookThisPackage: 'Забронировать пакет',
    price: 'Цена', pricePerNight: 'От, за ночь', night: 'ночь', nights: 'ночей',
    faqDurationQ: 'Сколько длится {title}?', faqDurationA: 'Экскурсия длится {duration}.',
    faqPriceQ: 'Сколько стоит {title}?',
    faqMeetingQ: 'Где начинается {title}?', faqMeetingA: 'Место встречи указано на этой странице.',
    packageOne: 'пакет', packageMany: 'пакетов', eachWith: 'у каждого своя цена, длительность и включения',
    nothingListed: 'В этом пакете пока ничего нет.',
    home: 'Главная',
    packages: 'Пакеты',
    curatedBy: 'Подборка ORLUXUS',
    curatedByIn: 'Подборка ORLUXUS в {city}',
    summary: '{count}, {eachWith}.',
    summaryCity: '{count} в {city}, {eachWith}.',
    viewDetails: 'Подробнее',
    offerBadge: 'Акция {price}',
    fromPrice: 'от {price}',
    room: 'Номер',
    perNightShort: 'за ночь',
    totalOf: '{total} всего',
    chooseRoom: 'Выберите номер',
    occSingle: 'Одноместный',
    occDouble: 'Двухместный',
    occTriple: 'Трёхместный',
    packageOne: 'пакет',
    packageFew: 'пакета',
    packageMany: 'пакетов',
    nightOne: 'ночь',
    nightFew: 'ночи',
    nightMany: 'ночей',
    perNightFrom: 'от {price} за ночь',
  },
  tr: {
    perPerson: 'kişi başı', duration: 'Süre',
    aboutThisTrip: 'Bu tur hakkında', aboutThisPlace: 'Bu yer hakkında',
    priceAndWhatYouGet: 'Fiyat ve neler dahil', goodToKnow: 'Bilinmesi gerekenler',
    standardPrice: '{tier} fiyatı: kişi başı {price}', offerPrice: 'Teklif fiyatı: {price}',
    childPrice: 'Çocuk fiyatı: {price}', infantPrice: 'Bebek fiyatı: {price}',
    optionalExtras: 'İsteğe bağlı ekstralar ödeme sırasında seçilir',
    optionalExtrasTitle: 'İsteğe bağlı ekstralar',
    meetingPoint: 'Buluşma noktası', openMeetingPoint: 'Buluşma noktasını haritada aç',
    bookThisTrip: 'Bu turu rezerve et', seeAll: '{city} içindeki tüm {category} turları',
    questionsPeopleAsk: 'Sık sorulan sorular', moreIn: '{city} içinde daha fazla {category}',
    roomOptions: 'Bu paketteki oda seçenekleri', bookThisPackage: 'Bu paketi rezerve et',
    price: 'Fiyat', pricePerNight: 'Başlangıç, gecelik', night: 'gece', nights: 'gece',
    faqDurationQ: '{title} ne kadar sürer?', faqDurationA: 'Tur {duration} sürer.',
    faqPriceQ: '{title} ne kadar?',
    faqMeetingQ: '{title} nerede başlar?', faqMeetingA: 'Buluşma noktası bu sayfada gösterilir.',
    packageOne: 'paket', packageMany: 'paket', eachWith: 'her biri kendi fiyatı, süresi ve içeriğiyle',
    nothingListed: 'Bu pakette henüz bir şey yok.',
    home: 'Ana sayfa',
    packages: 'Paketler',
    curatedBy: 'ORLUXUS seçkisi',
    curatedByIn: 'ORLUXUS {city} seçkisi',
    summary: '{count}, {eachWith}.',
    summaryCity: '{city} içinde {count}, {eachWith}.',
    viewDetails: 'Detayları gör',
    offerBadge: 'Teklif {price}',
    fromPrice: '{price} itibaren',
    room: 'Oda',
    perNightShort: '/ gece',
    totalOf: 'toplam {total}',
    chooseRoom: 'Oda seçin',
    occSingle: 'Tek kişilik',
    occDouble: 'Çift kişilik',
    occTriple: 'Üç kişilik',
    packageOne: 'paket',
    packageFew: 'paket',
    packageMany: 'paket',
    nightOne: 'gece',
    nightFew: 'gece',
    nightMany: 'gece',
    perNightFrom: '{price} / gece',
  },
  zh: {
    perPerson: '每人', duration: '时长',
    aboutThisTrip: '关于此行程', aboutThisPlace: '关于此地',
    priceAndWhatYouGet: '价格与包含内容', goodToKnow: '须知',
    standardPrice: '{tier}价格：每人 {price}', offerPrice: '优惠价：{price}',
    childPrice: '儿童价：{price}', infantPrice: '婴儿价：{price}',
    optionalExtras: '可选附加服务可在结账时选择',
    optionalExtrasTitle: '可选附加项',
    meetingPoint: '集合地点', openMeetingPoint: '在地图上打开集合地点',
    bookThisTrip: '预订此行程', seeAll: '查看{city}的所有{category}',
    questionsPeopleAsk: '常见问题', moreIn: '{city}的更多{category}',
    roomOptions: '此套餐的房型选项', bookThisPackage: '预订此套餐',
    price: '价格', pricePerNight: '起价，每晚', night: '晚', nights: '晚',
    faqDurationQ: '{title}需要多长时间？', faqDurationA: '行程时长：{duration}。',
    faqPriceQ: '{title}多少钱？',
    faqMeetingQ: '{title}在哪里开始？', faqMeetingA: '集合地点已显示在本页。',
    packageOne: '套餐', packageMany: '套餐', eachWith: '各自有价格、时长和包含内容',
    nothingListed: '此套餐暂无内容。',
    home: '首页',
    packages: '套餐',
    curatedBy: 'ORLUXUS 精选',
    curatedByIn: 'ORLUXUS 精选 · {city}',
    summary: '{count}，{eachWith}。',
    summaryCity: '{city}的{count}，{eachWith}。',
    viewDetails: '查看详情',
    offerBadge: '优惠 {price}',
    fromPrice: '{price} 起',
    room: '客房',
    perNightShort: '/ 晚',
    totalOf: '共 {total}',
    chooseRoom: '选择客房',
    occSingle: '单人',
    occDouble: '双人',
    occTriple: '三人',
    packageOne: '个套餐',
    packageFew: '个套餐',
    packageMany: '个套餐',
    nightOne: '晚',
    nightFew: '晚',
    nightMany: '晚',
    perNightFrom: '{price} 起每晚',
  },
  ja: {
    perPerson: 'お一人', duration: '所要時間',
    aboutThisTrip: 'このツアーについて', aboutThisPlace: 'この場所について',
    priceAndWhatYouGet: '料金と含まれるもの', goodToKnow: '知っておきたいこと',
    standardPrice: '{tier}料金：お一人 {price}', offerPrice: '特別価格：{price}',
    childPrice: '子供料金：{price}', infantPrice: '幼児料金：{price}',
    optionalExtras: 'オプションはお支払い時に選択できます',
    optionalExtrasTitle: 'オプション',
    meetingPoint: '集合場所', openMeetingPoint: '地図で集合場所を開く',
    bookThisTrip: 'このツアーを予約', seeAll: '{city}のすべての{category}',
    questionsPeopleAsk: 'よくある質問', moreIn: '{city}のその他の{category}',
    roomOptions: 'このパッケージの客室オプション', bookThisPackage: 'このパッケージを予約',
    price: '料金', pricePerNight: '最低料金（1泊）', night: '泊', nights: '泊',
    faqDurationQ: '{title}の所要時間は？', faqDurationA: '所要時間は{duration}です。',
    faqPriceQ: '{title}の料金は？',
    faqMeetingQ: '{title}はどこで始まりますか？', faqMeetingA: '集合場所はこのページに記載しています。',
    packageOne: 'パッケージ', packageMany: 'パッケージ', eachWith: 'それぞれ料金・所要時間・内容が異なります',
    nothingListed: 'このパッケージにはまだ何もありません。',
    home: 'ホーム',
    packages: 'パッケージ',
    curatedBy: 'ORLUXUS セレクション',
    curatedByIn: 'ORLUXUS セレクション · {city}',
    summary: '{count}、{eachWith}。',
    summaryCity: '{city}の{count}、{eachWith}。',
    viewDetails: '詳細を見る',
    offerBadge: '特別価格 {price}',
    fromPrice: '{price} から',
    room: '客室',
    perNightShort: '/ 泊',
    totalOf: '合計 {total}',
    chooseRoom: '客室を選ぶ',
    occSingle: 'シングル',
    occDouble: 'ダブル',
    occTriple: 'トリプル',
    packageOne: 'パッケージ',
    packageFew: 'パッケージ',
    packageMany: 'パッケージ',
    nightOne: '泊',
    nightFew: '泊',
    nightMany: '泊',
    perNightFrom: '{price}〜1泊',
  },
};

/** One label in the given language, with {placeholders} filled in. */
export function detailLabel(locale, key, params = {}) {
  const table = LABELS[locale] || LABELS.en;
  const extra = EXTRA_LABELS[locale] || EXTRA_LABELS.en;
  const template = table[key] ?? extra[key] ?? LABELS.en[key] ?? EXTRA_LABELS.en[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (m, name) => (
    params[name] === undefined || params[name] === null ? m : String(params[name])
  ));
}

export const DETAIL_LOCALES = Object.keys(LABELS);

// "1st person", "2. Person", "第2人": the row label of one person in a stored
// price ladder. Each language builds it from the number, so a category with any
// number of stored person prices reads correctly.
const PERSON_LABEL = {
  en: (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'} person`,
  de: (n) => `${n}. Person`,
  fr: (n) => (n === 1 ? '1re personne' : `${n}e personne`),
  es: (n) => `${n}.ª persona`,
  it: (n) => `${n}ª persona`,
  ru: (n) => `${n}-й человек`,
  tr: (n) => `${n}. kişi`,
  zh: (n) => `第${n}人`,
  ja: (n) => `${n}人目`,
};

/** "2nd person" / "2. Person" in the visitor's language. */
export function personLabel(locale, person) {
  const n = Math.max(1, Math.floor(Number(person) || 1));
  const build = PERSON_LABEL[String(locale || 'en').toLowerCase()] || PERSON_LABEL.en;
  return build(n);
}

/**
 * Which plural form a count takes: 'one', 'few' or 'many'.
 * Russian is the only supported language here with a three-way split
 * (1 пакет / 2-4 пакета / 5+ пакетов, with 11-14 taking the many form); the rest
 * use one form for exactly one and the other form everywhere else.
 */
export function pluralForm(locale, count) {
  const n = Math.abs(Number(count) || 0);
  if (String(locale || '').toLowerCase() === 'ru') {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return 'one';
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 'few';
    return 'many';
  }
  return n === 1 ? 'one' : 'many';
}

/** A count with its noun in the right plural form: "3 пакета", "3 packages". */
export function countLabel(locale, count, base) {
  const form = pluralForm(locale, count);
  const suffix = form === 'one' ? 'One' : form === 'few' ? 'Few' : 'Many';
  return `${count} ${detailLabel(locale, `${base}${suffix}`)}`;
}

// Russian is the only supported language with a case system, and the stored
// category and city names are nominative. "More {category} in {city}" needs the
// genitive for the category and the prepositional for the city, so those two
// forms live here instead of being glued from fragments on the page.
const RU_CATEGORY_GENITIVE = {
  'restaurants-cafes': 'ресторанов и кафе',
  'sea-trips': 'морских круизов',
  'desert-trips': 'сафари по пустыне',
  'city-tours': 'городских экскурсий',
  'internal-packages': 'внутренних пакетов',
  restaurants: 'ресторанов',
  cafes: 'кафе',
  shopping: 'шопинга',
  transfers: 'трансферов',
  entertainment: 'развлечений',
  packages: 'туристических пакетов',
};

const RU_CITY_PREPOSITIONAL = {
  hurghada: 'Хургаде',
  'marsa-alam': 'Марса-Аламе',
  'sharm-el-sheikh': 'Шарм-эш-Шейхе',
  'north-coast': 'Северном побережье',
  cairo: 'Каире',
  luxor: 'Луксоре',
};

/** A city's name in the visitor's language, from the stored `names` map. */
export function cityNameFor(city, locale) {
  const names = city?.names || {};
  return String(names[locale] || city?.nameEn || city?.slug || '').trim();
}

/** "More {category} in {city}" / "See all {category} in {city}", with Russian cases. */
export function categoryInCityLabel(locale, kind, { categoryId, categoryName, citySlug, cityName } = {}) {
  const loc = String(locale || 'en').toLowerCase();
  if (loc === 'ru') {
    const city = RU_CITY_PREPOSITIONAL[citySlug] || cityName;
    // Inside a sentence the category is not a heading: "Все морские круизы",
    // not "Все Морские круизы".
    const lower = String(categoryName || '');
    const plain = lower ? lower.charAt(0).toLowerCase() + lower.slice(1) : lower;
    if (kind === 'seeAll') return `Все ${plain} в ${city}`;
    const genitive = RU_CATEGORY_GENITIVE[categoryId] || plain;
    return `Больше ${genitive} в ${city}`;
  }
  return detailLabel(loc, kind, { category: categoryName, city: cityName });
}
