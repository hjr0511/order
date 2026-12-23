import type { DrinkSize, MenuItem } from '../types';

function toDrinkSize(value: unknown): DrinkSize | null {
  if (typeof value !== 'string') return null;
  const compact = value.trim().toUpperCase();
  if (compact === 'M' || value.trim() === '中杯') return 'M';
  if (compact === 'L' || value.trim() === '大杯') return 'L';
  return null;
}

export function normalizeSizes(value: unknown): DrinkSize[] | undefined {
  if (!Array.isArray(value)) {
    const single = toDrinkSize(value);
    if (single) return [single];
    if (typeof value === 'string') {
      const compact = value.trim().toUpperCase().replace(/\s+/g, '');
      if (compact === 'ML' || compact === 'M/L' || compact === 'M、L' || compact === 'BOTH' || value.trim() === '中杯大杯') {
        return ['M', 'L'];
      }
    }
    return undefined;
  }

  const found = new Set<DrinkSize>();
  for (const entry of value) {
    const size = toDrinkSize(entry);
    if (size) found.add(size);
  }
  const sizes: DrinkSize[] = [];
  if (found.has('M')) sizes.push('M');
  if (found.has('L')) sizes.push('L');
  return sizes.length > 0 ? sizes : undefined;
}

export function itemSizes(item: Pick<MenuItem, 'sizes'>): DrinkSize[] {
  const sizes = normalizeSizes(item.sizes);
  return sizes && sizes.length > 0 ? sizes : ['M', 'L'];
}

export function defaultItemSize(item: Pick<MenuItem, 'sizes'>): DrinkSize {
  return itemSizes(item)[0];
}

export function itemPriceForSize(item: Pick<MenuItem, 'priceM' | 'priceL' | 'sizes'>, size: DrinkSize): number {
  const sizes = itemSizes(item);
  const resolved = sizes.includes(size) ? size : sizes[0];
  return resolved === 'L' ? item.priceL : item.priceM;
}

export function formatItemPrice(item: Pick<MenuItem, 'priceM' | 'priceL' | 'sizes' | 'kind'>): string {
  if (item.kind === 'meal') return `NT$${item.priceM || item.priceL}`;
  const sizes = itemSizes(item);
  if (sizes.length === 1 && sizes[0] === 'M') return `M $${item.priceM}`;
  if (sizes.length === 1 && sizes[0] === 'L') return `L $${item.priceL}`;
  if (item.priceM === item.priceL) return `NT$${item.priceL}`;
  return `M $${item.priceM} · L $${item.priceL}`;
}

export function sizeChoiceLabel(size: DrinkSize): string {
  return size === 'L' ? '大杯 L' : '中杯 M';
}
