import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeMenuData } from './normalizeMenuData';

describe('normalizeMenuData', () => {
  it('keeps toppings empty when the scan finds none', () => {
    const menu = normalizeMenuData({
      shopName: '無加料茶飲',
      items: [{ name: '四季春', category: '純茶', priceM: 30, priceL: 35 }],
      toppings: [],
    });
    assert.deepEqual(menu.toppings, []);
  });

  it('keeps the toppings printed on the menu', () => {
    const menu = normalizeMenuData({
      shopName: '有加料茶飲',
      items: [{ name: '珍珠奶茶', category: '奶茶', priceM: 55, priceL: 65 }],
      toppings: [{ name: '珍珠', price: 10 }],
    });
    assert.deepEqual(menu.toppings, [{ name: '珍珠', price: 10 }]);
  });
});
