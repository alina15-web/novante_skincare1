import type { Language } from '../types/store';

export interface Translations {
  brandTagline: string;
  navHome: string;
  navCatalog: string;
  navBrands: string;
  navLuxury: string;
  navStores: string;
  navInstagram: string;
  navKorean: string;
  navVitamins: string;
  navMasks: string;
  navFavorites: string;
  navAdmin: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaCatalog: string;
  heroCtaAi: string;
  aiFloatingLabel: string;
  aiGreeting: string;
  aiTitle: string;
  aiPlaceholder: string;
  aiSend: string;
  aiThinking: string;
  sectionPopular: string;
  sectionNew: string;
  sectionBestsellers: string;
  sectionBrands: string;
  sectionDirections: string;
  sectionLuxuryTitle: string;
  sectionLuxurySubtitle: string;
  sectionStores: string;
  sectionInstagram: string;
  viewAllCatalog: string;
  viewCategory: string;
  addToCart: string;
  addedToCart: string;
  details: string;
  buyWhatsapp: string;
  inStock: string;
  outOfStock: string;
  ingredientsTitle: string;
  ingredientsNotProvided: string;
  howToUseTitle: string;
  reviewsTitle: string;
  writeReview: string;
  submitReview: string;
  reviewSubmitted: string;
  searchPlaceholder: string;
  filterAllCategories: string;
  filterAllBrands: string;
  filterInStock: string;
  sortPopular: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  sortNewest: string;
  noProductsFound: string;
  resetFilters: string;
  cartTitle: string;
  cartEmpty: string;
  cartContinue: string;
  subtotal: string;
  discount: string;
  deliveryFee: string;
  freeLabel: string;
  total: string;
  promoPlaceholder: string;
  applyPromo: string;
  promoApplied: string;
  promoInvalid: string;
  pickupLabel: string;
  deliveryLabel: string;
  selectBranch: string;
  deliveryAddressPlaceholder: string;
  namePlaceholder: string;
  phonePlaceholder: string;
  commentPlaceholder: string;
  placeOrder: string;
  orderViaWhatsapp: string;
  orderSuccessTitle: string;
  orderSuccessDesc: string;
  followInstagram: string;
  openInstagramProfile: string;
  instagramEmptyHint: string;
  buildRoute: string;
  storeHoursLabel: string;
  writeWhatsapp: string;
  contactManagerWhatsapp: string;
  selectBranchForDelivery: string;
  favoritesEmpty: string;
  allRightsReserved: string;
}

const dict: Record<Language, Translations> = {
  ru: {
    brandTagline: 'Осознанный уход за кожей!',
    navHome: 'Главная',
    navCatalog: 'Каталог',
    navBrands: 'Бренды',
    navLuxury: 'Luxury Collection',
    navStores: 'Наши магазины',
    navInstagram: 'Instagram',
    navKorean: 'Корейская косметика',
    navVitamins: 'Витамины',
    navMasks: 'Маски',
    navFavorites: 'Избранное',
    navAdmin: 'Админ-панель',
    heroTitle: 'Красота начинается с осознанного ухода',
    heroSubtitle: 'Откройте мир профессиональной косметики и индивидуального ухода',
    heroCtaCatalog: 'Перейти в каталог',
    heroCtaAi: 'Подобрать уход с AI',
    aiFloatingLabel: 'Подобрать уход с AI',
    aiGreeting:
      'Здравствуйте! Добро пожаловать в NOVANTÉ 💚 Я ваш персональный beauty-консультант. Помогу подобрать косметику и средства для ухода',
    aiTitle: 'NOVANTÉ AI BEAUTY ASSISTANT',
    aiPlaceholder: 'Опишите ваш тип кожи или задачу ухода...',
    aiSend: 'Отправить',
    aiThinking: 'Подбираю рекомендации...',
    sectionPopular: 'Популярные товары',
    sectionNew: 'Новинки',
    sectionBestsellers: 'Бестселлеры',
    sectionBrands: 'Бренды бутика',
    sectionDirections: 'Направления ухода',
    sectionLuxuryTitle: 'LUXURY BEAUTY COLLECTION',
    sectionLuxurySubtitle:
      'Эксклюзивная коллекция высокоэффективного ухода из каталога NOVANTÉ',
    sectionStores: 'Наши магазины в Бишкеке',
    sectionInstagram: 'NOVANTÉ В INSTAGRAM',
    viewAllCatalog: 'Весь каталог',
    viewCategory: 'Смотреть раздел',
    addToCart: 'Добавить в корзину',
    addedToCart: 'Добавлено в корзину',
    details: 'Подробнее',
    buyWhatsapp: 'Купить через WhatsApp',
    inStock: 'В наличии',
    outOfStock: 'Нет в наличии',
    ingredientsTitle: 'Состав',
    ingredientsNotProvided:
      'Подробный состав (INCI) указан на упаковке и уточняется у консультанта в бутике.',
    howToUseTitle: 'Способ применения',
    reviewsTitle: 'Отзывы покупателей',
    writeReview: 'Оставить отзыв',
    submitReview: 'Отправить отзыв',
    reviewSubmitted: 'Спасибо! Отзыв отправлен на модерацию.',
    searchPlaceholder: 'Поиск по названию, бренду или артикулу...',
    filterAllCategories: 'Все категории',
    filterAllBrands: 'Все бренды',
    filterInStock: 'Только в наличии',
    sortPopular: 'По популярности',
    sortPriceAsc: 'Сначала дешевле',
    sortPriceDesc: 'Сначала дороже',
    sortNewest: 'Сначала новинки',
    noProductsFound: 'По вашему запросу товары не найдены.',
    resetFilters: 'Сбросить фильтры',
    cartTitle: 'Корзина заказа',
    cartEmpty: 'Ваша корзина пока пуста.',
    cartContinue: 'Перейти в каталог',
    subtotal: 'Подытог',
    discount: 'Скидка',
    deliveryFee: 'Доставка по Бишкеку',
    freeLabel: 'Бесплатно',
    total: 'Итого',
    promoPlaceholder: 'Промокод (например, NOVANTE10)',
    applyPromo: 'Применить',
    promoApplied: 'Промокод применён',
    promoInvalid: 'Промокод не найден или не выполнены условия суммы',
    pickupLabel: 'Самовывоз из бутика',
    deliveryLabel: 'Доставка по Бишкеку',
    selectBranch: 'Выберите филиал',
    deliveryAddressPlaceholder: 'Улица, дом, квартира, ориентир',
    namePlaceholder: 'Ваше имя',
    phonePlaceholder: 'Телефон (+996 ...)',
    commentPlaceholder: 'Комментарий к заказу (пожелания по времени)',
    placeOrder: 'Оформить заказ',
    orderViaWhatsapp: 'Оформить через WhatsApp',
    orderSuccessTitle: 'Заказ принят',
    orderSuccessDesc: 'Мы сохранили вашу заявку. Наш консультант свяжется с вами в ближайшее время.',
    followInstagram: 'Подписаться в Instagram',
    openInstagramProfile: 'Перейти в профиль',
    instagramEmptyHint:
      'Следите за новинками, обзорами и советами по уходу в нашем официальном профиле @novante.skincare.',
    buildRoute: 'Построить маршрут',
    storeHoursLabel: 'График работы',
    writeWhatsapp: 'Написать в WhatsApp',
    contactManagerWhatsapp: 'Связаться с менеджером в WhatsApp',
    selectBranchForDelivery: 'Филиал для сборки и отправки заказа',
    favoritesEmpty: 'В избранном пока нет товаров.',
    allRightsReserved: 'Все права защищены.',
  },
  kg: {
    brandTagline: 'Териге аң-сезимдүү кам көрүү!',
    navHome: 'Башкы бет',
    navCatalog: 'Каталог',
    navBrands: 'Бренддер',
    navLuxury: 'Luxury Collection',
    navStores: 'Биздин дүкөндөр',
    navInstagram: 'Instagram',
    navKorean: 'Корей косметикасы',
    navVitamins: 'Витаминдер',
    navMasks: 'Маскалар',
    navFavorites: 'Тандалгандар',
    navAdmin: 'Админ-панель',
    heroTitle: 'Сулуулук аң-сезимдүү кам көрүүдөн башталат',
    heroSubtitle: 'Профессионалдык косметика жана жеке кам көрүү дүйнөсүн ачыңыз',
    heroCtaCatalog: 'Каталогго өтүү',
    heroCtaAi: 'AI менен кам көрүү тандоо',
    aiFloatingLabel: 'AI менен тандоо',
    aiGreeting:
      'Саламатсызбы! NOVANTÉ дүкөнүнө кош келиңиз 💚 Мен сиздин жеке beauty-консультантыңызмын. Териңизге ылайыктуу косметика жана кам көрүү каражаттарын тандоого жардам берем.',
    aiTitle: 'NOVANTÉ AI BEAUTY ASSISTANT',
    aiPlaceholder: 'Териңиздин түрүн же сурооңузду жазыңыз...',
    aiSend: 'Жөнөтүү',
    aiThinking: 'Сунуштарды тандап жатам...',
    sectionPopular: 'Популярдуу товарлар',
    sectionNew: 'Жаңы келгендер',
    sectionBestsellers: 'Бестселлерлер',
    sectionBrands: 'Бутиктин бренддери',
    sectionDirections: 'Кам көрүү багыттары',
    sectionLuxuryTitle: 'LUXURY BEAUTY COLLECTION',
    sectionLuxurySubtitle: 'NOVANTÉ каталогундагы эксклюзивдүү премиум кам көрүү коллекциясы',
    sectionStores: 'Бишкектеги дүкөндөрүбүз',
    sectionInstagram: 'NOVANTÉ INSTAGRAM БАРАКЧАСЫНДА',
    viewAllCatalog: 'Толук каталог',
    viewCategory: 'Бөлүмдү көрүү',
    addToCart: 'Себетке кошуу',
    addedToCart: 'Себетке кошулду',
    details: 'Кененирээк',
    buyWhatsapp: 'WhatsApp аркылуу алуу',
    inStock: 'Бар',
    outOfStock: 'Түгөндү',
    ingredientsTitle: 'Курамы',
    ingredientsNotProvided:
      'Толук курамы (INCI) таңгакта көрсөтүлгөн жана бутиктеги консультанттан такталат.',
    howToUseTitle: 'Колдонуу ыкмасы',
    reviewsTitle: 'Кардарлардын пикирлери',
    writeReview: 'Пикир калтыруу',
    submitReview: 'Пикир жөнөтүү',
    reviewSubmitted: 'Рахмат! Пикириңиз текшерүүгө жөнөтүлдү.',
    searchPlaceholder: 'Аталышы, бренди же артикулу боюнча издөө...',
    filterAllCategories: 'Бардык категориялар',
    filterAllBrands: 'Бардык бренддер',
    filterInStock: 'Бар товарлар гана',
    sortPopular: 'Популярдуулук боюнча',
    sortPriceAsc: 'Адегенде арзандары',
    sortPriceDesc: 'Адегенде кымбаттары',
    sortNewest: 'Адегенде жаңылары',
    noProductsFound: 'Сиздин сурооңуз боюнча товар табылган жок.',
    resetFilters: 'Чыпкаларды тазалоо',
    cartTitle: 'Буйрутма себети',
    cartEmpty: 'Себетиңиз азырынча бош.',
    cartContinue: 'Каталогго өтүү',
    subtotal: 'Жалпы баасы',
    discount: 'Арзандатуу',
    deliveryFee: 'Бишкек боюнча жеткирүү',
    freeLabel: 'Акысыз',
    total: 'Бардыгы',
    promoPlaceholder: 'Промокод (мисалы, NOVANTE10)',
    applyPromo: 'Колдонуу',
    promoApplied: 'Промокод колдонулду',
    promoInvalid: 'Промокод табылган жок же суммасы жетишсиз',
    pickupLabel: 'Дүкөндөн алып кетүү',
    deliveryLabel: 'Бишкек боюнча жеткирүү',
    selectBranch: 'Филиалды тандаңыз',
    deliveryAddressPlaceholder: 'Көчө, үй, батир, ориентир',
    namePlaceholder: 'Аты-жөнүңүз',
    phonePlaceholder: 'Телефон (+996 ...)',
    commentPlaceholder: 'Буйрутмага комментарий',
    placeOrder: 'Буйрутма берүү',
    orderViaWhatsapp: 'WhatsApp аркылуу буйрутма берүү',
    orderSuccessTitle: 'Буйрутма кабыл алынды',
    orderSuccessDesc: 'Өтүнмөңүз сакталды. Консультантыбыз сиз менен жакын арада байланышат.',
    followInstagram: 'Instagram баракчасына жазылуу',
    openInstagramProfile: 'Профилге өтүү',
    instagramEmptyHint:
      'Жаңы товарлар, серептер жана кам көрүү кеңештери үчүн расмий @novante.skincare баракчабызга жазылыңыз.',
    buildRoute: 'Маршрут түзүү',
    storeHoursLabel: 'Иштөө убактысы',
    writeWhatsapp: 'WhatsApp аркылуу жазуу',
    contactManagerWhatsapp: 'WhatsApp аркылуу менеджер менен байланышуу',
    selectBranchForDelivery: 'Буйрутма даярдоочу филиал',
    favoritesEmpty: 'Тандалгандар тизмеси азырынча бош.',
    allRightsReserved: 'Бардык укуктар корголгон.',
  },
};

export function t(lang: Language): Translations {
  return dict[lang];
}
