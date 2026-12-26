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

  it('splits a same-price risotto or pasta choice into two menu items', () => {
    const menu = normalizeMenuData({
      shopName: '洋食小館',
      menuKind: 'meal',
      items: [
        { name: '青醬燉飯 / 義大利麵', category: '燉飯、義大利麵', priceM: 280, priceL: 280 },
        { name: '青醬 橄欖油鮮蝦義大利麵', category: '燉飯、義大利麵', priceM: 380, priceL: 380 },
      ],
    });
    assert.deepEqual(menu.items.map((item) => [item.name, item.priceM]), [
      ['青醬燉飯', 280],
      ['青醬義大利麵', 280],
      ['青醬 橄欖油鮮蝦義大利麵', 380],
    ]);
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

  it('preserves explicit mixed-item kinds', () => {
    const menu = normalizeMenuData({
      shopName: '混合餐廳',
      menuKind: 'meal',
      items: [
        { name: '美式咖啡', category: '咖啡', kind: 'drink', priceM: 110, priceL: 110, sizes: ['M', 'L'] },
        { name: '香草巴斯克', category: '甜點', kind: 'meal', priceM: 130, priceL: 130 },
      ],
    });

    assert.equal(menu.items[0].kind, 'drink');
    assert.equal(menu.items[1].kind, 'meal');
  });

  it('moves scanned add-ons to toppings and drops short OCR noise', () => {
    const menu = normalizeMenuData({
      shopName: '咖啡餐廳',
      items: [
        { name: 'it', category: '招牌飲品', kind: 'drink', priceM: 150, priceL: 150 },
        { name: '燕麥奶', category: '加購區', kind: 'drink', priceM: 20, priceL: 20 },
        { name: 'Oatmilk', category: '加購區', kind: 'drink', priceM: 20, priceL: 20 },
        { name: '巧克力拿鐵', category: '招牌飲品', kind: 'drink', priceM: 20, priceL: 20 },
      ],
      toppings: [],
    });

    assert.deepEqual(menu.items.map((item) => item.name), ['巧克力拿鐵']);
    assert.deepEqual(menu.toppings, [
      { name: '燕麥奶', price: 20 },
    ]);
  });

  it('drops OCR-garbled English labels and bracket markers', () => {
    const menu = normalizeMenuData({
      shopName: '50嵐',
      items: [
        { name: 'HLEARM', category: '找好茶', kind: 'drink', priceM: 60, priceL: 60 },
        { name: 'HERADE', category: '找奶茶', kind: 'drink', priceM: 50, priceL: 50 },
        { name: 'ERO/MPC', category: '找口感', kind: 'drink', priceM: 50, priceL: 50 },
        { name: '[50]', category: '店長推薦', kind: 'drink', priceM: 60, priceL: 60 },
        { name: '茉莉綠茶', category: '找好茶', kind: 'drink', priceM: 35, priceL: 40 },
      ],
      toppings: [],
    });

    assert.deepEqual(menu.items.map((item) => item.name), ['茉莉綠茶']);
  });

  it('keeps legitimate English drink names when no Chinese text is present', () => {
    const menu = normalizeMenuData({
      shopName: 'English Tea',
      items: [
        { name: 'Honey Milk Tea', category: 'Milk Tea', kind: 'drink', priceM: 50, priceL: 60, sizes: ['M', 'L'] },
        { name: 'Lemon Black Tea', category: 'Fresh Juice', kind: 'drink', priceM: 55, priceL: 65, sizes: ['M', 'L'] },
      ],
    });

    assert.deepEqual(menu.items.map((item) => item.name), ['Honey Milk Tea', 'Lemon Black Tea']);
  });

  it('repairs garbled names from Chinese descriptions', () => {
    const menu = normalizeMenuData({
      shopName: '50嵐',
      items: [
        { name: 'HESRAR', category: '找拿鐵', kind: 'drink', description: '紅茶瑪奇朵', priceM: 60, priceL: 60, sizes: ['M', 'L'] },
        { name: 'ER/BFL', category: '找奶茶', kind: 'drink', description: '珍珠奶綠', priceM: 50, priceL: 50, sizes: ['M'] },
        { name: 'HLRRDE', category: '找拿鐵', kind: 'drink', description: 'BRw/m/ · 可熱飲 · M $50', priceM: 50, priceL: 50, sizes: ['M'] },
      ],
    });

    assert.deepEqual(menu.items.map((item) => item.name), ['紅茶瑪奇朵', '珍珠奶綠']);
  });

  it('repairs DE as 波霸奶茶 and corrects the visible OCR 81 price', () => {
    const menu = normalizeMenuData({
      shopName: '50嵐',
      items: [
        { name: 'DE:', category: '找奶茶', kind: 'drink', description: '波霸奶茶 · 可熱飲 · NT$81', priceM: 81, priceL: 81, sizes: ['M', 'L'] },
      ],
    });

    assert.equal(menu.items[0].name, '波霸奶茶');
    assert.equal(menu.items[0].priceM, 50);
    assert.equal(menu.items[0].priceL, 60);
  });

  it('supports at least 160 scanned menu items', () => {
    const menu = normalizeMenuData({
      shopName: '大型菜單',
      items: Array.from({ length: 161 }, (_, index) => ({
        name: `品項${index + 1}`,
        category: '飲品',
        kind: 'drink',
        priceM: 50,
        priceL: 60,
        sizes: ['M', 'L'],
      })),
    });

    assert.equal(menu.items.length, 160);
  });
});
