export type DrinkSize = 'M' | 'L';

export type MenuKind = 'drink' | 'meal';

export type RoomStatus = 'open' | 'locked' | 'completed';

export type SplitMode = 'equal_person' | 'per_cup';

export type PaymentStatus = 'unpaid' | 'paid_reported' | 'confirmed';

export interface ToppingOption {
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  priceM: number;
  priceL: number;
  sizes?: DrinkSize[];
  description: string;
  allowHot: boolean;
  popular: boolean;
  imageUrl?: string;
  kind?: MenuKind;
}

export interface MenuData {
  shopName: string;
  shopPhone: string;
  categories: string[];
  items: MenuItem[];
  toppings: ToppingOption[];
  sugarOptions?: string[];
  iceOptions?: string[];
  menuKind?: MenuKind;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  linePayUrl: string;
  lineId: string;
  bankHint: string;
}

export interface GroupRoom {
  id: string;
  roomCode: string;
  title: string;
  shopName: string;
  shopPhone: string;
  hostId: string;
  hostName: string;
  status: RoomStatus;
  deliveryFee: number;
  discountAmount: number;
  splitMode: SplitMode;
  deadlineText: string;
  linePayUrl: string;
  linePayNote: string;
  memberIds: string[];
}

export interface RoomMember {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  role: 'host' | 'member';
  paymentStatus: PaymentStatus;
  paymentNote: string;
}

export interface DrinkOrder {
  id: string;
  roomId: string;
  userId: string;
  orderedByName: string;
  drinkName: string;
  category: string;
  size: DrinkSize;
  sugar: string;
  ice: string;
  toppings: string[];
  basePrice: number;
  toppingsPrice: number;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  note: string;
  kind?: MenuKind;
}

export const SUGAR_OPTIONS = [
  '正常糖',
  '少糖',
  '半糖',
  '微糖',
  '一分糖',
  '無糖',
] as const;

export const ICE_OPTIONS = [
  '正常冰',
  '少冰',
  '微冰',
  '去冰',
  '完全去冰',
  '常溫',
] as const;

export const HOT_OPTIONS = ['溫', '熱'] as const;

// Validation bounds synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 60,
  ROOM_TITLE_MAX: 80,
  SHOP_NAME_MAX: 80,
  SHOP_PHONE_MAX: 30,
  DEADLINE_MAX: 40,
  LINE_PAY_URL_MAX: 300,
  LINE_PAY_NOTE_MAX: 160,
  PAYMENT_NOTE_MAX: 100,
  DRINK_NAME_MAX: 80,
  CATEGORY_MAX: 40,
  NOTE_MAX: 120,
  MAX_CATEGORIES: 20,
  MAX_MENU_ITEMS: 160,
  MAX_TOPPINGS: 25,
  MAX_ORDER_TOPPINGS: 10,
  MAX_MEMBERS: 40,
  MAX_QTY: 50,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ROOM_CODE_PATTERN: /^[A-Z0-9-]+$/,
} as const;
