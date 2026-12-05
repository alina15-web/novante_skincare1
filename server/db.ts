import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Client, InStatement } from '@libsql/client';
import type {
  Banner,
  Brand,
  Category,
  InstagramPost,
  Order,
  Product,
  PromoCode,
  Review,
  SiteSettings,
  StoreBranch,
} from '../src/types/store';

export interface StoreDatabase {
  brands: Brand[];
  categories: Category[];
  products: Product[];
  branches: StoreBranch[];
  banners: Banner[];
  instagramPosts: InstagramPost[];
  reviews: Review[];
  promoCodes: PromoCode[];
  orders: Order[];
  settings: SiteSettings;
  adminAuth: {
    passwordHash: string | null;
  };
}

export interface StoredMediaFile {
  filename: string;
  mimeType: string;
  data: Buffer;
  sizeBytes: number;
  createdAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'store.json');
const SQLITE_DB_FILE = path.join(DATA_DIR, 'novante.db');

// Remote libSQL / Turso database when TURSO_DATABASE_URL is set (required on Vercel,
// whose filesystem is ephemeral); otherwise the local SQLite file in data/.
// Read lazily: this module is imported before server.ts runs dotenv.config().
const remoteDbUrl = (): string => process.env.TURSO_DATABASE_URL?.trim() || '';
const isRemoteDb = (): boolean => remoteDbUrl().length > 0;

const IMG_HERO = '/src/assets/images/hero_novante_editorial_1796293317515.jpg';
const IMG_VERANUM = '/src/assets/images/product_veranum_serum_1796293318243.jpg';
const IMG_ORDICOSY = '/src/assets/images/product_ordicosy_cream_1796293317514.jpg';
const IMG_MODOOBAREUN = '/src/assets/images/product_modoobareun_mask_1796293318949.jpg';
const IMG_VITAMINS = '/src/assets/images/product_korean_vitamins_1796293319564.jpg';
const IMG_BOUTIQUE = '/src/assets/images/boutique_novante_interior_1796293320437.jpg';

function createInitialDatabase(): StoreDatabase {
  return {
    brands: [
      {
        id: 'brand-veranum',
        slug: 'veranum',
        name: 'VERANUM',
        origin: 'Республика Корея',
        description: {
          ru: 'Профессиональная дерматологическая линия ухода с высококонцентрированными пептидами и комплексами для восстановления барьера кожи.',
          kg: 'Теринин коргоочу тосмосун калыбына келтирүүчү жогорку концентрациядагы пептиддер менен профессионалдык кам көрүү линиясы.',
        },
        isFeatured: true,
      },
      {
        id: 'brand-ordicosy',
        slug: 'ordicosy',
        name: 'ORDICOSY',
        origin: 'Республика Корея',
        description: {
          ru: 'Инновационные антивозрастные и осветляющие формулы для глубокого увлажнения, упругости и сияния кожи.',
          kg: 'Терини терең нымдандыруу, серпилгичтик жана жаркыроо үчүн инновациялык формулалар.',
        },
        isFeatured: true,
      },
      {
        id: 'brand-modoobareun',
        slug: 'modoobareun',
        name: 'MODOOBAREUN',
        origin: 'Республика Корея',
        description: {
          ru: 'Философия чистого, сбалансированного корейского ухода: деликатное очищение, тканевые маски, уход за телом, волосами и нутрицевтики.',
          kg: 'Таза жана тең салмактуу корей кам көрүү философиясы: жумшак тазалоо, маскалар, дене, чач жана витаминдер.',
        },
        isFeatured: true,
      },
    ],
    categories: [
      {
        id: 'cat-1',
        slug: 'veranum',
        name: { ru: 'VERANUM', kg: 'VERANUM' },
        description: {
          ru: 'Профессиональная линия VERANUM',
          kg: 'VERANUM профессионалдык линиясы',
        },
        sortOrder: 1,
      },
      {
        id: 'cat-2',
        slug: 'ordicosy',
        name: { ru: 'ORDICOSY', kg: 'ORDICOSY' },
        description: {
          ru: 'Премиальный уход ORDICOSY',
          kg: 'ORDICOSY премиум кам көрүүсү',
        },
        sortOrder: 2,
      },
      {
        id: 'cat-3',
        slug: 'modoobareun',
        name: { ru: 'MODOOBAREUN', kg: 'MODOOBAREUN' },
        description: {
          ru: 'Сбалансированный уход MODOOBAREUN',
          kg: 'MODOOBAREUN тең салмактуу кам көрүүсү',
        },
        sortOrder: 3,
      },
      {
        id: 'cat-4',
        slug: 'korean-cosmetics',
        name: { ru: 'Корейская косметика', kg: 'Корей косметикасы' },
        description: {
          ru: 'Оригинальная косметика из Южной Кореи',
          kg: 'Түштүк Кореядан оригиналдуу косметика',
        },
        sortOrder: 4,
      },
      {
        id: 'cat-5',
        slug: 'korean-vitamins',
        name: { ru: 'Корейские витамины', kg: 'Корей витаминдери' },
        description: {
          ru: 'Комплексы для красоты кожи, волос и жизненного тонуса',
          kg: 'Тери, чач жана сулуулук үчүн корей витамин комплекстери',
        },
        sortOrder: 5,
      },
      {
        id: 'cat-6',
        slug: 'face-masks',
        name: { ru: 'Маски для лица', kg: 'Бет маскалары' },
        description: {
          ru: 'Тканевые, гидрогелевые и восстанавливающие маски',
          kg: 'Кездеме, гидрогель жана калыбына келтирүүчү маскалар',
        },
        sortOrder: 6,
      },
      {
        id: 'cat-7',
        slug: 'face-care',
        name: { ru: 'Уход за лицом', kg: 'Бетке кам көрүү' },
        description: {
          ru: 'Сыворотки, кремы, тонеры и очищение',
          kg: 'Сывороткалар, кремдер, тонерлер жана тазалоо',
        },
        sortOrder: 7,
      },
      {
        id: 'cat-8',
        slug: 'body-care',
        name: { ru: 'Уход за телом', kg: 'Денеге кам көрүү' },
        description: {
          ru: 'Питательные лосьоны, масла и деликатные очищающие средства',
          kg: 'Азыктандыруучу лосьондор, майлар жана жумшак каражаттар',
        },
        sortOrder: 8,
      },
      {
        id: 'cat-9',
        slug: 'hair-care',
        name: { ru: 'Уход за волосами', kg: 'Чачка кам көрүү' },
        description: {
          ru: 'Профессиональные шампуни, эссенции и уход за кожей головы',
          kg: 'Профессионалдык шампундар, эссенциялар жана баш терисине кам көрүү',
        },
        sortOrder: 9,
      },
      {
        id: 'cat-10',
        slug: 'luxury-cosmetics',
        name: { ru: 'Премиальная косметика', kg: 'Премиум косметика' },
        description: {
          ru: 'Эксклюзивная коллекция Luxury Beauty',
          kg: 'Эксклюзивдүү Luxury Beauty коллекциясы',
        },
        sortOrder: 10,
      },
      {
        id: 'cat-11',
        slug: 'bestsellers',
        name: { ru: 'Бестселлеры', kg: 'Бестселлерлер' },
        description: {
          ru: 'Выбор покупателей NOVANTÉ',
          kg: 'NOVANTÉ кардарларынын тандоосу',
        },
        sortOrder: 11,
      },
      {
        id: 'cat-12',
        slug: 'new-arrivals',
        name: { ru: 'Новинки', kg: 'Жаңы келгендер' },
        description: {
          ru: 'Свежие поступления в бутиках Бишкека',
          kg: 'Бишкектеги бутиктерге жаңы келген каражаттар',
        },
        sortOrder: 12,
      },
    ],
    products: [
      {
        id: 'prod-veranum-ampoule',
        slug: 'veranum-emerald-barrier-ampoule',
        sku: 'NV-VR-101',
        name: {
          ru: 'VERANUM Восстанавливающая ампульная сыворотка',
          kg: 'VERANUM Калыбына келтирүүчү ампула сывороткасы',
        },
        brandSlug: 'veranum',
        brandName: 'VERANUM',
        categorySlugs: ['veranum', 'korean-cosmetics', 'face-care', 'luxury-cosmetics', 'bestsellers'],
        priceKgs: 5400,
        volume: '50 ml',
        imageUrl: IMG_VERANUM,
        description: {
          ru: 'Концентрированная профессиональная сыворотка для укрепления защитного барьера, глубокого увлажнения и ровного тона кожи.',
          kg: 'Теринин коргоочу тосмосун бекемдөө, терең нымдандыруу жана өңүн тегиздөө үчүн концентраттык профессионалдык сыворотка.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Нанесите 2–3 капли на очищенную кожу лица после тонера утром и вечером мягкими похлопывающими движениями.',
          kg: 'Эртең менен жана кечинде тонерден кийин тазаланган бетке 2–3 тамчы жумшак сүйкөңүз.',
        },
        stock: 12,
        isLuxury: true,
        isBestseller: true,
        isNew: false,
        skinTypes: ['dry', 'sensitive', 'normal', 'combination'],
        concerns: ['barrier', 'dehydration', 'dullness'],
        createdAt: '2026-10-15T10:00:00.000Z',
      },
      {
        id: 'prod-ordicosy-cream',
        slug: 'ordicosy-gold-firming-cream',
        sku: 'NV-OR-201',
        name: {
          ru: 'ORDICOSY Укрепляющий крем для сияния кожи',
          kg: 'ORDICOSY Терини бекемдөөчү жана жаркыраткан крем',
        },
        brandSlug: 'ordicosy',
        brandName: 'ORDICOSY',
        categorySlugs: ['ordicosy', 'korean-cosmetics', 'face-care', 'luxury-cosmetics', 'bestsellers'],
        priceKgs: 6800,
        volume: '50 ml',
        imageUrl: IMG_ORDICOSY,
        description: {
          ru: 'Шелковистый премиальный крем для повышения плотности кожи, комфорта в течение всего дня и деликатного лифтинг-ухода.',
          kg: 'Теринин тыгыздыгын жогорулатуу жана күн бою жумшактык берүүчү премиум крем.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Используйте как завершающий этап вечернего или утреннего ухода. Распределите небольшое количество по массажным линиям.',
          kg: 'Эртең мененки же кечки кам көрүүнүн акыркы баскычы катары массаж сызыктары боюнча сүйкөңүз.',
        },
        stock: 8,
        isLuxury: true,
        isBestseller: true,
        isNew: true,
        skinTypes: ['dry', 'normal', 'mature'],
        concerns: ['firmness', 'dryness', 'fine-lines'],
        createdAt: '2026-11-20T10:00:00.000Z',
      },
      {
        id: 'prod-modoobareun-mask',
        slug: 'modoobareun-silk-camellia-mask',
        sku: 'NV-MB-301',
        name: {
          ru: 'MODOOBAREUN Успокаивающая шёлковая маска для лица',
          kg: 'MODOOBAREUN Тынчтандыруучу жибек бет маскасы',
        },
        brandSlug: 'modoobareun',
        brandName: 'MODOOBAREUN',
        categorySlugs: ['modoobareun', 'korean-cosmetics', 'face-masks', 'face-care', 'bestsellers'],
        priceKgs: 1450,
        volume: '5 × 25 ml',
        imageUrl: IMG_MODOOBAREUN,
        description: {
          ru: 'Ультратонкая тканевая маска, пропитанная увлажняющей эссенцией для мгновенного снятия покраснений и ощущения свежести.',
          kg: 'Кызарууну тез басып, сергектик тартуулоочу нымдандыруучу эссенцияга сиңирилген жука кездеме маска.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Наложите маску на очищенное лицо на 15–20 минут. Остатки эссенции распределите по коже до полного впитывания.',
          kg: 'Тазаланган бетке 15–20 мүнөткө коюңуз. Калган эссенцияны териге акырын сиңириңиз.',
        },
        stock: 24,
        isLuxury: false,
        isBestseller: true,
        isNew: false,
        skinTypes: ['all', 'sensitive', 'oily', 'combination'],
        concerns: ['redness', 'dehydration'],
        createdAt: '2026-10-22T10:00:00.000Z',
      },
      {
        id: 'prod-korean-vitamins-collagen',
        slug: 'modoobareun-inner-glow-vitamins',
        sku: 'NV-VT-401',
        name: {
          ru: 'MODOOBAREUN Корейский комплекс витаминов для красоты кожи',
          kg: 'MODOOBAREUN Теринин сулуулугу үчүн корей витамин комплекси',
        },
        brandSlug: 'modoobareun',
        brandName: 'MODOOBAREUN',
        categorySlugs: ['modoobareun', 'korean-vitamins', 'new-arrivals'],
        priceKgs: 3900,
        volume: '30 порций',
        imageUrl: IMG_VITAMINS,
        description: {
          ru: 'Ежедневная нутрицевтическая поддержка из Кореи для сияния кожи, прочности волос и красоты изнутри.',
          kg: 'Теринин жаркыроосу, чачтын бекемдиги жана ичтен сулуулук үчүн Кореядан күнүмдүк витамин комплекси.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Принимайте согласно инструкции на упаковке один раз в день после приёма пищи, запивая водой.',
          kg: 'Күнүнө бир жолу тамактан кийин суу менен ичиңиз (таңгактагы нускамага ылайык).',
        },
        stock: 15,
        isLuxury: false,
        isBestseller: false,
        isNew: true,
        skinTypes: ['all'],
        concerns: ['glow', 'wellness'],
        createdAt: '2026-11-28T10:00:00.000Z',
      },
      {
        id: 'prod-veranum-toner',
        slug: 'veranum-botanical-balance-essence',
        sku: 'NV-VR-102',
        name: {
          ru: 'VERANUM Балансирующая эссенция-тонер',
          kg: 'VERANUM Тең салмактоочу эссенция-тонер',
        },
        brandSlug: 'veranum',
        brandName: 'VERANUM',
        categorySlugs: ['veranum', 'korean-cosmetics', 'face-care', 'new-arrivals'],
        priceKgs: 3600,
        volume: '150 ml',
        imageUrl: IMG_HERO,
        description: {
          ru: 'Мягко восстанавливает оптимальный pH-баланс после умывания и подготавливает кожу к нанесению активной сыворотки.',
          kg: 'Жуунгандан кийин теринин pH-балансын калыбына келтирип, активдүү сывороткага даярдайт.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Нанесите ладонями или ватным диском на чистую кожу лица сразу после умывания.',
          kg: 'Жуунгандан кийин дароо таза бетке алакан же кебез диск менен сүйкөңүз.',
        },
        stock: 14,
        isLuxury: false,
        isBestseller: false,
        isNew: true,
        skinTypes: ['oily', 'combination', 'normal', 'sensitive'],
        concerns: ['pores', 'balance'],
        createdAt: '2026-11-25T10:00:00.000Z',
      },
      {
        id: 'prod-ordicosy-eye-elixir',
        slug: 'ordicosy-luxury-eye-concentrate',
        sku: 'NV-OR-202',
        name: {
          ru: 'ORDICOSY Концентрат премиум-класса для зоны вокруг глаз',
          kg: 'ORDICOSY Көз айланасы үчүн премиум концентрат',
        },
        brandSlug: 'ordicosy',
        brandName: 'ORDICOSY',
        categorySlugs: ['ordicosy', 'korean-cosmetics', 'face-care', 'luxury-cosmetics'],
        priceKgs: 5900,
        volume: '30 ml',
        imageUrl: IMG_ORDICOSY,
        description: {
          ru: 'Деликатный концентрат для уменьшения следов усталости, смягчения мимических линий и глубокого питания нежной кожи вокруг глаз.',
          kg: 'Чарчоонун издерин азайтуу, майда сызыктарды жумшартуу жана көз айланасын терең азыктандыруу үчүн концентрат.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Наносите безымянным пальцем по орбитальной косточке утром и вечером лёгкими постукивающими движениями.',
          kg: 'Эртең менен жана кечинде көз айланасына аты жок манжа менен жеңил сүйкөңүз.',
        },
        stock: 6,
        isLuxury: true,
        isBestseller: false,
        isNew: false,
        skinTypes: ['dry', 'normal', 'mature'],
        concerns: ['eye-care', 'fine-lines'],
        createdAt: '2026-10-18T10:00:00.000Z',
      },
      {
        id: 'prod-modoobareun-body',
        slug: 'modoobareun-velvet-body-lotion',
        sku: 'NV-MB-302',
        name: {
          ru: 'MODOOBAREUN Бархатный восстанавливающий лосьон для тела',
          kg: 'MODOOBAREUN Дене үчүн баркыт лосьону',
        },
        brandSlug: 'modoobareun',
        brandName: 'MODOOBAREUN',
        categorySlugs: ['modoobareun', 'korean-cosmetics', 'body-care'],
        priceKgs: 2850,
        volume: '300 ml',
        imageUrl: IMG_MODOOBAREUN,
        description: {
          ru: 'Лёгкая питательная эмульсия для тела, которая быстро впитывается без липкости и дарит коже шелковистую гладкость.',
          kg: 'Жабышпай тез сиңүүчү, дене терисине жибектей жумшактык тартуулоочу жеңил эмульсия.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Наносите на чистую кожу тела после душа мягкими массирующими движениями.',
          kg: 'Душтан кийин таза дене терисине жумшак массаж кыймылдары менен сүйкөңүз.',
        },
        stock: 11,
        isLuxury: false,
        isBestseller: false,
        isNew: false,
        skinTypes: ['all', 'dry'],
        concerns: ['dryness', 'body-smoothness'],
        createdAt: '2026-10-12T10:00:00.000Z',
      },
      {
        id: 'prod-veranum-hair',
        slug: 'veranum-scalp-hair-ritual-elixir',
        sku: 'NV-VR-103',
        name: {
          ru: 'VERANUM Восстанавливающий эликсир для волос и кожи головы',
          kg: 'VERANUM Чач жана баш териси үчүн калыбына келтирүүчү эликсир',
        },
        brandSlug: 'veranum',
        brandName: 'VERANUM',
        categorySlugs: ['veranum', 'korean-cosmetics', 'hair-care', 'luxury-cosmetics'],
        priceKgs: 4600,
        volume: '100 ml',
        imageUrl: IMG_VERANUM,
        description: {
          ru: 'Профессиональный несмываемый эликсир для укрепления корней, блеска и защиты длины волос от сухости.',
          kg: 'Чачтын тамырын бекемдөө, жылтырактык берүү жана кургактыктан коргоо үчүн профессионалдык эликсир.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Распределите 1–2 нажатия по влажным волосам перед сушкой или на сухие кончики для сияния.',
          kg: 'Кургатуудан мурун нымдуу чачка же кургак учтарына 1–2 тамчы сүйкөңүз.',
        },
        stock: 9,
        isLuxury: true,
        isBestseller: false,
        isNew: true,
        skinTypes: ['all'],
        concerns: ['hair-strength', 'shine'],
        createdAt: '2026-11-29T10:00:00.000Z',
      },
      {
        id: 'prod-ordicosy-overnight-mask',
        slug: 'ordicosy-gold-sleeping-mask',
        sku: 'NV-OR-203',
        name: {
          ru: 'ORDICOSY Ночная обновляющая маска для лица',
          kg: 'ORDICOSY Бет үчүн түнкү жаңыртуучу маска',
        },
        brandSlug: 'ordicosy',
        brandName: 'ORDICOSY',
        categorySlugs: ['ordicosy', 'korean-cosmetics', 'face-masks', 'luxury-cosmetics', 'new-arrivals'],
        priceKgs: 4950,
        volume: '75 ml',
        imageUrl: IMG_HERO,
        description: {
          ru: 'Роскошная ночная маска для интенсивного восстановления кожи во время сна и утреннего эффекта отдохнувшего лица.',
          kg: 'Уйку учурунда терини терең калыбына келтирип, эртең менен сергек көрүнүш берүүчү түнкү маска.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Нанесите плотным слоем за 20 минут до сна 2–3 раза в неделю вместо ночного крема.',
          kg: 'Жумасына 2–3 жолу уктаардан 20 мүнөт мурун түнкү кремдин ордуна сүйкөңүз.',
        },
        stock: 7,
        isLuxury: true,
        isBestseller: true,
        isNew: true,
        skinTypes: ['dry', 'normal', 'combination'],
        concerns: ['overnight-repair', 'radiance'],
        createdAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'prod-modoobareun-vitamin-c',
        slug: 'modoobareun-daily-vitality-vitamins',
        sku: 'NV-VT-402',
        name: {
          ru: 'MODOOBAREUN Корейские витамины для иммунитета и тонуса',
          kg: 'MODOOBAREUN Иммунитет жана тонус үчүн корей витаминдери',
        },
        brandSlug: 'modoobareun',
        brandName: 'MODOOBAREUN',
        categorySlugs: ['modoobareun', 'korean-vitamins', 'bestsellers'],
        priceKgs: 3200,
        volume: '60 капсул',
        imageUrl: IMG_VITAMINS,
        description: {
          ru: 'Сбалансированная формула корейских витаминов для ежедневной энергии, защиты от усталости и поддержки здоровья кожи.',
          kg: 'Күнүмдүк энергия, чарчоодон коргоо жана теринин саламаттыгын колдоо үчүн корей витамин формуласы.',
        },
        ingredients: '',
        howToUse: {
          ru: 'Принимайте 1–2 капсулы в первой половине дня после еды, запивая стаканом воды.',
          kg: 'Күндүн биринчи жарымында тамактан кийин 1–2 капсула суу менен ичиңиз.',
        },
      stock: 19,
      isLuxury: false,
      isBestseller: true,
      isNew: false,
      skinTypes: ['all'],
      concerns: ['immunity', 'antioxidant'],
      createdAt: '2026-11-05T10:00:00.000Z',
    },
  ].map((p) => ({
    ...p,
    isPublished: true,
    isSample: true,
  })),
    branches: [
      {
        id: 'branch-1',
        name: { ru: 'Филиал №1 — ТЦ «Евразия»', kg: '№1 филиал — «Евразия» СБ' },
        mallOrLandmark: { ru: '', kg: '' },
        streetAddress: { ru: 'ТЦ «Евразия», 1 этаж', kg: '«Евразия» СБ, 1-кабат' },
        houseNumber: 'бутик 103',
        houseNumberVerified: true,
        city: { ru: 'Бишкек, Кыргызстан', kg: 'Бишкек, Кыргызстан' },
        hours: {
          ru: 'Ежедневно с 10:00 до 21:00',
          kg: 'Күн сайын саат 10:00дөн 21:00гө чейин',
        },
        mapSearchQuery: 'ТЦ Евразия, Бишкек, Кыргызстан',
        imageUrl: IMG_BOUTIQUE,
      },
      {
        id: 'branch-2',
        name: {
          ru: 'Филиал №2 — ул. Юнусалиева, 171/2',
          kg: '№2 филиал — Юнусалиев көч., 171/2',
        },
        mallOrLandmark: { ru: '', kg: '' },
        streetAddress: { ru: 'Улица Юнусалиева', kg: 'Юнусалиев көчөсү' },
        houseNumber: '171/2',
        houseNumberVerified: true,
        city: { ru: 'Бишкек, Кыргызстан', kg: 'Бишкек, Кыргызстан' },
        hours: {
          ru: 'Ежедневно с 10:00 до 21:00',
          kg: 'Күн сайын саат 10:00дөн 21:00гө чейин',
        },
        mapSearchQuery: 'Улица Юнусалиева, 171/2, Бишкек, Кыргызстан',
        imageUrl: IMG_BOUTIQUE,
      },
    ],
    banners: [
      {
        id: 'banner-main',
        title: {
          ru: 'Красота начинается с осознанного ухода',
          kg: 'Сулуулук аң-сезимдүү кам көрүүдөн башталат',
        },
        subtitle: {
          ru: 'Откройте мир профессиональной косметики и индивидуального ухода',
          kg: 'Профессионалдык косметика жана жеке кам көрүү дүйнөсүн ачыңыз',
        },
        ctaText: {
          ru: 'Перейти в каталог',
          kg: 'Каталогго өтүү',
        },
        ctaLink: '/catalog',
        imageUrl: IMG_HERO,
        active: true,
      },
    ],
    instagramPosts: [],
    reviews: [
      {
        id: 'rev-1',
        productId: 'prod-veranum-ampoule',
        authorName: 'Айгуль М.',
        rating: 5,
        comment:
          'Консультант в ТЦ «Евразия» помог подобрать сыворотку VERANUM — кожа стала заметно мягче и спокойнее уже через две недели.',
        approved: true,
        createdAt: '2026-11-10T14:20:00.000Z',
      },
      {
        id: 'rev-2',
        productId: 'prod-ordicosy-cream',
        authorName: 'Жибек Т.',
        rating: 5,
        comment:
          'Очень комфортная текстура крема ORDICOSY, идеально подходит под макияж и на зиму в Бишкеке.',
        approved: true,
        createdAt: '2026-11-18T11:05:00.000Z',
      },
    ],
    promoCodes: [
      {
        code: 'NOVANTE10',
        discountPercent: 10,
        minOrderKgs: 2000,
        active: true,
      },
    ],
    orders: [],
    settings: {
      whatsappNumber: '+996777660601',
      instagramHandle: '@novante.skincare',
      instagramUrl: 'https://www.instagram.com/novante.skincare/',
      freeDeliveryThresholdKgs: 5000,
      deliveryFeeKgs: 250,
    },
    adminAuth: {
      passwordHash: null,
    },
  };
}

let schemaReady: Promise<void> | null = null;
let cachedDb: StoreDatabase | null = null;

// Writes are queued so the HTTP layer can await them before responding
// (a serverless function may be frozen as soon as the response is sent).
let pendingWrite: Promise<void> = Promise.resolve();
let pendingCount = 0;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS brands (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    sort_order INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    is_published INTEGER NOT NULL DEFAULT 1,
    price_kgs INTEGER NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS branches (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS banners (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS instagram_posts (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS promo_codes (
    sort_idx INTEGER NOT NULL,
    code TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    sort_idx INTEGER NOT NULL,
    id TEXT PRIMARY KEY,
    order_number TEXT NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS media_files (
    filename TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data BLOB NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
];

/**
 * A local file needs the native libSQL driver; a remote database uses the
 * pure-JS web client, so serverless bundles carry no platform-specific binary.
 */
export async function createDbClient(url: string, authToken?: string): Promise<Client> {
  const config = { url, authToken: authToken || undefined };
  if (url.startsWith('file:')) {
    const { createClient } = await import('@libsql/client');
    return createClient(config);
  }
  const { createClient } = await import('@libsql/client/web');
  return createClient(config);
}

let clientPromise: Promise<Client> | null = null;

function getClient(): Promise<Client> {
  if (!clientPromise) {
    if (isRemoteDb()) {
      clientPromise = createDbClient(remoteDbUrl(), process.env.TURSO_AUTH_TOKEN?.trim());
    } else {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      // Relative, forward-slash path: libSQL parses this as a URL, which a Windows path breaks.
      const relative = path.relative(process.cwd(), SQLITE_DB_FILE).split(path.sep).join('/');
      clientPromise = createDbClient(`file:${relative}`);
    }
    clientPromise.catch(() => {
      clientPromise = null;
    });
  }
  return clientPromise;
}

export async function ensureSchema(client: Client): Promise<void> {
  if (client.protocol === 'file') {
    await client.execute('PRAGMA journal_mode = WAL');
  }
  await client.batch(SCHEMA_STATEMENTS, 'write');
}

async function getReadyClient(): Promise<Client> {
  const client = await getClient();
  if (!schemaReady) {
    schemaReady = ensureSchema(client).catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
  return client;
}

function buildWriteStatements(db: StoreDatabase): InStatement[] {
  const stmts: InStatement[] = [
    'DELETE FROM brands',
    'DELETE FROM categories',
    'DELETE FROM products',
    'DELETE FROM branches',
    'DELETE FROM banners',
    'DELETE FROM instagram_posts',
    'DELETE FROM reviews',
    'DELETE FROM promo_codes',
    'DELETE FROM orders',
  ];

  db.brands.forEach((b, idx) =>
    stmts.push({
      sql: 'INSERT INTO brands (sort_idx, id, slug, data_json) VALUES (?, ?, ?, ?)',
      args: [idx, b.id, b.slug, JSON.stringify(b)],
    })
  );

  db.categories.forEach((c) =>
    stmts.push({
      sql: 'INSERT INTO categories (sort_order, id, slug, data_json) VALUES (?, ?, ?, ?)',
      args: [c.sortOrder, c.id, c.slug, JSON.stringify(c)],
    })
  );

  db.products.forEach((p, idx) => {
    const normalized: Product = {
      ...p,
      isPublished: p.isPublished !== false,
    };
    stmts.push({
      sql: 'INSERT INTO products (sort_idx, id, slug, is_published, price_kgs, data_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [
        idx,
        normalized.id,
        normalized.slug,
        normalized.isPublished ? 1 : 0,
        normalized.priceKgs,
        JSON.stringify(normalized),
        normalized.createdAt,
      ],
    });
  });

  db.branches.forEach((b, idx) =>
    stmts.push({
      sql: 'INSERT INTO branches (sort_idx, id, data_json) VALUES (?, ?, ?)',
      args: [idx, b.id, JSON.stringify(b)],
    })
  );

  db.banners.forEach((b, idx) =>
    stmts.push({
      sql: 'INSERT INTO banners (sort_idx, id, data_json) VALUES (?, ?, ?)',
      args: [idx, b.id, JSON.stringify(b)],
    })
  );

  db.instagramPosts.forEach((p, idx) =>
    stmts.push({
      sql: 'INSERT INTO instagram_posts (sort_idx, id, data_json) VALUES (?, ?, ?)',
      args: [idx, p.id, JSON.stringify(p)],
    })
  );

  db.reviews.forEach((r, idx) =>
    stmts.push({
      sql: 'INSERT INTO reviews (sort_idx, id, data_json) VALUES (?, ?, ?)',
      args: [idx, r.id, JSON.stringify(r)],
    })
  );

  db.promoCodes.forEach((p, idx) =>
    stmts.push({
      sql: 'INSERT INTO promo_codes (sort_idx, code, data_json) VALUES (?, ?, ?)',
      args: [idx, p.code, JSON.stringify(p)],
    })
  );

  db.orders.forEach((o, idx) =>
    stmts.push({
      sql: 'INSERT INTO orders (sort_idx, id, order_number, data_json, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [idx, o.id, o.orderNumber, JSON.stringify(o), o.createdAt],
    })
  );

  const upsertConfig =
    'INSERT INTO app_config (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json';
  stmts.push({ sql: upsertConfig, args: ['settings', JSON.stringify(db.settings)] });
  stmts.push({ sql: upsertConfig, args: ['adminAuth', JSON.stringify(db.adminAuth)] });
  stmts.push({ sql: upsertConfig, args: ['initialized', JSON.stringify(true)] });

  return stmts;
}

/** Replaces the whole store in one transaction. */
export async function writeDatabase(client: Client, db: StoreDatabase): Promise<void> {
  await client.batch(buildWriteStatements(db), 'write');
}

/** Reads the whole store, or null when the database was never initialized. */
export async function readDatabase(client: Client): Promise<StoreDatabase | null> {
  const results = await client.batch(
    [
      "SELECT value_json FROM app_config WHERE key = 'initialized'",
      "SELECT value_json FROM app_config WHERE key = 'settings'",
      "SELECT value_json FROM app_config WHERE key = 'adminAuth'",
      'SELECT data_json FROM brands ORDER BY sort_idx ASC',
      'SELECT data_json FROM categories ORDER BY sort_order ASC',
      'SELECT data_json FROM products ORDER BY sort_idx ASC',
      'SELECT data_json FROM branches ORDER BY sort_idx ASC',
      'SELECT data_json FROM banners ORDER BY sort_idx ASC',
      'SELECT data_json FROM instagram_posts ORDER BY sort_idx ASC',
      'SELECT data_json FROM reviews ORDER BY sort_idx ASC',
      'SELECT data_json FROM promo_codes ORDER BY sort_idx ASC',
      'SELECT data_json FROM orders ORDER BY sort_idx ASC',
    ],
    'read'
  );

  const [initRes, settingsRes, authRes, ...listRes] = results;
  if (!initRes.rows[0]?.value_json) {
    return null;
  }

  const parseList = <T>(idx: number): T[] =>
    listRes[idx].rows.map((r) => JSON.parse(String(r.data_json)) as T);

  const settingsJson = settingsRes.rows[0]?.value_json;
  const authJson = authRes.rows[0]?.value_json;
  const fallback = createInitialDatabase();

  return {
    brands: parseList<Brand>(0),
    categories: parseList<Category>(1),
    products: parseList<Product>(2).map((p) => ({
      ...p,
      isPublished: p.isPublished !== false,
    })),
    branches: parseList<StoreBranch>(3),
    banners: parseList<Banner>(4),
    instagramPosts: parseList<InstagramPost>(5),
    reviews: parseList<Review>(6),
    promoCodes: parseList<PromoCode>(7),
    orders: parseList<Order>(8),
    settings: settingsJson ? (JSON.parse(String(settingsJson)) as SiteSettings) : fallback.settings,
    adminAuth: authJson
      ? (JSON.parse(String(authJson)) as { passwordHash: string | null })
      : fallback.adminAuth,
  };
}

async function loadOrInitialize(client: Client): Promise<StoreDatabase> {
  const existing = await readDatabase(client);
  if (existing) return existing;

  // Migrate legacy store.json if present on first boot
  if (fs.existsSync(LEGACY_JSON_FILE)) {
    try {
      const raw = fs.readFileSync(LEGACY_JSON_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoreDatabase;
      parsed.products = (parsed.products || []).map((p) => ({
        ...p,
        isPublished: p.isPublished !== false,
      }));
      await writeDatabase(client, parsed);
      return parsed;
    } catch (err) {
      console.error('Failed to migrate store.json to SQLite:', err);
    }
  }

  const initial = createInitialDatabase();
  await writeDatabase(client, initial);
  return initial;
}

/**
 * Loads the store into memory. Call before handling a request.
 * With a remote database it re-reads on every call, since several serverless
 * instances may write to it; the local file is read once and then cached.
 */
export async function loadDb(): Promise<StoreDatabase> {
  await pendingWrite.catch(() => undefined);
  if (cachedDb && !isRemoteDb()) return cachedDb;
  const client = await getReadyClient();
  cachedDb = await loadOrInitialize(client);
  return cachedDb;
}

/** Returns the store loaded by loadDb(). */
export function getDb(): StoreDatabase {
  if (!cachedDb) {
    throw new Error('Database not loaded: call loadDb() before getDb().');
  }
  return cachedDb;
}

function enqueueWrite(task: (client: Client) => Promise<unknown>): void {
  pendingCount += 1;
  const run = pendingWrite
    .catch(() => undefined)
    .then(() => getReadyClient())
    .then((client) => task(client))
    .then(
      () => undefined,
      (err) => {
        // The in-memory copy now holds changes that were not stored: drop it.
        cachedDb = null;
        throw err;
      }
    );
  pendingWrite = run.finally(() => {
    pendingCount -= 1;
  });
}

export function hasPendingWrites(): boolean {
  return pendingCount > 0;
}

/** Resolves once every queued write has been stored; rejects if one failed. */
export async function flushWrites(): Promise<void> {
  const current = pendingWrite;
  try {
    await current;
  } finally {
    if (pendingWrite === current) pendingWrite = Promise.resolve();
  }
}

export function saveDb(db: StoreDatabase): void {
  cachedDb = db;
  // Statements are built now, so later in-memory mutations do not leak into this write.
  const stmts = buildWriteStatements(db);
  enqueueWrite((client) => client.batch(stmts, 'write'));
}

export function saveMediaFile(filename: string, mimeType: string, data: Buffer): StoredMediaFile {
  const createdAt = new Date().toISOString();
  enqueueWrite((client) =>
    client.execute({
      sql: `INSERT INTO media_files (filename, mime_type, data, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(filename) DO UPDATE SET
         mime_type = excluded.mime_type,
         data = excluded.data,
         size_bytes = excluded.size_bytes,
         created_at = excluded.created_at`,
      args: [filename, mimeType, data, data.length, createdAt],
    })
  );

  return {
    filename,
    mimeType,
    data,
    sizeBytes: data.length,
    createdAt,
  };
}

export async function getMediaFile(filename: string): Promise<StoredMediaFile | null> {
  await pendingWrite.catch(() => undefined);
  const client = await getReadyClient();
  const result = await client.execute({
    sql: 'SELECT filename, mime_type, data, size_bytes, created_at FROM media_files WHERE filename = ?',
    args: [filename],
  });
  const row = result.rows[0];
  if (!row) return null;

  const raw = row.data as ArrayBuffer | Uint8Array;
  return {
    filename: String(row.filename),
    mimeType: String(row.mime_type),
    data: Buffer.from(raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw),
    sizeBytes: Number(row.size_bytes),
    createdAt: String(row.created_at),
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}
