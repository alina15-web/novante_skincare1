import type { Language, LocalizedText } from '../types/store';

export const LANGUAGES: Array<{ code: Language; label: string; htmlLang: string }> = [
  { code: 'ru', label: 'RU', htmlLang: 'ru' },
  { code: 'kg', label: 'KG', htmlLang: 'ky' },
  { code: 'en', label: 'EN', htmlLang: 'en' },
  { code: 'ko', label: 'KO', htmlLang: 'ko' },
];

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((l) => l.code === value);
}

/** Localized data field in the given language, falling back to Russian. */
export function loc(text: Partial<LocalizedText> | null | undefined, lang: Language): string {
  return text?.[lang] || text?.ru || '';
}

/** Picks an inline UI string; en/ko fall back to ru when omitted. */
export function tr<T>(lang: Language, variants: { ru: T; kg: T; en?: T; ko?: T }): T {
  return variants[lang] ?? variants.ru;
}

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
  en: {
    brandTagline: 'Mindful skincare!',
    navHome: 'Home',
    navCatalog: 'Catalog',
    navBrands: 'Brands',
    navLuxury: 'Luxury Collection',
    navStores: 'Our stores',
    navInstagram: 'Instagram',
    navKorean: 'Korean cosmetics',
    navVitamins: 'Vitamins',
    navMasks: 'Masks',
    navFavorites: 'Favorites',
    navAdmin: 'Admin panel',
    heroTitle: 'Beauty begins with mindful care',
    heroSubtitle: 'Discover the world of professional cosmetics and personalized skincare',
    heroCtaCatalog: 'Go to catalog',
    heroCtaAi: 'Find my routine with AI',
    aiFloatingLabel: 'Find my routine with AI',
    aiGreeting:
      "Hello! Welcome to NOVANTÉ 💚 I'm your personal beauty consultant. I'll help you choose cosmetics and skincare that suit you",
    aiTitle: 'NOVANTÉ AI BEAUTY ASSISTANT',
    aiPlaceholder: 'Describe your skin type or skincare goal...',
    aiSend: 'Send',
    aiThinking: 'Finding recommendations...',
    sectionPopular: 'Popular products',
    sectionNew: 'New arrivals',
    sectionBestsellers: 'Bestsellers',
    sectionBrands: 'Boutique brands',
    sectionDirections: 'Skincare categories',
    sectionLuxuryTitle: 'LUXURY BEAUTY COLLECTION',
    sectionLuxurySubtitle: 'An exclusive collection of high-performance skincare from the NOVANTÉ catalog',
    sectionStores: 'Our stores in Bishkek',
    sectionInstagram: 'NOVANTÉ ON INSTAGRAM',
    viewAllCatalog: 'Full catalog',
    viewCategory: 'View category',
    addToCart: 'Add to cart',
    addedToCart: 'Added to cart',
    details: 'Details',
    buyWhatsapp: 'Buy via WhatsApp',
    inStock: 'In stock',
    outOfStock: 'Out of stock',
    ingredientsTitle: 'Ingredients',
    ingredientsNotProvided:
      'The full ingredient list (INCI) is printed on the package and available from our boutique consultants.',
    howToUseTitle: 'How to use',
    reviewsTitle: 'Customer reviews',
    writeReview: 'Write a review',
    submitReview: 'Submit review',
    reviewSubmitted: 'Thank you! Your review has been sent for moderation.',
    searchPlaceholder: 'Search by name, brand or SKU...',
    filterAllCategories: 'All categories',
    filterAllBrands: 'All brands',
    filterInStock: 'In stock only',
    sortPopular: 'Most popular',
    sortPriceAsc: 'Price: low to high',
    sortPriceDesc: 'Price: high to low',
    sortNewest: 'Newest first',
    noProductsFound: 'No products match your search.',
    resetFilters: 'Reset filters',
    cartTitle: 'Shopping cart',
    cartEmpty: 'Your cart is empty.',
    cartContinue: 'Go to catalog',
    subtotal: 'Subtotal',
    discount: 'Discount',
    deliveryFee: 'Delivery in Bishkek',
    freeLabel: 'Free',
    total: 'Total',
    promoPlaceholder: 'Promo code (e.g. NOVANTE10)',
    applyPromo: 'Apply',
    promoApplied: 'Promo code applied',
    promoInvalid: 'Promo code not found or the order total is too low',
    pickupLabel: 'Pick up at a boutique',
    deliveryLabel: 'Delivery in Bishkek',
    selectBranch: 'Choose a boutique',
    deliveryAddressPlaceholder: 'Street, building, apartment, landmark',
    namePlaceholder: 'Your name',
    phonePlaceholder: 'Phone (+996 ...)',
    commentPlaceholder: 'Order comment (preferred time)',
    placeOrder: 'Place order',
    orderViaWhatsapp: 'Order via WhatsApp',
    orderSuccessTitle: 'Order received',
    orderSuccessDesc: 'We have saved your order. Our consultant will contact you shortly.',
    followInstagram: 'Follow on Instagram',
    openInstagramProfile: 'Open profile',
    instagramEmptyHint:
      'Follow our official profile @novante.skincare for new arrivals, reviews and skincare tips.',
    buildRoute: 'Get directions',
    storeHoursLabel: 'Opening hours',
    writeWhatsapp: 'Message on WhatsApp',
    contactManagerWhatsapp: 'Contact a manager on WhatsApp',
    selectBranchForDelivery: 'Boutique that prepares and ships the order',
    favoritesEmpty: 'You have no favorites yet.',
    allRightsReserved: 'All rights reserved.',
  },
  ko: {
    brandTagline: '의식 있는 스킨케어!',
    navHome: '홈',
    navCatalog: '카탈로그',
    navBrands: '브랜드',
    navLuxury: 'Luxury Collection',
    navStores: '매장 안내',
    navInstagram: 'Instagram',
    navKorean: '한국 화장품',
    navVitamins: '비타민',
    navMasks: '마스크',
    navFavorites: '찜 목록',
    navAdmin: '관리자 페이지',
    heroTitle: '아름다움은 의식 있는 관리에서 시작됩니다',
    heroSubtitle: '전문 화장품과 맞춤형 스킨케어의 세계를 만나보세요',
    heroCtaCatalog: '카탈로그 보기',
    heroCtaAi: 'AI로 맞춤 케어 찾기',
    aiFloatingLabel: 'AI로 맞춤 케어 찾기',
    aiGreeting:
      '안녕하세요! NOVANTÉ에 오신 것을 환영합니다 💚 저는 고객님의 뷰티 컨설턴트입니다. 피부에 맞는 화장품과 스킨케어를 골라 드릴게요',
    aiTitle: 'NOVANTÉ AI BEAUTY ASSISTANT',
    aiPlaceholder: '피부 타입이나 고민을 알려 주세요...',
    aiSend: '보내기',
    aiThinking: '추천 제품을 찾고 있습니다...',
    sectionPopular: '인기 상품',
    sectionNew: '신상품',
    sectionBestsellers: '베스트셀러',
    sectionBrands: '부티크 브랜드',
    sectionDirections: '스킨케어 카테고리',
    sectionLuxuryTitle: 'LUXURY BEAUTY COLLECTION',
    sectionLuxurySubtitle: 'NOVANTÉ 카탈로그의 고기능 프리미엄 스킨케어 컬렉션',
    sectionStores: '비슈케크 매장',
    sectionInstagram: 'NOVANTÉ 인스타그램',
    viewAllCatalog: '전체 카탈로그',
    viewCategory: '카테고리 보기',
    addToCart: '장바구니 담기',
    addedToCart: '장바구니에 담았습니다',
    details: '자세히 보기',
    buyWhatsapp: 'WhatsApp으로 구매',
    inStock: '재고 있음',
    outOfStock: '품절',
    ingredientsTitle: '전성분',
    ingredientsNotProvided: '전성분(INCI)은 제품 패키지에 표기되어 있으며 매장 컨설턴트에게 문의하실 수 있습니다.',
    howToUseTitle: '사용 방법',
    reviewsTitle: '고객 리뷰',
    writeReview: '리뷰 작성',
    submitReview: '리뷰 등록',
    reviewSubmitted: '감사합니다! 리뷰가 검토 후 게시됩니다.',
    searchPlaceholder: '제품명, 브랜드 또는 품번으로 검색...',
    filterAllCategories: '전체 카테고리',
    filterAllBrands: '전체 브랜드',
    filterInStock: '재고 있는 상품만',
    sortPopular: '인기순',
    sortPriceAsc: '낮은 가격순',
    sortPriceDesc: '높은 가격순',
    sortNewest: '최신순',
    noProductsFound: '검색 결과가 없습니다.',
    resetFilters: '필터 초기화',
    cartTitle: '장바구니',
    cartEmpty: '장바구니가 비어 있습니다.',
    cartContinue: '카탈로그 보기',
    subtotal: '상품 금액',
    discount: '할인',
    deliveryFee: '비슈케크 배송비',
    freeLabel: '무료',
    total: '합계',
    promoPlaceholder: '프로모션 코드 (예: NOVANTE10)',
    applyPromo: '적용',
    promoApplied: '프로모션 코드가 적용되었습니다',
    promoInvalid: '유효하지 않은 코드이거나 최소 주문 금액에 미달합니다',
    pickupLabel: '매장 픽업',
    deliveryLabel: '비슈케크 배송',
    selectBranch: '매장을 선택하세요',
    deliveryAddressPlaceholder: '도로명, 건물, 호수, 랜드마크',
    namePlaceholder: '이름',
    phonePlaceholder: '전화번호 (+996 ...)',
    commentPlaceholder: '주문 메모 (희망 시간 등)',
    placeOrder: '주문하기',
    orderViaWhatsapp: 'WhatsApp으로 주문',
    orderSuccessTitle: '주문이 접수되었습니다',
    orderSuccessDesc: '주문이 저장되었습니다. 곧 컨설턴트가 연락드리겠습니다.',
    followInstagram: '인스타그램 팔로우',
    openInstagramProfile: '프로필 보기',
    instagramEmptyHint: '공식 계정 @novante.skincare에서 신상품, 리뷰, 스킨케어 팁을 확인하세요.',
    buildRoute: '길찾기',
    storeHoursLabel: '영업시간',
    writeWhatsapp: 'WhatsApp 문의',
    contactManagerWhatsapp: 'WhatsApp으로 매니저와 상담',
    selectBranchForDelivery: '주문을 준비·발송할 매장',
    favoritesEmpty: '찜한 상품이 없습니다.',
    allRightsReserved: 'All rights reserved.',
  },
};

export function t(lang: Language): Translations {
  return dict[lang];
}
