import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeScannedMenus } from './mergeMenus';
import type { MenuData } from '../types';

function menu(partial: Partial<MenuData> & Pick<MenuData, 'items'>): MenuData {
  return {
    shopName: partial.shopName || '掃描菜單',
    shopPhone: partial.shopPhone || '',
    categories: partial.categories || [],
    items: partial.items,
    toppings: partial.toppings || [],
    sugarOptions: partial.sugarOptions,
    iceOptions: partial.iceOptions,
    menuKind: partial.menuKind,
  };
}

describe('mergeScannedMenus', () => {
  it('combines items, categories, and add-ons from four menu pages', () => {
    const merged = mergeScannedMenus([
      menu({
        shopName: '池上便當',
        shopPhone: '02-1234-5678',
        menuKind: 'meal',
        categories: ['便當'],
        items: [{ id: 'a', name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false, kind: 'meal' }],
        toppings: [{ name: '滷蛋', price: 15 }],
      }),
      menu({
        shopName: '掃描菜單',
        menuKind: 'meal',
        categories: ['燴飯'],
        items: [{ id: 'b', name: '牛肉燴飯', category: '燴飯', priceM: 110, priceL: 110, description: '', allowHot: false, popular: false, kind: 'meal' }],
      }),
      menu({
        menuKind: 'meal',
        categories: ['麵類'],
        items: [{ id: 'c', name: '牛肉麵', category: '麵類', priceM: 120, priceL: 120, description: '', allowHot: false, popular: false, kind: 'meal' }],
      }),
      menu({
        menuKind: 'meal',
        categories: ['飲品'],
        items: [
          { id: 'd', name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false, kind: 'meal' },
          { id: 'e', name: '古早味紅茶', category: '飲品', priceM: 25, priceL: 25, description: '', allowHot: true, popular: false, kind: 'drink' },
        ],
        toppings: [{ name: '滷蛋', price: 15 }, { name: '加飯', price: 10 }],
      }),
    ]);

    assert.equal(merged.shopName, '池上便當');
    assert.equal(merged.shopPhone, '02-1234-5678');
    assert.equal(merged.menuKind, 'meal');
    assert.deepEqual(merged.items.map((item) => item.name), ['排骨便當', '牛肉燴飯', '牛肉麵', '古早味紅茶']);
    assert.equal(merged.items.find((item) => item.name === '古早味紅茶')?.kind, 'drink');
    assert.deepEqual(merged.categories, ['便當', '燴飯', '麵類', '飲品']);
    assert.deepEqual(merged.toppings, [{ name: '滷蛋', price: 15 }, { name: '加飯', price: 10 }]);
  });

  it('keeps a single scanned page unchanged', () => {
    const only = menu({
      shopName: '喫茶小舖',
      menuKind: 'drink',
      categories: ['原茶'],
      items: [{ id: 'tea', name: '烏龍茶', category: '原茶', priceM: 35, priceL: 45, description: '', allowHot: true, popular: false, kind: 'drink' }],
    });
    assert.equal(mergeScannedMenus([only]), only);
  });

  it('preserves drink and meal item types in a mixed menu', () => {
    const merged = mergeScannedMenus([
      menu({
        shopName: '混合餐廳',
        menuKind: 'meal',
        categories: ['咖啡'],
        items: [{ id: 'coffee', name: '美式咖啡', category: '咖啡', priceM: 110, priceL: 110, sizes: ['M', 'L'], description: '', allowHot: true, popular: false, kind: 'drink' }],
      }),
      menu({
        shopName: '混合餐廳',
        menuKind: 'meal',
        categories: ['義大利麵'],
        items: [{ id: 'pasta', name: '青醬義大利麵', category: '義大利麵', priceM: 280, priceL: 280, description: '', allowHot: false, popular: false, kind: 'meal' }],
      }),
    ]);

    assert.equal(merged.items.find((item) => item.name === '美式咖啡')?.kind, 'drink');
    assert.equal(merged.items.find((item) => item.name === '青醬義大利麵')?.kind, 'meal');
  });
});
