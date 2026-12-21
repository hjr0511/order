import type { MenuData } from '../types';

// 相對路徑：建置後腳本會內嵌進 index.html，圖片必須跟頁面放在同一層目錄才能載入。
export const ASSETS = {
  heroTeaBar: './src/assets/images/hero_taiwan_tea_bar_1797730506155.jpg',
  bobaMilkTea: './src/assets/images/drink_boba_milk_tea_1797730509601.jpg',
  oolongTea: './src/assets/images/drink_oolong_tea_1797730506767.jpg',
  fruitTea: './src/assets/images/drink_fruit_tea_1797730507904.jpg',
} as const;

export function getDrinkThumbnail(category: string, name: string): string {
  const text = `${category} ${name}`;
  if (
    text.includes('奶') ||
    text.includes('波霸') ||
    text.includes('珍珠') ||
    text.includes('拿鐵') ||
    text.includes('歐蕾') ||
    text.includes('可可') ||
    text.includes('芋') ||
    text.includes('黑糖')
  ) {
    return ASSETS.bobaMilkTea;
  }
  if (
    text.includes('果') ||
    text.includes('柚') ||
    text.includes('檸') ||
    text.includes('百香') ||
    text.includes('柳橙') ||
    text.includes('梅') ||
    text.includes('芒') ||
    text.includes('蘋') ||
    text.includes('莓') ||
    text.includes('多多')
  ) {
    return ASSETS.fruitTea;
  }
  return ASSETS.oolongTea;
}

export const EMPTY_MENU: MenuData = {
  shopName: '尚未載入菜單',
  shopPhone: '',
  categories: [],
  items: [],
  toppings: [],
};

const BUILT_IN_SAMPLE_SHOPS = new Set(['春山製茶所', '山嵐茶飲・南港店']);

export function isBuiltInSampleMenu(menu: MenuData | undefined): boolean {
  if (!menu || !BUILT_IN_SAMPLE_SHOPS.has(menu.shopName)) return false;
  if (!Array.isArray(menu.items) || menu.items.length === 0) return true;
  return menu.items.every(
    (item) =>
      typeof item?.id === 'string' &&
      (item.id.startsWith('cs_') || item.id.startsWith('sl_')),
  );
}
