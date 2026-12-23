import type { DrinkOrder, MenuData, MenuItem, MenuKind } from '../types';

const MEAL_HINTS = [
  '便當',
  '燴飯',
  '炒飯',
  '滷肉飯',
  '雞腿',
  '排骨',
  '水餃',
  '鍋貼',
  '套餐',
  '簡餐',
  '餐廳',
  '食堂',
  '小吃',
  '自助餐',
  '丼飯',
  '麵店',
  '飯麵',
];

const DRINK_ITEM_HINTS = ['奶茶', '紅茶', '綠茶', '青茶', '烏龍', '咖啡', '拿鐵', '果汁', '汽水', '多多', '冬瓜茶'];

export function menuKindOf(menu: Pick<MenuData, 'menuKind'> | null | undefined): MenuKind {
  return menu?.menuKind === 'meal' ? 'meal' : 'drink';
}

export function itemKindOf(
  menu: Pick<MenuData, 'menuKind'> | null | undefined,
  item: Pick<MenuItem, 'kind'> | null | undefined,
): MenuKind {
  if (item?.kind === 'meal' || item?.kind === 'drink') return item.kind;
  return menuKindOf(menu);
}

export function orderKindOf(order: Pick<DrinkOrder, 'kind' | 'ice' | 'sugar'>): MenuKind {
  if (order.kind === 'meal' || order.kind === 'drink') return order.kind;
  if (!order.ice && !order.sugar) return 'meal';
  return 'drink';
}

export function orderUnit(kind: MenuKind): '杯' | '份' {
  return kind === 'meal' ? '份' : '杯';
}

export function looksLikeDrinkItem(name: string, category = ''): boolean {
  const text = `${category} ${name}`;
  if (/便當|飯|麵|餃|鍋貼|套餐|燴飯|粥/.test(text) && !DRINK_ITEM_HINTS.some((hint) => text.includes(hint))) {
    return false;
  }
  return DRINK_ITEM_HINTS.some((hint) => text.includes(hint)) || /茶飲|咖啡/.test(text);
}

export function detectMenuKind(menu: Pick<MenuData, 'shopName' | 'categories' | 'items' | 'sugarOptions' | 'iceOptions' | 'menuKind'>): MenuKind {
  if (menu.menuKind === 'meal' || menu.menuKind === 'drink') return menu.menuKind;
  if ((menu.sugarOptions && menu.sugarOptions.length > 0) || (menu.iceOptions && menu.iceOptions.length > 0)) {
    return 'drink';
  }
  if (menu.items.some((item) => item.sizes && item.sizes.length > 0)) {
    return 'drink';
  }

  const text = [menu.shopName, ...menu.categories, ...menu.items.map((item) => item.name)].join(' ');
  const mealHits = MEAL_HINTS.filter((hint) => text.includes(hint)).length;
  return mealHits > 0 ? 'meal' : 'drink';
}

export function applyMenuKind(menu: MenuData, kind: MenuKind, followItemHints = true): MenuData {
  const items = menu.items.map((item) => {
    const savedKind = item.kind === 'meal' || item.kind === 'drink' ? item.kind : undefined;
    const itemKind = followItemHints
      ? savedKind || (kind === 'meal' && looksLikeDrinkItem(item.name, item.category) ? 'drink' : kind)
      : kind;
    if (itemKind === 'meal') {
      return { ...item, kind: 'meal' as const, allowHot: false };
    }
    return { ...item, kind: 'drink' as const };
  });

  return {
    ...menu,
    menuKind: kind,
    items,
  };
}
