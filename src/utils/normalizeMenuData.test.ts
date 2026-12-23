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

  it('keeps a large-only price when the scan marks only L', () => {
    const menu = normalizeMenuData({
      shopName: '喫茶小舖',
      items: [{ name: '黃金美穀', category: '無咖啡因', priceL: 45, sizes: ['L'] }],
    });
    assert.deepEqual(menu.items[0].sizes, ['L']);
    assert.equal(menu.items[0].priceL, 45);
    assert.equal(menu.items[0].priceM, 45);
  });

  it('drops items and toppings that have no printed price', () => {
    const menu = normalizeMenuData({
      shopName: '無價菜單',
      items: [
        { name: '四季春', category: '純茶', priceM: 30, priceL: 35 },
        { name: '神秘特調', category: '純茶' },
      ],
      toppings: [
        { name: '珍珠', price: 10 },
        { name: '神秘加料' },
      ],
    });
    assert.equal(menu.items.length, 1);
    assert.equal(menu.items[0].name, '四季春');
    assert.deepEqual(menu.toppings, [{ name: '珍珠', price: 10 }]);
  });

  it('keeps topping prices above 200', () => {
    const menu = normalizeMenuData({
      shopName: '加點食堂',
      menuKind: 'meal',
      items: [{ name: '牛排', category: '主餐', priceM: 880, priceL: 880 }],
      toppings: [{ name: '升級套餐', price: 250 }],
    });
    assert.equal(menu.toppings[0].price, 250);
  });

  it('keeps menu sweetness and ice labels', () => {
    const menu = normalizeMenuData({
      shopName: '喫茶小舖',
      items: [{ name: '黃金美穀', category: '無咖啡因', priceL: 45, sizes: ['L'] }],
      sugarOptions: ['全糖', '七分', '五分', '三分', '無糖'],
      iceOptions: ['正常', '少冰', '微冰', '去冰'],
    });
    assert.deepEqual(menu.sugarOptions, ['全糖', '七分', '五分', '三分', '無糖']);
    assert.deepEqual(menu.iceOptions, ['正常', '少冰', '微冰', '去冰']);
  });
});
