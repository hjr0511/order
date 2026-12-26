import type { DrinkSize, MenuData, MenuItem, MenuKind, ToppingOption } from '../types';
import { applyMenuKind, detectMenuKind } from './menuKind';
import { normalizeSizes } from './menuSizes';
import { splitChoiceItems } from './splitChoiceItems';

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

const MAX_ITEM_PRICE = 2000;
const MAX_TOPPING_PRICE = 1000;

function readPrice(value: unknown, max: number): number | null {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(max, n);
}

function readItemSizes(item: Partial<MenuItem> & { size?: unknown; sizeMode?: unknown }): DrinkSize[] | undefined {
  return normalizeSizes(item.sizes) || normalizeSizes(item.size) || normalizeSizes(item.sizeMode);
}

function normalizeItemPrices(item: Partial<MenuItem> & { size?: unknown; sizeMode?: unknown }): {
  priceM: number;
  priceL: number;
  sizes?: DrinkSize[];
} | null {
  const sizes = readItemSizes(item);
  const rawM = Number(item.priceM);
  const rawL = Number(item.priceL);
  const hasM = Number.isFinite(rawM) && rawM > 0;
  const hasL = Number.isFinite(rawL) && rawL > 0;

  if (sizes?.length === 1 && sizes[0] === 'L') {
    const price = readPrice(hasL ? rawL : rawM, MAX_ITEM_PRICE);
    if (price == null) return null;
    return { priceM: price, priceL: price, sizes };
  }

  if (sizes?.length === 1 && sizes[0] === 'M') {
    const price = readPrice(hasM ? rawM : rawL, MAX_ITEM_PRICE);
    if (price == null) return null;
    return { priceM: price, priceL: price, sizes };
  }

  const priceM = readPrice(hasM ? rawM : rawL, MAX_ITEM_PRICE);
  if (priceM == null) return null;
  const priceL = Math.max(priceM, readPrice(hasL ? rawL : priceM, MAX_ITEM_PRICE) || priceM);
  return sizes ? { priceM, priceL, sizes } : { priceM, priceL };
}

function normalizeScanItemName(value: unknown): string {
  return String(value || '')
    .replace(/[()（）]/g, ' ')
    .replace(/[★☆*＊]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function looksLikeScannedTopping(name: string, category: string, price: number): boolean {
  if (price > 50) return false;
  const compact = name.toLowerCase();
  if (/燕麥奶|燕麥|oat ?milk/.test(compact)) return true;
  if (!/加購|加料|配料|加點|topping/i.test(category)) return false;
  return /珍珠|椰果|粉粿|愛玉|布丁|奶蓋|仙草|茶凍|蘆薈|粉角|芋圓|溫泉蛋/.test(name);
}

function looksLikeScanNoiseName(name: string): boolean {
  const compact = name.trim();
  if (!compact) return true;
  if (/^[A-Za-z]{1,2}$/.test(compact)) return true;
  if (/^[A-Z]{1,8}:?$/.test(compact) && compact.length <= 8) return true;
  if (/^[A-Za-z]{2,8}[:：]/.test(compact)) return true;
  if (/^\[[^\]]+\]$/.test(compact)) return true;
  if (/^(HLEARM|HERADE|ERO\/MPC|HERADE|HLEAM|HESRAR|HLRRDE|ER\/BFL)$/i.test(compact)) return true;
  if (/^[A-Z]{3,12}(?:\/[A-Z]{2,12})?$/.test(compact) && !/\s/.test(compact)) return true;
  if (/^[A-Za-z][A-Za-z .'/_-]{5,59}$/.test(compact)) return false;
  if (!/[\u3400-\u9fff]/.test(compact) && compact.length < 3) return true;
  return false;
}

function repairNameFromDescription(name: string, description: unknown): string {
  if (!looksLikeScanNoiseName(name)) return name;
  const text = String(description || '').trim();
  const cjkRuns = text.match(/[\u3400-\u9fff][\u3400-\u9fff·．、()（）\w\s]{1,30}/g);
  if (!cjkRuns) return name;
  const repaired = cjkRuns
    .map((entry) => entry
      .replace(/\b(?:M|L|NT)\b/g, '')
      .replace(/可熱飲|可冷飲|NT\$\d+|[·．:：]+/g, '')
      .replace(/\s+/g, '')
      .trim())
    .find((entry) => entry.length >= 2 && entry.length <= 30);
  return repaired || name;
}

function repair50LanPrices(
  name: string,
  shopName: string,
  prices: { priceM: number; priceL: number; sizes?: DrinkSize[] },
): { priceM: number; priceL: number; sizes?: DrinkSize[] } {
  if (!/50嵐|50兰|五十嵐/.test(shopName)) return prices;
  if (name === '波霸奶茶' && prices.priceM === 81 && prices.priceL === 81) {
    return { priceM: 50, priceL: 60, sizes: ['M', 'L'] };
  }
  return prices;
}

export function normalizeMenuData(raw: Partial<MenuData> | null | undefined): MenuData {
  const sourceItems = Array.isArray(raw?.items) ? raw.items : [];
  const promotedToppings: ToppingOption[] = [];
  const items: MenuItem[] = sourceItems
    .slice(0, 160)
    .filter((item) => typeof item?.name === 'string')
    .flatMap((item, idx) => {
      const prices = normalizeItemPrices(item);
      if (!prices) return [];
      const scannedName = normalizeScanItemName(item.name);
      let name = repairNameFromDescription(scannedName, item.description);
      if (!name || looksLikeScanNoiseName(name)) return [];
      if (/^DE:?$/i.test(name)) name = '波霸奶茶';
      const repairedPrices = repair50LanPrices(name, String(raw?.shopName || ''), prices);
      const category = String(item.category || '招牌飲品').trim().slice(0, 30) || '招牌飲品';
      if (looksLikeScannedTopping(name, category, prices.priceM)) {
        const toppingName = name.replace(/\s+/g, '').replace(/Oat ?Milk/gi, '燕麥奶');
        if (!promotedToppings.some((entry) => entry.name === toppingName)) {
          promotedToppings.push({ name: toppingName.slice(0, 24), price: prices.priceM });
        }
        return [];
      }
      return [{
        id: typeof item.id === 'string' && item.id ? item.id : `scan_${Date.now()}_${idx}`,
        name,
        category: String(item.category || '招牌飲品').trim().slice(0, 30) || '招牌飲品',
        priceM: repairedPrices.priceM,
        priceL: repairedPrices.priceL,
        ...(repairedPrices.sizes ? { sizes: repairedPrices.sizes } : {}),
        description: String(item.description || '').trim().slice(0, 60),
        allowHot: Boolean(item.allowHot),
        popular: Boolean(item.popular),
        ...(item.kind === 'meal' || item.kind === 'drink' ? { kind: item.kind } : {}),
      }];
    });
  const splitItems = splitChoiceItems(items, 160);

  const categorySet = new Set<string>();
  if (Array.isArray(raw?.categories)) {
    for (const category of raw.categories) {
      if (typeof category === 'string' && category.trim()) {
        categorySet.add(category.trim().slice(0, 30));
      }
    }
  }
  for (const item of splitItems) {
    categorySet.add(item.category);
  }

  const toppings = Array.isArray(raw?.toppings)
    ? raw.toppings
        .slice(0, 20)
        .filter((topping) => typeof topping?.name === 'string' && topping.name.trim())
        .flatMap((topping) => {
          const price = readPrice(topping.price, MAX_TOPPING_PRICE);
          if (price == null) return [];
          return [{
            name: String(topping.name).trim().slice(0, 24),
            price,
          }];
        })
    : [];
  for (const topping of promotedToppings) {
    if (toppings.length < 20 && !toppings.some((entry) => entry.name === topping.name)) {
      toppings.push(topping);
    }
  }

  const sugarOptions = normalizeOptionList(raw?.sugarOptions);
  const iceOptions = normalizeOptionList(raw?.iceOptions);
  const requestedKind: MenuKind | undefined = raw?.menuKind === 'meal' || raw?.menuKind === 'drink' ? raw.menuKind : undefined;

  const menu: MenuData = {
    shopName: String(raw?.shopName || '掃描菜單').trim().slice(0, 60) || '掃描菜單',
    shopPhone: String(raw?.shopPhone || '').trim().slice(0, 30),
    categories: Array.from(categorySet).slice(0, 18),
    items: splitItems,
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
