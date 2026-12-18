export type Language = 'ru' | 'kg' | 'en' | 'ko';

/** ru and kg are always filled; en/ko are optional and fall back to ru (see loc()). */
export interface LocalizedText {
  ru: string;
  kg: string;
  en?: string;
  ko?: string;
}

export interface Brand {
  id: string;
  slug: string;
  name: string;
  origin: string;
  description: LocalizedText;
  isFeatured: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  sortOrder: number;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: LocalizedText;
  brandSlug: string;
  brandName: string;
  categorySlugs: string[];
  priceKgs: number;
  oldPriceKgs?: number;
  volume?: string;
  imageUrl: string;
  description: LocalizedText;
  /** Optional: only displayed when provided by the store */
  ingredients?: string;
  howToUse: LocalizedText;
  stock: number;
  isLuxury: boolean;
  isBestseller: boolean;
  isNew: boolean;
  isPublished?: boolean;
  isSample?: boolean;
  skinTypes: string[];
  concerns: string[];
  createdAt: string;
}

export interface StoreBranch {
  id: string;
  name: LocalizedText;
  mallOrLandmark: LocalizedText;
  streetAddress: LocalizedText;
  houseNumber: string;
  houseNumberVerified: boolean;
  adminVerificationNote?: string;
  city: LocalizedText;
  hours: LocalizedText;
  mapSearchQuery: string;
  imageUrl: string;
}

export interface PromoCode {
  code: string;
  discountPercent: number;
  minOrderKgs: number;
  active: boolean;
}

export interface Banner {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  ctaText: LocalizedText;
  ctaLink: string;
  imageUrl: string;
  active: boolean;
}

export interface InstagramPost {
  id: string;
  mediaUrl: string;
  caption: string;
  permalink: string;
  mediaType: 'IMAGE' | 'REELS' | 'CAROUSEL';
  publishedAt: string;
  source: 'manual' | 'graph_api';
}

export interface Review {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  brandName: string;
  priceKgs: number;
  quantity: number;
}

export type OrderStatus = 'new' | 'confirmed' | 'ready' | 'completed' | 'cancelled';

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  branchId: string;
  branchLabel: string;
  deliveryType: 'pickup' | 'delivery';
  deliveryAddress?: string;
  comment?: string;
  promoCode?: string;
  subtotalKgs: number;
  discountKgs: number;
  deliveryFeeKgs: number;
  totalKgs: number;
  items: OrderItem[];
  status: OrderStatus;
  createdAt: string;
  /** How the buyer pays (see PaymentMethod). Missing = 'cash'. */
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  stripeSessionId?: string;
  paidAt?: string;
  /** Server-only secret that lets the buyer's return page cancel an unpaid card order. */
  paymentToken?: string;
  /** Finik: our PaymentId sent to Finik (echoed back in the webhook as fields.paymentId). */
  finikPaymentId?: string;
  /** Finik: transactionId from the webhook that marked the order paid. */
  finikTransactionId?: string;
  /** Finik: the exact webhook URL we gave Finik (its host + path are part of the signature). */
  finikWebhookUrl?: string;
  /** Server-only: Telegram message id of the order card in each managers' chat (for replies). */
  telegramMessageIds?: Record<string, number>;
}

/**
 * Paid online: 'card' = Stripe Checkout, 'finik' = Finik QR / card (Kyrgyzstan).
 * Chosen at checkout, paid outside the site: 'cash' = on receipt, 'mbank' = MBank transfer / QR
 * in advance, 'boutique' = in the boutique at pickup, 'branch' = in the selected branch.
 */
export type PaymentMethod = 'cash' | 'card' | 'finik' | 'mbank' | 'boutique' | 'branch';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'cancelled';

export interface SiteSettings {
  whatsappNumber: string;
  instagramHandle: string;
  instagramUrl: string;
  freeDeliveryThresholdKgs: number;
  deliveryFeeKgs: number;
  /** Announcement bar (ticker) above the header. Missing → defaults from utils/announcement. */
  announcementEnabled?: boolean;
  announcementItems?: string[];
}

export interface StoreBootstrapPayload {
  brands: Brand[];
  categories: Category[];
  /** Showcase only (bestsellers, new, luxury); the full catalog is paged via /api/products. */
  products: Product[];
  productCount?: number;
  branches: StoreBranch[];
  banners: Banner[];
  reviews: Review[];
  instagramPosts: InstagramPost[];
  instagramGraphConnected: boolean;
  promoCodes: PromoCode[];
  settings: SiteSettings;
}

export type SortOption = 'popular' | 'price-asc' | 'price-desc' | 'newest';

export interface ProductFilterOptions {
  categorySlug?: string;
  brandSlug?: string;
  searchQuery?: string;
  inStockOnly?: boolean;
  luxuryOnly?: boolean;
  maxPriceKgs?: number;
  sortBy?: SortOption;
}
