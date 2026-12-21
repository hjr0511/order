import type { MenuData, MenuItem, ToppingOption } from '../types';
import { DEFAULT_SCAN_TOPPINGS, normalizeMenuData } from './normalizeMenuData';

const COLD_ONLY_HINTS = ['冰沙', '氣泡', '多多', '冰茶', '鮮果', '果昔', '思慕昔', '果茶', '果韻', '葡萄柚', '檸檬'];
const TOPPING_HEADERS = ['加料', '配料', '佐料', ' topping', 'toppings'];
const CATEGORY_HINTS = ['系列', '類', '茶', '奶', '特調', '拿鐵', '純茶', '鮮奶', '咖啡'];
const NOISE_HINTS = [
  '價目',
  '菜單',
  'menu',
  '電話',
  '地址',
  '歡迎',
  '謝謝',
  '中杯',
  '大杯',
  '尺寸',
  '甜度',
  '冰塊',
  '外送',
  'wifi',
];

function collapseCjkSpaces(text: string): string {
  return text.replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1');
}

function normalizeLine(line: string): string {
  return collapseCjkSpaces(
    line
      .replace(/[|｜]/g, ' ')
      .replace(/[．。]/g, ' ')
      .replace(/[－—–]/g, '-')
      .replace(/NT\$/gi, '')
      .replace(/\$/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function extractPhone(text: string): string {
  const match = text.match(/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{3,4}/);
  return match ? match[0].replace(/\s+/g, '') : '';
}

function looksLikeNoise(line: string): boolean {
  const lower = line.toLowerCase();
  return NOISE_HINTS.some((hint) => lower.includes(hint.toLowerCase()));
}

function looksLikeShopName(line: string): boolean {
  return /店|製茶|茶飲|手搖|茶坊|茶所/.test(line);
}

function looksLikeCategory(line: string): boolean {
  if (/\d/.test(line)) return false;
  if (line.length < 2 || line.length > 12) return false;
  if (looksLikeNoise(line) || looksLikeShopName(line)) return false;
  return CATEGORY_HINTS.some((hint) => line.includes(hint)) || /系列|類$/.test(line);
}

function looksLikeToppingHeader(line: string): boolean {
  const compact = line.replace(/\s+/g, '').toLowerCase();
  return TOPPING_HEADERS.some((hint) => compact.includes(hint.replace(/\s+/g, '')));
}

function parsePrices(line: string): { name: string; prices: number[] } | null {
  const pair = line.match(/^(.*?)(\d{2,3})\s*[\/／]\s*(\d{2,3})\s*元?$/);
  if (pair) {
    return { name: pair[1].trim(), prices: [Number(pair[2]), Number(pair[3])] };
  }

  const dual = line.match(/^(.*?)(?:M|中杯)?\s*(\d{2,3})\s*(?:L|大杯)?\s+(\d{2,3})\s*元?$/i);
  if (dual && dual[1].trim()) {
    return { name: dual[1].replace(/[ML中大杯]/gi, '').trim(), prices: [Number(dual[2]), Number(dual[3])] };
  }

  const single = line.match(/^(.*?)(\d{2,3})\s*元?$/);
  if (single && single[1].trim()) {
    return { name: single[1].trim(), prices: [Number(single[2])] };
  }

  return null;
}

function cleanItemName(name: string): string {
  return name
    .replace(/^[\d.、.\-]+/, '')
    .replace(/[★☆*＊]/g, '')
    .replace(/[()（）]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function allowHotDrink(name: string, category: string): boolean {
  const text = `${category} ${name}`;
  return !COLD_ONLY_HINTS.some((hint) => text.includes(hint));
}

export function parseMenuText(ocrText: string): MenuData {
  const lines = ocrText
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter(Boolean);

  let shopName = '';
  let shopPhone = extractPhone(ocrText);
  let currentCategory = '招牌飲品';
  let inToppings = false;
  const categories: string[] = [];
  const items: MenuItem[] = [];
  const toppings: ToppingOption[] = [];

  for (const line of lines) {
    if (!shopPhone) {
      shopPhone = extractPhone(line);
    }

    if (looksLikeToppingHeader(line)) {
      inToppings = true;
      continue;
    }

    const parsed = parsePrices(line);
    if (parsed) {
      const name = cleanItemName(parsed.name);
      if (!name || name.length < 2) continue;
      const priceM = parsed.prices[0];
      const priceL = parsed.prices[1] ?? parsed.prices[0];
      const toppingLike =
        inToppings || (priceM <= 30 && /珍珠|椰果|粉粿|愛玉|布丁|奶蓋|仙草|茶凍|蘆薈|粉角|芋圓/.test(name));

      if (toppingLike) {
        if (priceM < 5 || priceM > 40) continue;
        toppings.push({ name: name.slice(0, 24), price: priceM });
        continue;
      }

      if (priceM < 20 || priceM > 250) continue;

      if (!categories.includes(currentCategory)) {
        categories.push(currentCategory);
      }

      items.push({
        id: `ocr_${items.length + 1}`,
        name: name.slice(0, 60),
        category: currentCategory,
        priceM,
        priceL: Math.max(priceM, priceL),
        description: '',
        allowHot: allowHotDrink(name, currentCategory),
        popular: /★|☆|推薦|招牌/.test(line),
      });
      continue;
    }

    if (!shopName && looksLikeShopName(line) && !looksLikeNoise(line) && line.length <= 20) {
      shopName = line;
      continue;
    }

    if (looksLikeCategory(line)) {
      currentCategory = line.slice(0, 30);
      inToppings = false;
      if (!categories.includes(currentCategory)) {
        categories.push(currentCategory);
      }
      continue;
    }

    if (!shopName && !looksLikeNoise(line) && !extractPhone(line) && line.length >= 2 && line.length <= 20) {
      shopName = line;
    }
  }

  return normalizeMenuData({
    shopName: shopName || '掃描手搖茶單',
    shopPhone,
    categories: categories.length > 0 ? categories : ['招牌飲品'],
    items,
    toppings: toppings.length > 0 ? toppings : DEFAULT_SCAN_TOPPINGS,
  });
}
