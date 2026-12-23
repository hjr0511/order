import type { DrinkSize, MenuData, MenuItem, MenuKind, ToppingOption } from '../types';
import { applyMenuKind, detectMenuKind } from './menuKind';
import { normalizeSizes } from './menuSizes';

function normalizeOptionList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const options: string[] = [];
  for (const entry of value) {
    const text = String(entry || '').trim().slice(0, 12);
    if (!text || options.includes(text)) continue;
    options.push(text);
    if (options.length >= 12) break;
  }
  return options;
}

function clampPrice(value: unknown, fallback: number, max: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, n));
}

function readItemSizes(item: Partial<MenuItem> & { size?: unknown; sizeMode?: unknown }): DrinkSize[] | undefined {
  return normalizeSizes(item.sizes) || normalizeSizes(item.size) || normalizeSizes(item.sizeMode);
}

function normalizeItemPrices(item: Partial<MenuItem> & { size?: unknown; sizeMode?: unknown }): {
  priceM: number;
  priceL: number;
  sizes?: DrinkSize[];
} {
  const sizes = readItemSizes(item);
  const rawM = Number(item.priceM);
  const rawL = Number(item.priceL);
  const hasM = Number.isFinite(rawM) && rawM > 0;
  const hasL = Number.isFinite(rawL) && rawL > 0;

  if (sizes?.length === 1 && sizes[0] === 'L') {
    const price = clampPrice(hasL ? rawL : rawM, 50, 2000) || 50;
    return { priceM: price, priceL: price, sizes };
  }

  if (sizes?.length === 1 && sizes[0] === 'M') {
    const price = clampPrice(hasM ? rawM : rawL, 50, 2000) || 50;
    return { priceM: price, priceL: price, sizes };
  }

  const priceM = clampPrice(hasM ? rawM : rawL, 50, 2000) || 50;
  const priceL = Math.max(priceM, clampPrice(hasL ? rawL : priceM, priceM, 2000) || priceM);
  return sizes ? { priceM, priceL, sizes } : { priceM, priceL };
}

export function normalizeMenuData(raw: Partial<MenuData> | null | undefined): MenuData {
  const sourceItems = Array.isArray(raw?.items) ? raw.items : [];
  const items: MenuItem[] = sourceItems
    .slice(0, 80)
    .filter((item) => typeof item?.name === 'string' && item.name.trim().length > 0)
    .map((item, idx) => {
      const prices = normalizeItemPrices(item);
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `scan_${Date.now()}_${idx}`,
        name: String(item.name).trim().slice(0, 60),
        category: String(item.category || '招牌飲品').trim().slice(0, 30) || '招牌飲品',
        priceM: prices.priceM,
        priceL: prices.priceL,
        ...(prices.sizes ? { sizes: prices.sizes } : {}),
        description: String(item.description || '').trim().slice(0, 60),
        allowHot: Boolean(item.allowHot),
        popular: Boolean(item.popular),
        ...(item.kind === 'meal' || item.kind === 'drink' ? { kind: item.kind } : {}),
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

  const toppings = Array.isArray(raw?.toppings)
    ? raw.toppings
        .slice(0, 20)
        .filter((topping) => typeof topping?.name === 'string' && topping.name.trim())
        .map((topping) => ({
          name: String(topping.name).trim().slice(0, 24),
          price: clampPrice(topping.price, 10, 200),
        }))
    : [];

  const sugarOptions = normalizeOptionList(raw?.sugarOptions);
  const iceOptions = normalizeOptionList(raw?.iceOptions);
  const requestedKind: MenuKind | undefined = raw?.menuKind === 'meal' || raw?.menuKind === 'drink' ? raw.menuKind : undefined;

  const menu: MenuData = {
    shopName: String(raw?.shopName || '掃描菜單').trim().slice(0, 60) || '掃描菜單',
    shopPhone: String(raw?.shopPhone || '').trim().slice(0, 30),
    categories: Array.from(categorySet).slice(0, 18),
    items,
    toppings,
    ...(sugarOptions.length > 0 ? { sugarOptions } : {}),
    ...(iceOptions.length > 0 ? { iceOptions } : {}),
    ...(requestedKind ? { menuKind: requestedKind } : {}),
  };

  return applyMenuKind(menu, detectMenuKind(menu));
}

export function isMenuData(value: unknown): value is MenuData {
  if (!value || typeof value !== 'object') return false;
  const menu = value as Partial<MenuData>;
  return Array.isArray(menu.items) && menu.items.length > 0;
}
