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

  it('keeps large-only and medium-only prices on the marked cup size', () => {
    const menu = parseMenuText(`
喫茶小舖
無咖啡因 L
黃金美穀 45
季節限定 M
黑糖薑茶 45
香醇奶茶 M L
阿君珍珠奶茶 50:65
珍珠奶茶 55
`);

    const largeOnly = menu.items.find((item) => item.name === '黃金美穀');
    const mediumOnly = menu.items.find((item) => item.name === '黑糖薑茶');
    const dual = menu.items.find((item) => item.name === '阿君珍珠奶茶');
    const samePrice = menu.items.find((item) => item.name === '珍珠奶茶');

    assert.deepEqual(largeOnly?.sizes, ['L']);
    assert.equal(largeOnly?.priceL, 45);
    assert.deepEqual(mediumOnly?.sizes, ['M']);
    assert.equal(mediumOnly?.priceM, 45);
    assert.deepEqual(dual?.sizes, ['M', 'L']);
    assert.equal(dual?.priceM, 50);
    assert.equal(dual?.priceL, 65);
    assert.deepEqual(samePrice?.sizes, ['M', 'L']);
    assert.equal(samePrice?.priceM, 55);
    assert.equal(samePrice?.priceL, 55);
  });

  it('keeps the sweetness and ice labels printed on the menu', () => {
    const menu = parseMenuText(`
喫茶小舖
無咖啡因 L
黃金美穀 45
甜度 全糖 七分 五分 三分 無糖
冰量 正常 少冰 微冰 去冰
`);
    assert.equal(menu.shopName, '喫茶小舖');
    assert.deepEqual(menu.sugarOptions, ['全糖', '七分', '五分', '三分', '無糖']);
    assert.deepEqual(menu.iceOptions, ['正常', '少冰', '微冰', '去冰']);
  });

  it('reads sweetness labels even when OCR drops the heading', () => {
    const menu = parseMenuText(`
喫茶小舖
黃金美穀 45
HE 全糖 七分 五分 三分 無糖
冰量 正常 少冰 微冰 去冰
`);
    assert.equal(menu.shopName, '喫茶小舖');
    assert.deepEqual(menu.sugarOptions, ['全糖', '七分', '五分', '三分', '無糖']);
    assert.deepEqual(menu.iceOptions, ['正常', '少冰', '微冰', '去冰']);
  });

  it('reads a bento menu as meal items with a single price', () => {
    const menu = parseMenuText(`
池上便當
便當
排骨便當 90
雞腿便當 100
`);
    assert.equal(menu.menuKind, 'meal');
    assert.equal(menu.items[0].name, '排骨便當');
    assert.equal(menu.items[0].kind, 'meal');
    assert.equal(menu.items[0].priceM, 90);
    assert.equal(menu.items[1].priceM, 100);
  });

  it('keeps four-digit meal prices instead of dropping or splitting them', () => {
    const menu = parseMenuText(`
海陸食堂
套餐
海陸雙人套餐 1280
牛排 880
雙人套餐 1000
`);
    assert.equal(menu.menuKind, 'meal');
    assert.equal(menu.items.find((item) => item.name === '海陸雙人套餐')?.priceM, 1280);
    assert.equal(menu.items.find((item) => item.name === '牛排')?.priceM, 880);
    assert.equal(menu.items.find((item) => item.name === '雙人套餐')?.priceM, 1000);
  });

  it('keeps a bento menu as meals when items have two prices or sweetness labels', () => {
    const menu = parseMenuText(`
池上便當
便當
排骨便當 90
雞腿便當 100/120
甜度 半糖 無糖 全糖
`);
    assert.equal(menu.menuKind, 'meal');
    assert.equal(menu.categories.includes('便當'), true);
    const chicken = menu.items.find((item) => item.name === '雞腿便當');
    assert.equal(chicken?.kind, 'meal');
    assert.equal(chicken?.priceM, 100);
    assert.equal(chicken?.priceL, 120);
    assert.equal(chicken?.sizes, undefined);
  });

  it('keeps bento and rice categories instead of collapsing them into drinks', () => {
    const menu = parseMenuText(`
池上便當
便當
排骨便當 90
燴飯
牛肉燴飯 110
`);
    assert.deepEqual(menu.categories, ['便當', '燴飯']);
    assert.equal(menu.items[0].category, '便當');
    assert.equal(menu.items[1].category, '燴飯');
  });

  it('reads meal add-ons as toppings', () => {
    const menu = parseMenuText(`
池上便當
排骨便當 90
加點
滷蛋 15
加飯 10
荷包蛋 20
`);
    assert.deepEqual(
      menu.toppings.map((topping) => [topping.name, topping.price]),
      [['滷蛋', 15], ['加飯', 10], ['荷包蛋', 20]],
    );
    assert.equal(menu.items.some((item) => item.name === '荷包蛋'), false);
  });

  it('splits risotto or pasta choices printed on one line', () => {
    const menu = parseMenuText(`
洋食小館
燉飯、義大利麵
青醬燉飯 / 義大利麵 280
南瓜醬燉飯 / 義大利麵 280
`);
    assert.deepEqual(menu.items.map((item) => item.name), [
      '青醬燉飯',
      '青醬義大利麵',
      '南瓜醬燉飯',
      '南瓜醬義大利麵',
    ]);
    assert.equal(menu.items[1].priceM, 280);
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
