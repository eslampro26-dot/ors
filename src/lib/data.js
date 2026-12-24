// Cities and their service categories - core data for the platform
export const cities = [
  {
    id: "hurghada",
    nameAr: "الغردقة",
    nameEn: "Hurghada",
    slug: "hurghada",
    emoji: "🌊",
    image: "/egypt_bg.webp",
    descriptionAr: "تُعد الغردقة عاصمة الغوص والرحلات البحرية على ساحل البحر الأحمر، وهي وجهة سياحية عالمية لا مثيل لها بفضل شعابها المرجانية الخلابة ومياهها الفيروزية الصافية. تتميز بمنتجعاتها الفاخرة مثل سهل حشيش والجونة، وتُقدّم أفضل رحلات جزيرة الجفتون ورحلات مشاهدة الدلافين وسنوركل الشعاب المرجانية التي تبدأ من 20 يورو. للمغامرين، تتوفر رحلات سفاري رباعي الدفع وركوب الجمال في الصحراء. تضم الغردقة معالم ثقافية هامة كمسجد الميناء الكبير ومتحف الغردقة الأثري.",
    descriptionEn: "Hurghada is Egypt's premier Red Sea resort city and the top destination for snorkeling, scuba diving, and boat trips. Famous for its vibrant coral reefs, crystal-clear turquoise water, and world-class marine life, Hurghada offers the best day trips including Giftun Island excursions, dolphin watching cruises, and coral reef snorkeling starting from €20. Adventure seekers enjoy quad bike desert safaris and camel rides. Luxury resort areas like Sahl Hasheesh and El Gouna, alongside the historic Hurghada Museum, make it a complete holiday destination.",
    names: {
      en: "Hurghada",
      ar: "الغردقة",
      de: "Hurghada",
      fr: "Hourgada",
      es: "Hurgada",
      it: "Hurghada",
      ru: "Хургада",
      tr: "Hurgada",
      zh: "赫尔格达",
      ja: "ハルガダ"
    },
    descriptions: {
      en: "Hurghada is Egypt's premier Red Sea resort city and the top destination for snorkeling, scuba diving, and boat trips. Famous for its vibrant coral reefs, crystal-clear turquoise water, and world-class marine life, Hurghada offers the best day trips including Giftun Island excursions, dolphin watching cruises, and coral reef snorkeling starting from €20. Adventure seekers enjoy quad bike desert safaris and camel rides. Luxury resort areas like Sahl Hasheesh and El Gouna, alongside the historic Hurghada Museum, make it a complete holiday destination.",
      ar: "تُعد الغردقة عاصمة الغوص والرحلات البحرية على ساحل البحر الأحمر، وهي وجهة سياحية عالمية لا مثيل لها بفضل شعابها المرجانية الخلابة ومياهها الفيروزية الصافية. تتميز بمنتجعاتها الفاخرة مثل سهل حشيش والجونة، وتُقدّم أفضل رحلات جزيرة الجفتون ورحلات مشاهدة الدلافين وسنوركل الشعاب المرجانية التي تبدأ من 20 يورو. للمغامرين، تتوفر رحلات سفاري رباعي الدفع وركوب الجمال في الصحراء.",
      de: "Tauchhauptstadt - Unvergessliche Unterwasserabenteuer und sonnenverwöhnte Strände",
      fr: "Capitale de la plongée - Aventures sous-marines inoubliables et plages ensoleillées",
      es: "Capital del buceo: inolvidables aventuras submarinas y playas bañadas por el sol",
      it: "Capitale della subacquea - Avventure sottomarine indimenticabili e spiagge assolate",
      ru: "Столица дайвинга - незабываемые подводные приключения и солнечные пляжи",
      tr: "Dalışın Başkenti - Unutulmaz su altı maceraları ve güneşli plajlar",
      zh: "潜水之都 - 令人难忘的水下海洋冒险和阳光明媚的海滩",
      ja: "ダイビングの首都 - 忘れられない水中アドベンチャーと日差しが降り注ぐビーチ"
    },
    categories: [
      { id: "sea-trips", slots: 20 },
      { id: "desert-trips", slots: 20 },
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "cafes", slots: 20 },
      { id: "shopping", slots: 20 },
      { id: "transfers", slots: 20 },
      { id: "entertainment", slots: 20 },
    ],
  },
  {
    id: "marsa-alam",
    nameAr: "مرسى علم",
    nameEn: "Marsa Alam",
    slug: "marsa-alam",
    emoji: "🐬",
    image: "/tourism_bg_1781458159506.png",
    descriptionAr: "مرسى علم هي الجنة البحرية المخفية على ساحل البحر الأحمر، وجهة الغوص والسياحة البيئية الأولى في مصر. تشتهر عالمياً بأفضل مواقع السنوركل والغوص مثل شعب صمدي (بيت الدلافين) حيث يمكن السباحة مع الدلافين البرية، والفيستون الأسطوري للسلاحف البحرية النادرة وأبقار البحر. تقع بالقرب من محمية وادي الجمال الطبيعية، مما يجعلها وجهة مثالية لعشاق الطبيعة والمغامرة بعيداً عن الازدحام.",
    descriptionEn: "Marsa Alam is Egypt's best-kept secret for eco-tourism and world-class diving. Home to legendary dive sites including Samadai Reef — also known as the Dolphin House — where snorkelers swim alongside wild spinner dolphins, and Elphinstone Reef, rated among the top 10 dive sites in the world. Rare sea turtles and gentle dugongs make this a bucket-list destination. Located near Wadi El Gemal National Park, Marsa Alam offers pristine, uncrowded beaches and an authentic nature experience unlike anywhere else in Egypt.",
    names: {
      en: "Marsa Alam",
      ar: "مرسى علم",
      de: "Marsa Alam",
      fr: "Marsa Alam",
      es: "Marsa Alam",
      it: "Marsa Alam",
      ru: "Марса-Алам",
      tr: "Marsa Alam",
      zh: "马萨阿拉姆",
      ja: "マルサ・アラム"
    },
    descriptions: {
      en: "Marsa Alam is Egypt's best-kept secret for eco-tourism and world-class diving. Home to legendary dive sites including Samadai Reef — also known as the Dolphin House — where snorkelers swim alongside wild spinner dolphins, and Elphinstone Reef, rated among the top 10 dive sites in the world. Rare sea turtles and gentle dugongs make this a bucket-list destination. Located near Wadi El Gemal National Park, Marsa Alam offers pristine, uncrowded beaches and an authentic nature experience unlike anywhere else in Egypt.",
      ar: "مرسى علم هي الجنة البحرية المخفية على ساحل البحر الأحمر، وجهة الغوص والسياحة البيئية الأولى في مصر. تشتهر عالمياً بأفضل مواقع السنوركل والغوص مثل شعب صمدي (بيت الدلافين) حيث يمكن السباحة مع الدلافين البرية، والفيستون الأسطوري للسلاحف البحرية النادرة وأبقار البحر. تقع بالقرب من محمية وادي الجمال الطبيعية، مما يجعلها وجهة مثالية لعشاق الطبيعة والمغامرة بعيداً عن الازدحام.",
      de: "Verstecktes Paradies - Unberührte Strände, Schwimmen mit wilden Delfinen und reiche Korallenreservate",
      fr: "Paradis caché - Plages vierges, nage avec les dauphins sauvages et riches réserves de corail",
      es: "Paraíso escondido: playas vírgenes, nado con delfines salvajes y ricas reservas de coral",
      it: "Paradiso Nascosto - Spiagge incontaminate, nuotate con delfini selvatici e ricche riserve di corallo",
      ru: "Скрытый рай - нетронутые пляжи, плавание с дикими дельфинами и богатые коралловые заповедники",
      tr: "Gizli Cennet - El değmemiş plajlar, vahşi yunuslarla yüzme ve zengin mercan rezervleri",
      zh: "隐藏的天堂 - 原始的海滩、与野生海豚共泳以及丰富的珊瑚保护区",
      ja: "隠れた楽園 - 手つかずのビーチ、野生のイルカとの水泳、豊かなサンゴ保護区"
    },
    categories: [
      { id: "sea-trips", slots: 20 },
      { id: "desert-trips", slots: 20 },
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "transfers", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "cafes", slots: 20 },
      { id: "shopping", slots: 20 },
      { id: "entertainment", slots: 20 },
    ],
  },
  {
    id: "sharm-el-sheikh",
    nameAr: "شرم الشيخ",
    nameEn: "Sharm El Sheikh",
    slug: "sharm-el-sheikh",
    emoji: "🏖️",
    image: "/egypt_bg.webp",
    descriptionAr: "شرم الشيخ 'مدينة السلام' هي أشهر وجهة سياحية في مصر وواحدة من أفضل منتجعات البحر الأحمر في العالم. تُقدّم أفضل الرحلات البحرية لجزيرة تيران، وسنوركل محمية رأس محمد الوطنية بشعابها المرجانية النادرة، ورحلات الغواصة والقارب الزجاجي، فضلاً عن سفاري رباعي الدفع وعشاء بدوي في قلب الصحراء. تضم خليج نعمة النابض بالحياة ليلاً ونهاراً، وهي بوابة دير سانت كاترين التاريخي وجبل موسى المقدس.",
    descriptionEn: "Sharm El Sheikh, the 'City of Peace', is Egypt's most famous resort and one of the world's top diving and snorkeling destinations. Offering the best Red Sea experiences including Tiran Island day cruises, Ras Mohammed National Park snorkeling with its rare coral reefs, submarine trips, glass bottom boat tours, and thrilling quad bike desert safaris from €25. The vibrant Naama Bay comes alive every night, and Sharm is the gateway to St. Catherine's Monastery, Mount Sinai, and Dahab's legendary Blue Hole.",
    names: {
      en: "Sharm El Sheikh",
      ar: "شرم الشيخ",
      de: "Scharm El-Scheich",
      fr: "Charm el-Cheikh",
      es: "Sharm el-Sheij",
      it: "Sharm el-Sheikh",
      ru: "Шарм-эш-Шейх",
      tr: "Şarm El Şeyh",
      zh: "沙姆沙伊赫",
      ja: "シャルム・エル・シェイク"
    },
    descriptions: {
      en: "Sharm El Sheikh, the 'City of Peace', is Egypt's most famous resort and one of the world's top diving and snorkeling destinations. Offering the best Red Sea experiences including Tiran Island day cruises, Ras Mohammed National Park snorkeling with its rare coral reefs, submarine trips, glass bottom boat tours, and thrilling quad bike desert safaris from €25. The vibrant Naama Bay comes alive every night, and Sharm is the gateway to St. Catherine's Monastery, Mount Sinai, and Dahab's legendary Blue Hole.",
      ar: "شرم الشيخ 'مدينة السلام' هي أشهر وجهة سياحية في مصر وواحدة من أفضل منتجعات البحر الأحمر في العالم. تُقدّم أفضل الرحلات البحرية لجزيرة تيران، وسنوركل محمية رأس محمد الوطنية بشعابها المرجانية النادرة، ورحلات الغواصة والقارب الزجاجي، فضلاً عن سفاري رباعي الدفع وعشاء بدوي في قلب الصحراء.",
      de: "Juwel des Roten Meeres - Exquisite Korallenriffe, Tauchen und aufregende Wüstensafaris",
      fr: "Joyau de la mer Rouge - Récifs coralliens exquis, plongée et safaris passionnants dans le désert",
      es: "Joya del Mar Rojo: exquisitos arrecifes de coral, buceo y emocionante safaris por el desierto",
      it: "Gioiello del Mar Rosso - Splendide barriere coralline, immersioni ed emozionanti safari nel deserto",
      ru: "Жемчужина Красного моря - великолепные коралловые рифы, дайвинг и увлекательное сафари в пустыне",
      tr: "Kızıldeniz Mücevheri - Enfes mercan resifleri, dalış ve heyecan verici çöl safarileri",
      zh: "红海明珠 - 精美的珊瑚礁、潜水 and 令人兴奋的沙漠探险",
      ja: "红海の宝石 - 美しいサンゴ礁、ダイビング、そしてエキサイティングな砂漠サファリ"
    },
    categories: [
      { id: "sea-trips", slots: 20 },
      { id: "desert-trips", slots: 20 },
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "cafes", slots: 20 },
      { id: "shopping", slots: 20 },
      { id: "transfers", slots: 20 },
      { id: "entertainment", slots: 20 },
    ],
  },
  {
    id: "north-coast",
    nameAr: "الساحل الشمالي",
    nameEn: "North Coast",
    slug: "north-coast",
    emoji: "🏖️",
    image: "/tourism_bg_1781458159506.png",
    descriptionAr: "الساحل الشمالي المصري هو الوجهة الصيفية الأولى والأفضل في مصر، حيث تمتد شواطئه الساحرة على ساحل البحر الأبيض المتوسط بمياه فيروزية صافية ورمال بيضاء ناعمة تُضاهي جزر المالديف. يضم أرقى المنتجعات الفاخرة مثل مراسي وهاسيندا باي ومدينة العلمين الجديدة، التي تحتضن مسرحها الروماني الأثري وأبراجها الحديثة الشاهقة. يتميز الساحل بأجواء ترفيهية استثنائية ليلاً ونهاراً، مع قربه من مقبرة العلمين الحربية ومتحف العلمين العسكري ذي القيمة التاريخية العالية.",
    descriptionEn: "Egypt's North Coast is the ultimate summer destination on the Mediterranean Sea, offering stunning turquoise waters and powdery white sands that rival the Maldives. It is home to Egypt's most exclusive beach resorts including Marassi, Hacienda Bay, and Stella Di Mare, alongside the futuristic Al Alamein New City with its iconic towers and ancient Roman theatre. The region buzzes with world-class entertainment, beach clubs, and outdoor dining. History lovers can visit the El Alamein WWII Museum and the Allied War Cemetery, making it Egypt's perfect blend of luxury and heritage.",
    names: {
      en: "North Coast",
      ar: "الساحل الشمالي",
      de: "Nordküste",
      fr: "Côte Nord",
      es: "Costa Norte",
      it: "Costa Nord",
      ru: "Северное побережье",
      tr: "Kuzey Kıyısı",
      zh: "北海岸",
      ja: "北海岸"
    },
    descriptions: {
      en: "Egypt's North Coast is the ultimate summer destination on the Mediterranean Sea, offering stunning turquoise waters and powdery white sands that rival the Maldives. It is home to Egypt's most exclusive beach resorts including Marassi, Hacienda Bay, and Stella Di Mare, alongside the futuristic Al Alamein New City with its iconic towers and ancient Roman theatre. The region buzzes with world-class entertainment, beach clubs, and outdoor dining. History lovers can visit the El Alamein WWII Museum and the Allied War Cemetery, making it Egypt's perfect blend of luxury and heritage.",
      ar: "الساحل الشمالي المصري هو الوجهة الصيفية الأولى والأفضل في مصر، حيث تمتد شواطئه الساحرة على ساحل البحر الأبيض المتوسط بمياه فيروزية صافية ورمال بيضاء ناعمة تُضاهي جزر المالديف. يضم أرقى المنتجعات الفاخرة مثل مراسي وهاسيندا باي ومدينة العلمين الجديدة، التي تحتضن مسرحها الروماني الأثري وأبراجها الحديثة الشاهقة. يتميز الساحل بأجواء ترفيهية استثنائية ليلاً ونهاراً.",
      de: "Goldene Küste - Türkisfarbenes Wasser, schöne Sandstrände und erstklassige Unterhaltung",
      fr: "Côte d'Or - Eaux turquoise, belles beaches de sable et ambiance de divertissement haut de gamme",
      es: "Costa Dorada: aguas turquesas, hermosas playas de arena y ambiente de entretenimiento premium",
      it: "Costa d'Oro - Acque turchesi, splendide spiagge sabbiose e intrattenimento premium",
      ru: "Золотой берег - бирюзовая вода, песчаные пляжи и первоклассные развлечения",
      tr: "Altın Sahil - Turkuaz sular, güzel kumsallar ve birinci sınıf eğlence atmosferi",
      zh: "黄金海岸 - 碧绿的海水、美丽的沙滩和高档的娱乐氛围",
      ja: "黄金海岸 - ターコイズブルーの海、美しい砂浜、そしてプレミアムなエンターテインメント"
    },
    categories: [
      { id: "sea-trips", slots: 20 },
      { id: "desert-trips", slots: 20 },
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "cafes", slots: 20 },
      { id: "shopping", slots: 20 },
      { id: "transfers", slots: 20 },
      { id: "entertainment", slots: 20 },
    ],
  },
  {
    id: "cairo",
    nameAr: "القاهرة",
    nameEn: "Cairo",
    slug: "cairo",
    emoji: "🏛️",
    image: "/egypt_bg.webp",
    descriptionAr: "القاهرة مدينة الألف مينار، وفيها أهرامات الجيزة وأبو الهول والمتحف المصري الكبير وخان الخليلي وبرج القاهرة.",
    descriptionEn: "Cairo is where the pyramids, the Sphinx, the Grand Egyptian Museum and Khan el-Khalili sit inside one city. Day tours cover Giza, Saqqara, Memphis and the Egyptian Museum, and evening cruises run on the Nile. Cairo is also the start and end point for Luxor and Aswan packages.",
    names: { en: "Cairo", ar: "القاهرة" },
    descriptions: {
      en: "Cairo is where the pyramids, the Sphinx, the Grand Egyptian Museum and Khan el-Khalili sit inside one city. Day tours cover Giza, Saqqara, Memphis and the Egyptian Museum, and evening cruises run on the Nile.",
      ar: "القاهرة مدينة الألف مينار، وفيها أهرامات الجيزة وأبو الهول والمتحف المصري الكبير وخان الخليلي.",
    },
    categories: [
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "transfers", slots: 20 },
    ],
  },
  {
    id: "luxor",
    nameAr: "الأقصر",
    nameEn: "Luxor",
    slug: "luxor",
    emoji: "🛕",
    image: "/egypt_bg.webp",
    descriptionAr: "الأقصر متحف مفتوح: وادي الملوك ومعبد الكرنك ومعبد الأقصر والدير البحري، ورحلات البالون عند الفجر ورحلات النيل إلى أسوان.",
    descriptionEn: "Luxor is an open-air museum: the Valley of the Kings, Karnak and Luxor temples, and Hatshepsut's temple on the west bank. Sunrise balloon flights and Nile cruises to Aswan leave from here, and the city is the natural stop between Cairo and Aswan.",
    names: { en: "Luxor", ar: "الأقصر" },
    descriptions: {
      en: "Luxor is an open-air museum: the Valley of the Kings, Karnak and Luxor temples, and Hatshepsut's temple on the west bank. Sunrise balloon flights and Nile cruises to Aswan leave from here.",
      ar: "الأقصر متحف مفتوح: وادي الملوك ومعبد الكرنك ومعبد الأقصر ورحلات البالون ورحلات النيل إلى أسوان.",
    },
    categories: [
      { id: "city-tours", slots: 20 },
      { id: "internal-packages", slots: 20 },
      { id: "restaurants", slots: 20 },
      { id: "transfers", slots: 20 },
    ],
  },
];

export const internalPackages = [
  {
    id: "relaxation",
    // The section is Hotels in every language: the public menu, the city pages
    // and the admin panel all read this name. The stored id stays "relaxation"
    // so existing records keep working.
    names: {
      en: "Hotels", ar: "فنادق", de: "Hotels", fr: "Hôtels",
      es: "Hoteles", it: "Hotel", ru: "Отели", tr: "Oteller",
      zh: "酒店", ja: "ホテル"
    },
    descriptions: {
      en: "A curated set of relaxed, easy-going trips and days out across Egypt",
      ar: "حجز أفخم الفنادق والمنتجعات المصرية مع مختلف تصنيفات الغرف وتأكيد فوري",
      de: "Luxushotels und maßgeschneiderte Aufenthalte in ganz Ägypten",
      fr: "Réservations d'hôtels de luxe et séjours sur mesure en Égypte",
      es: "Reservas de hoteles de lujo y estancias a medida en Egipto",
      it: "Prenotazioni alberghiere di lusso e soggiorni su misura in Egitto",
      ru: "Бронирование роскошных отелей и курортов по всему Египту",
      tr: "Mısır genelinde lüks otel rezervasyonları ve özel konaklamalar",
      zh: "埃及全境奢华酒店预订与尊贵度假体验",
      ja: "エジプト全土の高級ホテル予約と贅沢な滞在プラン"
    },
    icon: "🏨", slots: 20
  },
  {
    id: "cultural",
    names: {
      en: "Cultural Packages", ar: "جولات سياحية ثقافية", de: "Kulturpakete", fr: "Formules Culturelles",
      es: "Paquetes Culturales", it: "Pacchetti Culturali", ru: "Культурные туры", tr: "Kültür Paketleri",
      zh: "文化之旅套餐", ja: "文化歴史パッケージ"
    },
    descriptions: {
      en: "", ar: "", de: "", fr: "",
      es: "", it: "", ru: "", tr: "",
      zh: "", ja: ""
    },
    icon: "🏺", slots: 20
  },
  {
    id: "relaxation-cultural",
    names: {
      en: "Relaxation & Cultural", ar: "باقات استرخاء وثقافة", de: "Entspannung & Kultur", fr: "Détente & Culture",
      es: "Relajación y Cultura", it: "Relax e Cultura", ru: "Отдых и культура", tr: "Dinlenme ve Kültür",
      zh: "休闲与文化融合套餐", ja: "リラックス & カルチャー"
    },
    descriptions: {
      en: "", ar: "", de: "", fr: "",
      es: "", it: "", ru: "", tr: "",
      zh: "", ja: ""
    },
    icon: "🌟", slots: 20
  },
  {
    id: "nile-cruise",
    names: {
      en: "Nile Cruise Packages", ar: "باقات كروز النيل الفاخرة", de: "Nilkreuzfahrt-Pakete", fr: "Formules Croisière sur le Nil",
      es: "Paquetes de Crucero por el Nilo", it: "Pacchetti Crociere sul Nilo", ru: "Круизы по Нилу", tr: "Nil Nehri Gemi Turları",
      zh: "尼罗河游轮度假套餐", ja: "ナイル川クルーズツアー"
    },
    descriptions: {
      en: "", ar: "", de: "", fr: "",
      es: "", it: "", ru: "", tr: "",
      zh: "", ja: ""
    },
    icon: "🛳️", slots: 20
  },
  {
    id: "beach",
    names: {
      en: "Diving Liveaboard", ar: "Diving Liveaboard (رحلات سفاري الغوص)", de: "Tauchsafari (Liveaboard)", fr: "Croisières Plongée (Liveaboard)",
      es: "Cruceros de Buceo (Liveaboard)", it: "Crociere Subacquee (Liveaboard)", ru: "Дайвинг-сафари (Liveaboard)", tr: "Dalış Safarisi (Liveaboard)",
      zh: "潜水船宿 (Liveaboard)", ja: "ダイビングクルーズ (Liveaboard)"
    },
    descriptions: {
      en: "Premium liveaboard diving safaris in the Red Sea, Brother Islands, Daedalus & Elphinstone",
      ar: "رحلات سفاري غوص ويخوت مجهزة لأشهر مواقع الغوص بالبحر الأحمر مع مدربين وإقامة كاملة",
      de: "Erstklassige Tauchsafaris im Roten Meer mit Vollpension",
      fr: "Croisières de plongée de luxe en Mer Rouge tout compris",
      es: "Cruceros de buceo y safaris marinos de lujo en el Mar Rojo",
      it: "Crociere subacquee e safari nel Mar Rosso con istruttori certificati",
      ru: "Премиальные сафари на яхтах по лучшим дайв-сайтам Красного моря",
      tr: "Kızıldeniz'in en iyi dalış noktalarında lüks canlı gemi turları",
      zh: "红海顶级潜水船宿与潜水探险之旅",
      ja: "紅海の最高峰ダイビングポイントを巡る豪華ダイビングクルーズ"
    },
    icon: "🤿", slots: 20
  },
  {
    id: "entertainment-pkg",
    names: {
      en: "Entertainment Packages", ar: "باقات فعاليات ترفيهية", de: "Unterhaltungspakete", fr: "Formules de Divertissement",
      es: "Paquetes de Entretenimiento", it: "Pacchetti Intrattenimento", ru: "Развлекательные туры", tr: "Eğlence Paketleri",
      zh: "娱乐观光套餐", ja: "エンターテイメントパック"
    },
    descriptions: {
      en: "", ar: "", de: "", fr: "",
      es: "", it: "", ru: "", tr: "",
      zh: "", ja: ""
    },
    icon: "🎉", slots: 20
  },
];

export const categoryTranslations = {
  "restaurants-cafes": {
    en: "Restaurants & Caf\u00e9s", ar: "\u0645\u0637\u0627\u0639\u0645 \u0648\u0645\u0642\u0627\u0647\u064a", de: "Restaurants & Caf\u00e9s", fr: "Restaurants & Caf\u00e9s",
    es: "Restaurantes y Cafeter\u00edas", it: "Ristoranti e Caff\u00e8", ru: "\u0420\u0435\u0441\u0442\u043e\u0440\u0430\u043d\u044b \u0438 \u043a\u0430\u0444\u0435", tr: "Restoranlar ve Kafeler",
    zh: "\u9910\u5385\u4e0e\u5496\u5561\u9986", ja: "\u30ec\u30b9\u30c8\u30e9\u30f3\u3068\u30ab\u30d5\u30a7"
  },
  "sea-trips": {
    en: "Sea Trips", ar: "رحلات بحرية", de: "Seekreuzfahrten", fr: "Croisières Maritimes",
    es: "Cruceros Marítimos", it: "Crociere in Barca", ru: "Морские круизы", tr: "Deniz Turları",
    zh: "海洋巡游", ja: "クルーズツアー"
  },
  "desert-trips": {
    en: "Desert Trips", ar: "سفاري الصحراء", de: "Wüstensafaris", fr: "Safaris Désert",
    es: "Safaris por el Desierto", it: "Safari nel Deserto", ru: "Сафари в пустыне", tr: "Çöl Safarileri",
    zh: "沙漠探险", ja: "砂漠サファリ"
  },
  "city-tours": {
    en: "City Tours", ar: "جولات المدينة", de: "Stadttouren", fr: "Visites de la Ville",
    es: "Tours por la Ciudad", it: "Tour della Città", ru: "Городские экскурсии", tr: "Şehir Turları",
    zh: "城市观光", ja: "市内観光ツアー"
  },
  "internal-packages": {
    en: "Internal Packages", ar: "باكدج داخلي متكامل", de: "Inlands-Pauschalreisen", fr: "Formules Internes",
    es: "Paquetes Internos", it: "Pacchetti Interni", ru: "Внутренние Пакеты", tr: "Dahili Paketler",
    zh: "国内套餐", ja: "国内パッケージ"
  },
  "restaurants": {
    en: "Restaurants", ar: "المطاعم", de: "Restaurants", fr: "Restaurants",
    es: "Restaurantes", it: "Ristoranti", ru: "Рестораны", tr: "Restoranlar",
    zh: "餐厅", ja: "レストラン"
  },
  "cafes": {
    en: "Cafes", ar: "كافيهات", de: "Cafés", fr: "Cafés",
    es: "Cafeterías", it: "Caffetterie", ru: "Кафе", tr: "Kafeler",
    zh: "咖啡馆", ja: "カフェ"
  },
  "shopping": {
    en: "Shopping", ar: "تسوق", de: "Shopping", fr: "Shopping",
    es: "Compras", it: "Shopping", ru: "Шопинг", tr: "Alışveriş",
    zh: "购物", ja: "ショッピング"
  },
  "transfers": {
    en: "Transfers", ar: "ترانسفير", de: "Transfers", fr: "Transferts",
    es: "Traslados", it: "Trasferimenti", ru: "Трансферы", tr: "Transferler",
    zh: "接送服务", ja: "送迎サービス"
  },
  "entertainment": {
    en: "Entertainment", ar: "ترفيه", de: "Unterhaltung", fr: "Divertissement",
    es: "Entretenimiento", it: "Intrattenimento", ru: "Развлечения", tr: "Eğlence",
    zh: "娱乐项目", ja: "エンターテイメント"
  },
  "packages": {
    en: "Packages", ar: "باقات سياحية", de: "Reisepakete", fr: "Formules",
    es: "Paquetes", it: "Pacchetti", ru: "Туристические пакеты", tr: "Paketler",
    zh: "度假套餐", ja: "パッケージ"
  }
};

export function getLocalizedCity(city, locale = 'en') {
  if (!city) return {};
  const names = city.names || {};
  const descs = city.descriptions || {};
  return {
    ...city,
    name: names[locale] || city.nameEn || city.nameAr,
    description: descs[locale] || city.descriptionEn || city.descriptionAr
  };
}

export function getLocalizedPackage(pkg, locale = 'en') {
  if (!pkg) return {};
  const names = pkg.names || {};
  const descs = pkg.descriptions || {};
  return {
    ...pkg,
    name: names[locale] || pkg.nameEn || pkg.nameAr,
    description: descs[locale] || pkg.descriptionEn || pkg.descriptionAr
  };
}

export function getCategoryName(categoryId, locale = 'en') {
  const cat = categoryTranslations[categoryId];
  return cat ? (cat[locale] || cat.en) : categoryId;
}

// Stats for homepage
export const platformStats = [
  { valueAr: "+500", labelAr: "رحلة متاحة", valueEn: "+500", labelEn: "Available Trips", icon: "🚤" },
  { valueAr: "+50", labelAr: "وجهة سياحية", valueEn: "+50", labelEn: "Destinations", icon: "📍" },
  { valueAr: "+10K", labelAr: "عميل سعيد", valueEn: "+10K", labelEn: "Happy Clients", icon: "😊" },
  { valueAr: "+200", labelAr: "وكيل نشط", valueEn: "+200", labelEn: "Active Agents", icon: "🤝" },
];

// Duration translation map for all 10 supported locales
const DURATION_TRANSLATIONS = {
  'Full Day':          { en: 'Full Day',     ar: 'يوم كامل',       de: 'Ganztag',         fr: 'Journée complète', es: 'Día completo',      it: 'Giornata intera',   ru: 'Полный день',        tr: 'Tam Gün',        zh: '全天',      ja: '終日' },
  'Half Day':          { en: 'Half Day',     ar: 'نصف يوم',        de: 'Halbtag',         fr: 'Demi-journée',     es: 'Medio día',         it: 'Mezza giornata',    ru: 'Полдня',             tr: 'Yarım Gün',      zh: '半天',      ja: '半日' },
  'Evening':           { en: 'Evening',      ar: 'مسائي',          de: 'Abends',          fr: 'En soirée',        es: 'Tarde/noche',       it: 'Serata',            ru: 'Вечер',              tr: 'Akşam',          zh: '傍晚',      ja: '夜' },
  '3 Hours':           { en: '3 Hours',      ar: '3 ساعات',        de: '3 Stunden',       fr: '3 heures',         es: '3 horas',           it: '3 ore',             ru: '3 часа',             tr: '3 Saat',         zh: '3小时',     ja: '3時間' },
  '2 Hours':           { en: '2 Hours',      ar: '2 ساعتان',       de: '2 Stunden',       fr: '2 heures',         es: '2 horas',           it: '2 ore',             ru: '2 часа',             tr: '2 Saat',         zh: '2小时',     ja: '2時間' },
  '4 Hours':           { en: '4 Hours',      ar: '4 ساعات',        de: '4 Stunden',       fr: '4 heures',         es: '4 horas',           it: '4 ore',             ru: '4 часа',             tr: '4 Saat',         zh: '4小时',     ja: '4時間' },
  '1-2 Hours':         { en: '1-2 Hours',    ar: '1-2 ساعة',       de: '1-2 Stunden',     fr: '1-2 heures',       es: '1-2 horas',         it: '1-2 ore',           ru: '1-2 часа',           tr: '1-2 Saat',       zh: '1-2小时',   ja: '1〜2時間' },
  '1.5 Hours':         { en: '1.5 Hours',    ar: 'ساعة ونصف',      de: '1,5 Stunden',     fr: '1h30',             es: '1,5 horas',         it: '1,5 ore',           ru: '1,5 часа',           tr: '1,5 Saat',       zh: '1.5小时',   ja: '1時間半' },
  '2 Hours':           { en: '2 Hours',      ar: 'ساعتان',         de: '2 Stunden',       fr: '2 heures',         es: '2 horas',           it: '2 ore',             ru: '2 часа',             tr: '2 Saat',         zh: '2小时',     ja: '2時間' },
  '3 Nights / 4 Days': { en: '3 Nights / 4 Days', ar: '3 ليالي / 4 أيام', de: '3 Nächte / 4 Tage', fr: '3 nuits / 4 jours', es: '3 noches / 4 días', it: '3 notti / 4 giorni', ru: '3 ночи / 4 дня', tr: '3 Gece / 4 Gün', zh: '3晚/4天', ja: '3泊4日' },
  '5 Days':            { en: '5 Days',       ar: '5 أيام',         de: '5 Tage',          fr: '5 jours',          es: '5 días',            it: '5 giorni',          ru: '5 дней',             tr: '5 Gün',          zh: '5天',       ja: '5日間' },
  '7 Days':            { en: '7 Days',       ar: '7 أيام',         de: '7 Tage',          fr: '7 jours',          es: '7 días',            it: '7 giorni',          ru: '7 дней',             tr: '7 Gün',          zh: '7天',       ja: '7日間' },
  '10 Days':           { en: '10 Days',      ar: '10 أيام',        de: '10 Tage',         fr: '10 jours',         es: '10 días',           it: '10 giorni',         ru: '10 дней',            tr: '10 Gün',         zh: '10天',      ja: '10日間' },
};

/**
 * Translate a trip duration string to the target locale.
 * Falls back to durationAr/durationEn fields, then raw duration.
 */
export function translateDuration(trip, locale = 'en') {
  const loc = (locale || 'en').toLowerCase();
  
  // 1. Check direct locale field on trip object (e.g. trip.durationDe, trip.durationFr)
  const capLocale = loc.charAt(0).toUpperCase() + loc.slice(1);
  if (trip[`duration${capLocale}`]) return trip[`duration${capLocale}`];
  if (loc === 'ar' && trip.durationAr) return trip.durationAr;
  if (loc === 'en' && trip.durationEn) return trip.durationEn;

  const raw = (trip.duration || trip.durationEn || trip.durationAr || '').trim();
  if (!raw) return '';

  // 2. Direct dictionary lookup by key
  if (DURATION_TRANSLATIONS[raw] && DURATION_TRANSLATIONS[raw][loc]) {
    return DURATION_TRANSLATIONS[raw][loc];
  }

  // 3. Search dictionary across all language values (ar, en, de, fr, es, it, ru, tr, zh, ja)
  const rawLower = raw.toLowerCase();
  for (const entry of Object.values(DURATION_TRANSLATIONS)) {
    for (const val of Object.values(entry)) {
      if (typeof val === 'string' && val.trim().toLowerCase() === rawLower) {
        return entry[loc] || entry.en;
      }
    }
  }

  // 4. Smart pattern matching for dynamic numbers (e.g., "3 ساعات", "6 Hours", "2 أيام", "10 days")
  const numMatch = raw.match(/\d+/);
  if (numMatch) {
    const num = numMatch[0];
    const isHour = /ساع|hour|std|stunde|heure|hora|ora|часи|часа|saat|小时|時間/i.test(raw);
    const isDay = /يوم|أيام|day|tag|jour|día|giorno|дней|дня|gün|天|日/i.test(raw);

    if (isHour) {
      const hourUnits = {
        en: `${num} Hours`, ar: `${num} ساعات`, de: `${num} Stunden`, fr: `${num} heures`,
        es: `${num} horas`, it: `${num} ore`, ru: `${num} часа`, tr: `${num} Saat`,
        zh: `${num}小时`, ja: `${num}時間`
      };
      return hourUnits[loc] || hourUnits.en;
    } else if (isDay) {
      const dayUnits = {
        en: `${num} Days`, ar: `${num} أيام`, de: `${num} Tage`, fr: `${num} jours`,
        es: `${num} días`, it: `${num} giorni`, ru: `${num} дней`, tr: `${num} Gün`,
        zh: `${num}天`, ja: `${num}日間`
      };
      return dayUnits[loc] || dayUnits.en;
    }
  }

  // 5. Fallback: return raw
  return raw;
}

// Values that sit in a record's Duration field without being a duration. The
// transfer services were seeded with "Service available", which is not a
// duration the operator wrote, so the page must not print it as one.
const DURATION_PLACEHOLDERS = new Set([
  'service available', 'available', 'service', 'n/a', 'na', 'tbd',
  'none', '-', '—', '–', 'null', 'undefined',
]);

/**
 * The duration to print, or an empty string when the record has none.
 *
 * A stored placeholder is treated as empty: the operator's own duration is
 * shown as written (translated), and nothing is shown in its place.
 */
export function displayDuration(trip, locale = 'en') {
  const value = String(translateDuration(trip, locale) || '').trim();
  if (!value) return '';
  if (DURATION_PLACEHOLDERS.has(value.toLowerCase())) return '';
  return value;
}

// Generates 3 tiers for a given trip

// Per-person price lists are stored as arrays of numbers; anything else in the
// field is ignored rather than turned into a price.
const cleanPriceList = (list) => (Array.isArray(list) ? list : [])
  .map((value) => Number(value))
  .filter((n) => Number.isFinite(n) && n >= 0);

export function getTripTiers(trip) {
  // No invented price: a record with no stored price has no price, so the page
  // shows nothing instead of a made-up number (this used to fall back to 30).
  const basePrice = Number(trip.price) || Number(trip.economyPrice) || 0;
  
  // Check if 3-tier pricing is explicitly enabled for this trip
  const hasBusiness = Number(trip.businessPrice) > 0;
  const hasVip = Number(trip.vipPrice) > 0;
  const hasCustomTiers = trip.enableTiers !== undefined
    ? (trip.enableTiers === true && (hasBusiness || hasVip))
    : !!(trip.economyPrice && (hasBusiness || hasVip));

  const standardTier = {
    id: "economy",
    names: {
      en: "Standard", ar: "الأساسي", de: "Standard", fr: "Standard",
      es: "Estándar", it: "Standard", ru: "Стандарт", tr: "Standart",
      zh: "标准", ja: "標準"
    },
    price: hasCustomTiers ? (Number(trip.economyPrice) || basePrice) : basePrice,
    // Persons 3, 4, 5... in this category, each at its own price.
    extraPersonPrices: cleanPriceList(trip.economyExtraPersonPrices),
    childPrice: hasCustomTiers ? (Number(trip.economyChildPrice) || Number(trip.childPrice) || 0) : (Number(trip.childPrice) || 0),
    childPrice2: hasCustomTiers
      ? (trip.economyChildPrice2 !== null && trip.economyChildPrice2 !== undefined ? Number(trip.economyChildPrice2) : (trip.childPrice2 !== null && trip.childPrice2 !== undefined ? Number(trip.childPrice2) : null))
      : (trip.childPrice2 !== null && trip.childPrice2 !== undefined ? Number(trip.childPrice2) : null),
    infantPrice: hasCustomTiers ? (Number(trip.economyInfantPrice) || Number(trip.infantPrice) || 0) : (Number(trip.infantPrice) || 0),
    additionalPersonPrice: hasCustomTiers ? (Number(trip.economyAdditionalPersonPrice) || Number(trip.additionalPersonPrice) || 0) : (Number(trip.additionalPersonPrice) || 0),
    descriptions: {
      en: (trip.tripDescriptionEn || trip.economyDesc || trip.descriptionEn || trip.tripDescription || trip.description)?.trim()?.split(/\r?\n/)[0]?.trim() || "Standard group excursion with basic entry and guidance.",
      ar: (trip.tripDescriptionAr || trip.economyDesc || trip.description || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "جولة قياسية شاملة الخدمة والإرشاد.",
      de: (trip.tripDescriptionDe || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Standard-Gruppenausflug mit Führung.",
      fr: (trip.tripDescriptionFr || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Excursion standard avec guidage.",
      es: (trip.tripDescriptionEs || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Excursión estándar con guía.",
      it: (trip.tripDescriptionIt || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Escursione standard con guida.",
      ru: (trip.tripDescriptionRu || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Стандартная экскурсия с гидом.",
      tr: (trip.tripDescriptionTr || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "Rehberlik içeren standart gezi.",
      zh: (trip.tripDescriptionZh || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "标准游览包含导游。",
      ja: (trip.tripDescriptionJa || trip.tripDescriptionEn || trip.economyDesc || trip.tripDescription)?.trim()?.split(/\r?\n/)[0]?.trim() || "標準的なガイド付きツアー。"
    },
    richDesc: trip.economyDesc || trip.tripDescriptionEn || trip.tripDescription || null
  };

  if (!hasCustomTiers) {
    return [standardTier];
  }

  const tiersList = [standardTier];
  if (hasBusiness) {
    tiersList.push({
      id: "business",
      names: {
        en: "Business Class", ar: "درجة رجال الأعمال", de: "Business-Klasse", fr: "Classe Affaires",
        es: "Clase Ejecutiva", it: "Classe Business", ru: "Бизнес-класс", tr: "İş Sınıfı",
        zh: "公务舱", ja: "ビジネスクラス"
      },
      price: Number(trip.businessPrice),
      extraPersonPrices: cleanPriceList(trip.businessExtraPersonPrices),
      childPrice: Number(trip.businessChildPrice) || Number(trip.childPrice) || 0,
      childPrice2: trip.businessChildPrice2 !== null && trip.businessChildPrice2 !== undefined ? Number(trip.businessChildPrice2) : (trip.childPrice2 !== null && trip.childPrice2 !== undefined ? Number(trip.childPrice2) : null),
      infantPrice: Number(trip.businessInfantPrice) || Number(trip.infantPrice) || 0,
      additionalPersonPrice: Number(trip.businessAdditionalPersonPrice) || Number(trip.additionalPersonPrice) || 0,
      descriptions: {
        en: trip.businessDesc?.trim()?.split(/\r?\n/)[0]?.trim() || "Upgraded amenities, premium lunch, and priority access.",
        ar: trip.businessDesc?.trim()?.split(/\r?\n/)[0]?.trim() || "مرافق مطورة، وجبة غداء ممتازة، ودخول سريع ذو أولوية.",
        de: (trip.businessDescDe || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Verbesserter Komfort, erstklassiges Mittagessen und bevorzugter Einlass.",
        fr: (trip.businessDescFr || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Prestations améliorées, déjeuner de qualité et accès prioritaire.",
        es: (trip.businessDescEs || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Servicios mejorados, almuerzo premium y acceso prioritario.",
        it: (trip.businessDescIt || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Servizi avanzati, pranzo premium e accesso prioritario.",
        ru: (trip.businessDescRu || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Улучшенные удобства, премиум-обед и приоритетный доступ.",
        tr: (trip.businessDescTr || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Yükseltilmiş olanaklar, premium öğle yemeği ve öncelikli erişim.",
        zh: (trip.businessDescZh || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "升级服务、高端午餐和优先入场通道。",
        ja: (trip.businessDescJa || trip.businessDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "アップグレードされたアメニティ、プレミアムランチ、優先入場。"
      },
      richDesc: trip.businessDesc || null
    });
  }
  if (hasVip) {
    tiersList.push({
      id: "vip",
      names: {
        en: "VIP Premium", ar: "VIP فاخرة", de: "VIP-Klasse", fr: "Classe VIP",
        es: "Clase VIP", it: "Classe VIP", ru: "VIP Премиум", tr: "VIP Sınıfı",
        zh: "VIP 豪华舱", ja: "VIPクラス"
      },
      price: Number(trip.vipPrice),
      extraPersonPrices: cleanPriceList(trip.vipExtraPersonPrices),
      childPrice: Number(trip.vipChildPrice) || Number(trip.childPrice) || 0,
      childPrice2: trip.vipChildPrice2 !== null && trip.vipChildPrice2 !== undefined ? Number(trip.vipChildPrice2) : (trip.childPrice2 !== null && trip.childPrice2 !== undefined ? Number(trip.childPrice2) : null),
      infantPrice: Number(trip.vipInfantPrice) || Number(trip.infantPrice) || 0,
      additionalPersonPrice: Number(trip.vipAdditionalPersonPrice) || Number(trip.additionalPersonPrice) || 0,
      descriptions: {
        en: trip.vipDesc?.trim()?.split(/\r?\n/)[0]?.trim() || "Luxury private transfers, dedicated private guide, and elite amenities.",
        ar: trip.vipDesc?.trim()?.split(/\r?\n/)[0]?.trim() || "انتقالات خاصة فاخرة، مرشد خاص مخصص، ومرافق النخبة الراقية.",
        de: (trip.vipDescDe || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Luxuriöse Privattransfers, eigener Reiseleiter und exklusive Annehmlichkeiten.",
        fr: (trip.vipDescFr || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Transferts privés de luxe, guide privé dédié et prestations d'élite.",
        es: (trip.vipDescEs || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Traslados privados de lujo, guía privado exclusivo y comodidades de élite.",
        it: (trip.vipDescIt || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Trasferimenti privati di lusso, guida privata dedicata e servizi d'élite.",
        ru: (trip.vipDescRu || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Роскошные индивидуальные трансферы, персональный гид и эксклюзивные услуги.",
        tr: (trip.vipDescTr || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "Lüks özel transferler, size özel rehber ve seçkin olanaklar.",
        zh: (trip.vipDescZh || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "豪华私人接送、专属私人导游及顶级贵宾礼遇。",
        ja: (trip.vipDescJa || trip.vipDesc)?.trim()?.split(/\r?\n/)[0]?.trim() || "豪華なプライベート送迎、専属ガイド、一流のアメニティ。"
      },
      richDesc: trip.vipDesc || null
    });
  }
  return tiersList;
}

// Agent tier configuration
export const tierConfig = {
  bronze: { nameAr: "برونزي", nameEn: "Bronze", color: "#cd7f32", icon: "🥉", commission: 10 },
  silver: {
    nameAr: "فضي", nameEn: "Silver", color: "#95a5a6", icon: "🥈", commission: 15,
    criteria: {
      annualSalesEur: 96000,
      annualTransactions: 1920,
      activeSilverPartners: { min: 5, max: 10 },
    },
  },
  gold: {
    nameAr: "ذهبي", nameEn: "Gold", color: "#f39c12", icon: "🥇", commission: 20,
    criteria: {
      annualSalesEur: 250000,
      annualTransactions: 5000,
    },
  },
  platinum: {
    nameAr: "بلاتيني", nameEn: "Platinum", color: "#3498db", icon: "💎", commission: 25,
    criteria: {
      annualSalesEur: 500000,
      annualTransactions: 10000,
    },
  },
};
