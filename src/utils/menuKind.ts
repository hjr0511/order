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
  '咖哩',
  '咖喱',
  '三明治',
  '義大利麵',
];

const MEAL_ITEM_HINTS = [
  ...MEAL_HINTS,
  '滷肉',
  '雞排',
  '丼',
  '燉飯',
  '燉麵',
  '沙拉',
  '巴斯克',
  '濃湯',
  '焗飯',
  '燴麵',
  '牛肉麵',
  '陽春麵',
  '炒麵',
  '湯麵',
  '粥',
];

const DRINK_ITEM_HINTS = [
  '奶茶',
  '紅茶',
  '綠茶',
  '青茶',
  '烏龍',
  '咖啡',
  '拿鐵',
  '果汁',
  '汽水',
  '多多',
  '冬瓜茶',
  '豆漿',
  '豆米漿',
  '米漿',
  '檸檬汁',
  '柳橙汁',
  '蘋果汁',
  '鮮奶',
  '可可',
  '歐蕾',
  '冰沙',
  '氣泡',
  '冬瓜',
  '優酪',
  '喝經典',
  '喝特調',
  '氣泡感',
  '有鮮奶',
  '有果汁',
  '有氣泡',
  '特調',
  '經典',
  '氣泡飲',
];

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
  return (
    DRINK_ITEM_HINTS.some((hint) => text.includes(hint)) ||
    /茶飲|咖啡|氣泡|鮮奶|果汁|特調|經典/.test(text)
  );
}

export function looksLikeMealItem(name: string, category = ''): boolean {
  if (looksLikeDrinkItem(name, category)) return false;
  const text = `${category} ${name}`;
  return MEAL_ITEM_HINTS.some((hint) => text.includes(hint)) || /飯|麵|餃|鍋貼|套餐|粥/.test(text);
}

function itemDrinkScore(item: Pick<MenuItem, 'name' | 'category' | 'sizes'>): number {
  if (looksLikeMealItem(item.name, item.category)) return 0;
  if (looksLikeDrinkItem(item.name, item.category)) return 2;
  if (item.sizes && item.sizes.length > 0) return 1;
  return 0;
}

export function detectMenuKind(
  menu: Pick<MenuData, 'shopName' | 'categories' | 'items' | 'sugarOptions' | 'iceOptions' | 'menuKind'>,
): MenuKind {
  if (menu.menuKind === 'meal' || menu.menuKind === 'drink') return menu.menuKind;

  let mealScore = 0;
  let drinkScore = 0;
  const header = [menu.shopName, ...menu.categories].join(' ');
  if (MEAL_HINTS.some((hint) => header.includes(hint))) mealScore += 2;
  if (/茶飲|咖啡|手搖|飲料店/.test(header)) drinkScore += 1;

  for (const item of menu.items) {
    if (looksLikeMealItem(item.name, item.category)) mealScore += 2;
    else drinkScore += itemDrinkScore(item);
  }

  const hasDrinkOptions = Boolean(menu.sugarOptions?.length || menu.iceOptions?.length);
  if (hasDrinkOptions && mealScore === 0) drinkScore += 2;

  if (mealScore > drinkScore) return 'meal';
  if (drinkScore > 0) return 'drink';
  return mealScore > 0 ? 'meal' : 'drink';
}

function classifyItem(menuKind: MenuKind, item: MenuItem): MenuKind {
  if (item.kind === 'meal' || item.kind === 'drink') return item.kind;
  if (looksLikeMealItem(item.name, item.category)) return 'meal';
  if (looksLikeDrinkItem(item.name, item.category)) return 'drink';
  return menuKind;
}

export function applyMenuKind(menu: MenuData, kind: MenuKind, followItemHints = true): MenuData {
  const items = menu.items.map((item) => {
    const itemKind = followItemHints ? classifyItem(kind, item) : kind;
    if (itemKind === 'meal') {
      const mealItem = { ...item, kind: 'meal' as const, allowHot: false };
      delete mealItem.sizes;
      return mealItem;
    }
    return { ...item, kind: 'drink' as const };
  });

  return {
    ...menu,
    menuKind: kind,
    items,
  };
}
