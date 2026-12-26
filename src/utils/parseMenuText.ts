import type { DrinkSize, MenuData, MenuItem, ToppingOption } from '../types';
import { looksLikeMealItem } from './menuKind';
import { normalizeMenuData } from './normalizeMenuData';

const COLD_ONLY_HINTS = ['冰沙', '氣泡', '多多', '冰茶', '鮮果', '果昔', '思慕昔', '果茶', '果韻', '葡萄柚', '檸檬'];
const TOPPING_HEADERS = ['加料', '配料', '佐料', '加點', '加購', '加選', ' topping', 'toppings'];
const MAX_ITEM_PRICE = 2000;
const MAX_TOPPING_PRICE = 1000;
const SUGAR_TOKENS = ['一分糖', '七分糖', '五分糖', '三分糖', '正常糖', '全糖', '少糖', '半糖', '微糖', '無糖', '七分', '五分', '三分', '一分'];
const ICE_TOKENS = ['完全去冰', '正常冰', '少冰', '微冰', '去冰', '常溫', '多冰', '正常', '溫', '熱'];

function extractKnownOptions(line: string, tokens: string[]): string[] {
  const ordered = [...tokens].sort((a, b) => b.length - a.length);
  const found: string[] = [];
  let index = 0;
  while (index < line.length) {
    const match = ordered.find((token) => line.startsWith(token, index));
    if (!match) {
      index += 1;
      continue;
    }
    if (!found.includes(match)) found.push(match);
    index += match.length;
  }
  return found;
}

function readSweetnessAndIce(line: string): { sugarOptions: string[]; iceOptions: string[] } | null {
  const sugarOptions = extractKnownOptions(line.replace(/二分/g, '三分'), SUGAR_TOKENS);
  const iceOptions = extractKnownOptions(line, ICE_TOKENS);
  const hasSugar = /甜度|糖度/.test(line) || sugarOptions.length >= 3;
  const hasIce = /冰量|冰塊|冰度/.test(line) || iceOptions.length >= 3;
  if (!hasSugar && !hasIce) return null;
  return {
    sugarOptions: hasSugar ? sugarOptions : [],
    iceOptions: hasIce ? iceOptions : [],
  };
}
const CATEGORY_HINTS = [
  '系列',
  '類',
  '茶',
  '奶',
  '特調',
  '拿鐵',
  '純茶',
  '鮮奶',
  '咖啡',
  '便當',
  '燴飯',
  '炒飯',
  '飯類',
  '麵類',
  '套餐',
  '沙拉',
  '三明治',
  '咖哩',
  '咖喱',
  '甜點',
  '小點',
  '濃湯',
  '湯品',
  '義大利麵',
  '丼飯',
  '主餐',
  '輕食',
  '炸物',
  '飲品',
];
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
  return /店|舖|坊|堂|館|製茶|茶飲|手搖|茶坊|茶所|喫茶|便當|餐廳|食堂|小吃/.test(line);
}

function looksLikeCategory(line: string): boolean {
  if (/\d/.test(line)) return false;
  if (line.length < 2 || line.length > 12) return false;
  if (looksLikeNoise(line)) return false;
  if (CATEGORY_HINTS.some((hint) => line === hint || line.includes(hint)) || /系列|類$/.test(line)) return true;
  return false;
}

function looksLikeToppingHeader(line: string): boolean {
  const compact = line.replace(/\s+/g, '').toLowerCase();
  return TOPPING_HEADERS.some((hint) => compact.includes(hint.replace(/\s+/g, '')));
}

function sizesFromMarker(text: string): DrinkSize[] | null {
  const compact = text.replace(/\s+/g, '').toUpperCase();
  if (compact === 'M' || compact === '中杯') return ['M'];
  if (compact === 'L' || compact === '大杯') return ['L'];
  if (compact === 'ML' || compact === 'M/L' || compact === 'M、L' || compact === '中杯大杯' || compact === '中大杯') {
    return ['M', 'L'];
  }
  return null;
}

function splitCategoryAndSizes(line: string): { name: string; sizes: DrinkSize[] | null } {
  const match = line.match(/^(.*?)(?:\s+)?(M\s*\/\s*L|M\s*L|ML|中杯\s*大杯|中大杯|中杯|大杯|M|L)$/i);
  if (!match || !match[1].trim()) {
    return { name: line, sizes: sizesFromMarker(line) };
  }
  return { name: match[1].trim(), sizes: sizesFromMarker(match[2]) };
}

function parsePrices(line: string): { name: string; prices: number[] } | null {
  const normalizedPair = line.replace(/(\d)\s*[:：]\s*(\d)/g, '$1/$2');
  const pair = normalizedPair.match(/^(.*?)(\d{1,4})\s*[\/／]\s*(\d{1,4})\s*元?$/);
  if (pair) {
    return { name: pair[1].trim(), prices: [Number(pair[2]), Number(pair[3])] };
  }

  const dual = line.match(/^(.*?)(?:M|中杯)?\s*(\d{1,4})\s*(?:L|大杯)?\s+(\d{1,4})\s*元?$/i);
  if (dual && dual[1].trim()) {
    return { name: dual[1].replace(/[ML中大杯]/gi, '').trim(), prices: [Number(dual[2]), Number(dual[3])] };
  }

  const single = line.match(/^(.*?)(\d{1,4})\s*元?$/);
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
  let currentSizes: DrinkSize[] | null = null;
  let inToppings = false;
  const categories: string[] = [];
  const items: MenuItem[] = [];
  const toppings: ToppingOption[] = [];
  const sugarOptions: string[] = [];
  const iceOptions: string[] = [];

  for (const line of lines) {
    if (!shopPhone) {
      shopPhone = extractPhone(line);
    }

    if (looksLikeToppingHeader(line)) {
      inToppings = true;
      currentSizes = null;
      continue;
    }

    const customization = readSweetnessAndIce(line);
    if (customization) {
      for (const option of customization.sugarOptions) {
        if (!sugarOptions.includes(option)) sugarOptions.push(option);
      }
      for (const option of customization.iceOptions) {
        if (!iceOptions.includes(option)) iceOptions.push(option);
      }
      continue;
    }

    const markerSizes = sizesFromMarker(line);
    if (markerSizes && !/\d/.test(line)) {
      currentSizes = markerSizes;
      continue;
    }

    const parsed = parsePrices(line);
    if (parsed) {
      const name = cleanItemName(parsed.name.replace(/\+/g, ' '));
      if (!name || name.length < 2) continue;
      const singlePrice = parsed.prices.length === 1;
      const priceM = parsed.prices[0];
      const priceL = parsed.prices[1] ?? parsed.prices[0];
      const mealItem = looksLikeMealItem(name, currentCategory);
      const markedSizes = mealItem ? null : singlePrice ? currentSizes : (['M', 'L'] as DrinkSize[]);
      const toppingLike =
        inToppings || (priceM <= 30 && /珍珠|椰果|粉粿|愛玉|布丁|奶蓋|仙草|茶凍|蘆薈|粉角|芋圓|滷蛋|荷包蛋|加飯|加麵/.test(name));

      if (toppingLike) {
        if (priceM < 1 || priceM > MAX_TOPPING_PRICE) continue;
        toppings.push({ name: name.slice(0, 24), price: priceM });
        continue;
      }

      if (priceM < 20 || priceM > MAX_ITEM_PRICE || priceL > MAX_ITEM_PRICE) continue;

      if (!categories.includes(currentCategory)) {
        categories.push(currentCategory);
      }

      items.push({
        id: `ocr_${items.length + 1}`,
        name: name.slice(0, 60),
        category: currentCategory,
        priceM,
        priceL: Math.max(priceM, priceL),
        ...(markedSizes ? { sizes: markedSizes } : {}),
        description: '',
        allowHot: mealItem ? false : allowHotDrink(name, currentCategory),
        popular: /★|☆|推薦|招牌/.test(line),
        ...(mealItem ? { kind: 'meal' as const } : {}),
      });
      continue;
    }

    if (!shopName && looksLikeShopName(line) && !looksLikeNoise(line) && line.length <= 20) {
      shopName = line;
      continue;
    }

    const categoryLine = splitCategoryAndSizes(line);
    if (looksLikeCategory(categoryLine.name) || (categoryLine.sizes && categoryLine.name.length >= 2 && categoryLine.name.length <= 12 && !/\d/.test(categoryLine.name))) {
      currentCategory = categoryLine.name.slice(0, 30);
      currentSizes = categoryLine.sizes;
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
    shopName: shopName || '掃描菜單',
    shopPhone,
    categories: categories.length > 0 ? categories : ['招牌飲品'],
    items,
    toppings,
    sugarOptions,
    iceOptions,
  });
}
