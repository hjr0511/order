import type { MenuData, MenuItem, ToppingOption } from '../types';

export const DEFAULT_SCAN_TOPPINGS: ToppingOption[] = [
  { name: '珍珠', price: 10 },
  { name: '白玉珍珠', price: 10 },
  { name: '椰果', price: 10 },
  { name: '粉粿', price: 15 },
  { name: '愛玉', price: 10 },
  { name: '布丁', price: 15 },
  { name: '芝士奶蓋', price: 20 },
];

function clampPrice(value: unknown, fallback: number, max: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, n));
}

export function normalizeMenuData(raw: Partial<MenuData> | null | undefined): MenuData {
  const sourceItems = Array.isArray(raw?.items) ? raw.items : [];
  const items: MenuItem[] = sourceItems
    .slice(0, 80)
    .filter((item) => typeof item?.name === 'string' && item.name.trim().length > 0)
    .map((item, idx) => {
      const priceM = clampPrice(item.priceM, 50, 2000) || 50;
      const priceL = Math.max(priceM, clampPrice(item.priceL, priceM, 2000) || priceM);
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `scan_${Date.now()}_${idx}`,
        name: String(item.name).trim().slice(0, 60),
        category: String(item.category || '招牌飲品').trim().slice(0, 30) || '招牌飲品',
        priceM,
        priceL,
        description: String(item.description || '').trim().slice(0, 60),
        allowHot: Boolean(item.allowHot),
        popular: Boolean(item.popular),
      };
    });

  const categorySet = new Set<string>();
  if (Array.isArray(raw?.categories)) {
    for (const category of raw.categories) {
      if (typeof category === 'string' && category.trim()) {
        categorySet.add(category.trim().slice(0, 30));
      }
    }
  }
  for (const item of items) {
    categorySet.add(item.category);
  }

  const toppings =
    Array.isArray(raw?.toppings) && raw.toppings.length > 0
      ? raw.toppings
          .slice(0, 20)
          .filter((topping) => typeof topping?.name === 'string' && topping.name.trim())
          .map((topping) => ({
            name: String(topping.name).trim().slice(0, 24),
            price: clampPrice(topping.price, 10, 200),
          }))
      : DEFAULT_SCAN_TOPPINGS;

  return {
    shopName: String(raw?.shopName || '掃描手搖茶單').trim().slice(0, 60) || '掃描手搖茶單',
    shopPhone: String(raw?.shopPhone || '').trim().slice(0, 30),
    categories: Array.from(categorySet).slice(0, 18),
    items,
    toppings,
  };
}

export function isMenuData(value: unknown): value is MenuData {
  if (!value || typeof value !== 'object') return false;
  const menu = value as Partial<MenuData>;
  return Array.isArray(menu.items) && menu.items.length > 0;
}
