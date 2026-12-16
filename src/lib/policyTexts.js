// The About Us and policy texts the footer links open.
//
// How these fields are consumed today (checked in the code, not assumed):
//   - the footer modal, the home page, the reviews page and the story page all
//     call getPolicyText(settings, arField, enField, locale, ...) from
//     hooks/useSettings.js.
//   - the admin writes two boxes per field: the Arabic one holds `vision`,
//     `goals`, `sustainability`, `staff`, `legalCompany`, `dataProtection`
//     (short one-line summaries) and the English one holds `visionEn`, ... which
//     are the long documents.
//   - for any locale other than ar/en the old chain looked for a per-locale
//     settings field (visionDe, visionFr, ...) that the admin never writes, then
//     returned the English document, and rendered it as-is: the footer modal does
//     not wrap it in TranslatedText, so nothing translated it at runtime.
//
// This module is the missing link: a per-locale text the chain can use before it
// falls back to English. The short summaries are here in every locale the site
// serves. The long documents are separate keys so they can be filled and reviewed
// one at a time; until a locale has one, that locale keeps the English document
// rather than being shown a shortened version of it.

export const SERVED_LOCALES = ['en', 'de', 'fr', 'es', 'it', 'ru', 'tr', 'zh', 'ja'];

// Short summaries: the one-sentence version of each field, in every locale.
export const SHORT_TEXTS = {
  en: {
    vision: 'Our vision is to provide the highest levels of luxury tourism in Egypt with a warm family spirit, making every journey an unforgettable story.',
    goals: 'We aim to provide secure instant bookings, organize exceptional high-quality tours, and deliver the utmost comfort and safety.',
    sustainability: 'We are committed to protecting the marine environment, supporting local communities through sustainable employment, and applying green tourism standards.',
    staff: 'Our team consists of professional tour guides and local experts trained to the highest hospitality standards.',
    legalCompany: 'ORLUXUS is a fully registered and licensed tourism company operating under the regulations of the Egyptian Ministry of Tourism.',
    dataProtection: 'We respect your privacy and commit to protecting your personal data. We do not share your information with third parties except for bookings.',
  },
  de: {
    vision: 'Unsere Vision ist es, mit warmer familiärer Herzlichkeit das höchste Niveau des Luxustourismus in Ägypten zu bieten und jede Reise zu einer unvergesslichen Geschichte zu machen.',
    goals: 'Wir wollen sichere Sofortbuchungen ermöglichen, außergewöhnliche Reisen von hoher Qualität organisieren und größtmöglichen Komfort und Sicherheit bieten.',
    sustainability: 'Wir verpflichten uns, die Meeresumwelt zu schützen, lokale Gemeinschaften durch nachhaltige Arbeitsplätze zu unterstützen und die Standards eines umweltfreundlichen Tourismus anzuwenden.',
    staff: 'Unser Team besteht aus professionellen Reiseleitern und örtlichen Experten, die nach den höchsten Standards der Gastfreundschaft geschult sind.',
    legalCompany: 'ORLUXUS ist ein vollständig registriertes und zugelassenes Tourismusunternehmen, das den Vorschriften des ägyptischen Tourismusministeriums unterliegt.',
    dataProtection: 'Wir respektieren Ihre Privatsphäre und verpflichten uns, Ihre persönlichen Daten zu schützen. Wir geben Ihre Informationen nicht an Dritte weiter, außer zur Abwicklung von Buchungen.',
  },
  fr: {
    vision: "Notre vision est d'offrir le plus haut niveau de tourisme de luxe en Égypte avec un esprit familial chaleureux, pour que chaque voyage devienne une histoire inoubliable.",
    goals: "Nous voulons offrir des réservations instantanées et sûres, organiser des circuits exceptionnels de grande qualité et garantir le meilleur confort et la meilleure sécurité.",
    sustainability: "Nous nous engageons à protéger l'environnement marin, à soutenir les communautés locales par un emploi durable et à appliquer les standards d'un tourisme respectueux de l'environnement.",
    staff: "Notre équipe réunit des guides professionnels et des experts locaux formés aux plus hauts standards de l'hospitalité.",
    legalCompany: "ORLUXUS est une agence de tourisme dûment enregistrée et agréée, soumise à la réglementation du ministère égyptien du Tourisme.",
    dataProtection: "Nous respectons votre vie privée et nous engageons à protéger vos données personnelles. Nous ne partageons pas vos informations avec des tiers, sauf pour la gestion des réservations.",
  },
  es: {
    vision: 'Nuestra visión es ofrecer el más alto nivel de turismo de lujo en Egipto con un cálido espíritu familiar, haciendo de cada viaje una historia inolvidable.',
    goals: 'Queremos ofrecer reservas instantáneas y seguras, organizar viajes excepcionales de alta calidad y garantizar el máximo confort y seguridad.',
    sustainability: 'Nos comprometemos a proteger el medio marino, apoyar a las comunidades locales mediante empleo sostenible y aplicar los estándares del turismo responsable con el medio ambiente.',
    staff: 'Nuestro equipo está formado por guías profesionales y expertos locales formados con los más altos estándares de hospitalidad.',
    legalCompany: 'ORLUXUS es una empresa turística plenamente registrada y autorizada, sujeta a la normativa del Ministerio de Turismo de Egipto.',
    dataProtection: 'Respetamos su privacidad y nos comprometemos a proteger sus datos personales. No compartimos su información con terceros, salvo para gestionar reservas.',
  },
  it: {
    vision: "La nostra visione è offrire il più alto livello di turismo di lusso in Egitto con un caldo spirito di famiglia, rendendo ogni viaggio una storia indimenticabile.",
    goals: "Vogliamo offrire prenotazioni immediate e sicure, organizzare viaggi eccezionali di alta qualità e garantire il massimo comfort e la massima sicurezza.",
    sustainability: "Ci impegniamo a proteggere l'ambiente marino, a sostenere le comunità locali con un'occupazione sostenibile e ad applicare gli standard del turismo rispettoso dell'ambiente.",
    staff: "Il nostro team è composto da guide professionali ed esperti locali formati secondo i più alti standard dell'ospitalità.",
    legalCompany: "ORLUXUS è un'agenzia turistica pienamente registrata e autorizzata, soggetta alla normativa del Ministero del Turismo egiziano.",
    dataProtection: "Rispettiamo la vostra privacy e ci impegniamo a proteggere i vostri dati personali. Non condividiamo le vostre informazioni con terzi, se non per gestire le prenotazioni.",
  },
  ru: {
    vision: 'Наша цель — обеспечить высочайший уровень роскошного туризма в Египте с тёплым семейным духом, чтобы каждое путешествие стало незабываемой историей.',
    goals: 'Мы стремимся обеспечить безопасное мгновенное бронирование, организовывать исключительные поездки высокого качества и давать максимальный комфорт и безопасность.',
    sustainability: 'Мы обязуемся защищать морскую среду, поддерживать местные сообщества через устойчивую занятость и применять стандарты экологичного туризма.',
    staff: 'Наша команда состоит из профессиональных гидов и местных экспертов, обученных по самым высоким стандартам гостеприимства.',
    legalCompany: 'ORLUXUS — полностью зарегистрированная и лицензированная туристическая компания, работающая по правилам Министерства туризма Египта.',
    dataProtection: 'Мы уважаем вашу частную жизнь и обязуемся защищать ваши персональные данные. Мы не передаём вашу информацию третьим лицам, кроме как для оформления бронирования.',
  },
  tr: {
    vision: 'Vizyonumuz, Mısır’da sıcak bir aile ruhuyla en üst düzey lüks turizmi sunmak ve her yolculuğu unutulmaz bir hikâyeye dönüştürmektir.',
    goals: 'Güvenli ve anında rezervasyon sağlamayı, yüksek kaliteli istisnai geziler düzenlemeyi ve en yüksek konfor ile güvenliği sunmayı hedefliyoruz.',
    sustainability: 'Deniz çevresini korumayı, yerel toplulukları sürdürülebilir istihdamla desteklemeyi ve çevreye duyarlı turizm standartlarını uygulamayı taahhüt ediyoruz.',
    staff: 'Ekibimiz, en yüksek ağırlama standartlarına göre eğitilmiş profesyonel rehberler ve yerel uzmanlardan oluşur.',
    legalCompany: 'ORLUXUS, Mısır Turizm Bakanlığı düzenlemelerine tabi, tam olarak kayıtlı ve lisanslı bir turizm şirketidir.',
    dataProtection: 'Gizliliğinize saygı duyuyor ve kişisel verilerinizi korumayı taahhüt ediyoruz. Bilgilerinizi rezervasyon işlemleri dışında üçüncü taraflarla paylaşmıyoruz.',
  },
  zh: {
    vision: '我们的愿景是以温暖的家庭精神，提供埃及最高水准的奢华旅游，让每一段旅程都成为难忘的故事。',
    goals: '我们致力于提供安全快捷的即时预订、组织卓越的高品质行程，并带来最大的舒适与安全。',
    sustainability: '我们承诺保护海洋环境，通过可持续就业支持当地社区，并践行绿色旅游标准。',
    staff: '我们的团队由专业导游和当地专家组成，均按照最高服务标准接受培训。',
    legalCompany: 'ORLUXUS 是一家完全注册并持牌的旅游公司，受埃及旅游部规章监管。',
    dataProtection: '我们尊重您的隐私并致力于保护您的个人数据。除处理预订外，我们不会与第三方分享您的信息。',
  },
  ja: {
    vision: '私たちのビジョンは、温かな家族の精神でエジプト最高水準のラグジュアリー観光を提供し、すべての旅を忘れがたい物語にすることです。',
    goals: '安全で即時の予約、卓越した高品質のツアーの企画、そして最大限の快適さと安全性の提供を目指しています。',
    sustainability: '海洋環境を守り、持続可能な雇用を通じて地域社会を支え、環境に配慮した観光の基準を実践することをお約束します。',
    staff: '私たちのチームは、最高水準のおもてなしを学んだプロのガイドと現地の専門家で構成されています。',
    legalCompany: 'ORLUXUS は、エジプト観光省の規則に従う、正式に登録・認可された旅行会社です。',
    dataProtection: '私たちはお客様のプライバシーを尊重し、個人データの保護に努めます。予約手続きの場合を除き、お客様の情報を第三者と共有することはありません。',
  },
};

// The long documents (visionEn, goalsEn, ... and the two contracts) are not
// translated here yet: they are paragraphs of marketing and legal prose that the
// owner has to approve. A locale that has an entry in LONG_TEXTS uses it; every
// other locale keeps the English document rather than a shortened version.
export const LONG_TEXTS = {
  // de: { vision: '…', goals: '…', … },
};

/**
 * The bundled text for one field in one locale, or null.
 * `long` asks for the full document, `short` for the one-sentence summary.
 */
export function bundledPolicyText(field, locale, kind = 'short') {
  if (!field || !locale) return null;
  const table = kind === 'long' ? LONG_TEXTS[locale] : SHORT_TEXTS[locale];
  if (!table) return null;
  const value = table[field];
  return typeof value === 'string' && value.trim() ? value : null;
}
