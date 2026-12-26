import type { MenuData, MenuItem, MenuKind, ToppingOption } from '../types';
import { SCHEMA_LIMITS } from '../types';
import { applyMenuKind, detectMenuKind } from './menuKind';

export const MAX_MENU_SCAN_IMAGES = 4;

const PLACEHOLDER_SHOP_NAMES = new Set(['', '掃描菜單', '尚未載入菜單']);

function normalizeKey(value: string): string {
  return value.replace(/\s+/g, '').trim().toLowerCase();
}

function pickShopName(menus: MenuData[]): string {
  const named = menus
    .map((menu) => menu.shopName.trim())
    .filter((name) => !PLACEHOLDER_SHOP_NAMES.has(name));
  return named[0] || menus[0]?.shopName || '掃描菜單';
}

function pickShopPhone(menus: MenuData[]): string {
  return menus.map((menu) => menu.shopPhone.trim()).find(Boolean) || '';
}

function mergedMenuKind(menus: MenuData[]): MenuKind {
  const explicitKinds = menus.flatMap((menu) => menu.items.map((item) => item.kind)).filter(Boolean);
  const mealCount = explicitKinds.filter((kind) => kind === 'meal').length;
  const drinkCount = explicitKinds.filter((kind) => kind === 'drink').length;
  if (explicitKinds.length > 0) return mealCount >= drinkCount ? 'meal' : 'drink';
  return detectMenuKind({
    shopName: pickShopName(menus),
    categories: menus.flatMap((menu) => menu.categories),
    items: menus.flatMap((menu) => menu.items),
    sugarOptions: menus.flatMap((menu) => menu.sugarOptions || []),
    iceOptions: menus.flatMap((menu) => menu.iceOptions || []),
  });
}

function mergeOptions(menus: MenuData[], key: 'sugarOptions' | 'iceOptions'): string[] {
  const options: string[] = [];
  for (const menu of menus) {
    for (const option of menu[key] || []) {
      const text = option.trim();
      if (!text || options.includes(text)) continue;
      options.push(text);
      if (options.length >= 12) return options;
    }
  }
  return options;
}

export function mergeScannedMenus(menus: MenuData[]): MenuData {
  const usable = menus.filter((menu) => menu.items.length > 0);
  if (usable.length === 0) {
    throw new Error('照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。');
  }
  if (usable.length === 1) return usable[0];

  const categories: string[] = [];
  const items: MenuItem[] = [];
  const seenItems = new Set<string>();
  const toppings: ToppingOption[] = [];
  const seenToppings = new Set<string>();

  for (const menu of usable) {
    for (const category of menu.categories) {
      const name = category.trim();
      if (!name || categories.includes(name)) continue;
      if (categories.length >= 18) break;
      categories.push(name);
    }

    for (const item of menu.items) {
      const key = `${normalizeKey(item.category)}|${normalizeKey(item.name)}`;
      if (!item.name.trim() || seenItems.has(key)) continue;
      if (items.length >= SCHEMA_LIMITS.MAX_MENU_ITEMS) break;
      seenItems.add(key);
      items.push({
        ...item,
        id: `scan_${items.length + 1}`,
      });
      if (item.category.trim() && !categories.includes(item.category.trim()) && categories.length < 18) {
        categories.push(item.category.trim());
      }
    }

    for (const topping of menu.toppings) {
      const key = normalizeKey(topping.name);
      if (!key || seenToppings.has(key)) continue;
      if (toppings.length >= 20) break;
      seenToppings.add(key);
      toppings.push(topping);
    }
  }

  const sugarOptions = mergeOptions(usable, 'sugarOptions');
  const iceOptions = mergeOptions(usable, 'iceOptions');
  const menuKind = mergedMenuKind(usable);

  return applyMenuKind(
    {
      shopName: pickShopName(usable),
      shopPhone: pickShopPhone(usable),
      categories: categories.length > 0 ? categories : ['招牌飲品'],
      items,
      toppings,
      ...(sugarOptions.length > 0 ? { sugarOptions } : {}),
      ...(iceOptions.length > 0 ? { iceOptions } : {}),
      menuKind,
    },
    menuKind,
  );
}
