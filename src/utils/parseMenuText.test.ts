import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseMenuText } from './parseMenuText';

describe('parseMenuText', () => {
  it('parses categories, dual prices, phone, and toppings', () => {
    const menu = parseMenuText(`
春山製茶所
電話 02-2771-8892
原葉純茶
春山焙火烏龍 35/45
高山四季春青茶 35 40
鮮奶拿鐵
黑糖波霸鮮奶 65/75
加料
珍珠 10
粉粿 15
`);

    assert.equal(menu.shopName, '春山製茶所');
    assert.equal(menu.shopPhone, '02-2771-8892');
    assert.deepEqual(menu.categories, ['原葉純茶', '鮮奶拿鐵']);
    assert.equal(menu.items.length, 3);
    assert.equal(menu.items[0].name, '春山焙火烏龍');
    assert.equal(menu.items[0].priceM, 35);
    assert.equal(menu.items[0].priceL, 45);
    assert.equal(menu.items[1].priceL, 40);
    assert.equal(menu.items[2].category, '鮮奶拿鐵');
    assert.equal(menu.toppings[0].name, '珍珠');
    assert.equal(menu.toppings[1].price, 15);
  });

  it('repairs OCR spaces between Chinese characters', () => {
    const menu = parseMenuText(`
山 嵐 茶 飲
經 典 原 茶
山 嵐 春 烏 龍 35 / 40
`);

    assert.equal(menu.shopName, '山嵐茶飲');
    assert.equal(menu.items[0].name, '山嵐春烏龍');
    assert.equal(menu.items[0].category, '經典原茶');
    assert.equal(menu.items[0].priceM, 35);
    assert.equal(menu.items[0].priceL, 40);
  });

  it('marks cold-only fruit drinks', () => {
    const menu = parseMenuText(`
果韻特調
滿杯紅柚翡翠 65/75
`);
    assert.equal(menu.items[0].allowHot, false);
  });

  it('leaves toppings empty when the menu has no topping list', () => {
    const menu = parseMenuText(`
山嵐茶飲
經典原茶
山嵐春烏龍 35/40
`);
    assert.deepEqual(menu.toppings, []);
  });
});
