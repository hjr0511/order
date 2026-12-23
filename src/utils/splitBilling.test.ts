import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DrinkOrder } from '../types';
import { buildLineInviteText, buildShopOrderText, calculateGroupBill } from './splitBilling';

function order(partial: Partial<DrinkOrder> & Pick<DrinkOrder, 'id' | 'drinkName'>): DrinkOrder {
  return {
    roomId: 'local',
    userId: 'local',
    orderedByName: '我',
    category: '茶',
    size: 'M',
    sugar: '半糖',
    ice: '正常冰',
    toppings: [],
    basePrice: 60,
    toppingsPrice: 0,
    unitPrice: 60,
    quantity: 1,
    totalPrice: 60,
    note: '',
    ...partial,
  };
}

describe('buildShopOrderText', () => {
  it('lists each drink and customization instead of grouping by person', () => {
    const summary = calculateGroupBill(
      [
        order({ id: '1', drinkName: '冬瓜檸檬', totalPrice: 60, unitPrice: 60, basePrice: 60 }),
        order({
          id: '2',
          drinkName: '穀香鮮奶',
          ice: '常溫',
          sugar: '少糖',
          toppings: ['琥珀Q凍', '嫩仙草凍'],
          basePrice: 75,
          toppingsPrice: 20,
          unitPrice: 95,
          totalPrice: 95,
        }),
        order({
          id: '3',
          drinkName: '穀香鮮奶',
          ice: '微冰',
          sugar: '微糖',
          basePrice: 75,
          unitPrice: 75,
          totalPrice: 75,
        }),
      ],
      [],
      0,
      0,
      'equal_person',
    );

    assert.equal(
      buildShopOrderText({ shopName: '喫茶小舖', summary }),
      [
        '【喫茶小舖】訂購總表（共 3 杯｜總計 NT$230）',
        '1. 冬瓜檸檬 (中杯 · 正常冰 · 半糖) × 1 杯，每杯 $60，合計 $60',
        '2. 穀香鮮奶 (中杯 · 常溫 · 少糖 · 加琥珀Q凍、嫩仙草凍) × 1 杯，每杯 $95，合計 $95',
        '3. 穀香鮮奶 (中杯 · 微冰 · 微糖) × 1 杯，每杯 $75，合計 $75',
      ].join('\n'),
    );
  });

  it('merges the same drink and customization into one line', () => {
    const summary = calculateGroupBill(
      [
        order({ id: '1', drinkName: '珍珠奶茶', orderedByName: '我', quantity: 1, totalPrice: 60 }),
        order({ id: '2', drinkName: '珍珠奶茶', orderedByName: '小華', quantity: 2, totalPrice: 120 }),
      ],
      [],
      0,
      0,
      'equal_person',
    );

    assert.equal(
      buildShopOrderText({ shopName: '喫茶小舖', summary }),
      ['【喫茶小舖】訂購總表（共 3 杯｜總計 NT$180）', '1. 珍珠奶茶 (中杯 · 正常冰 · 半糖) × 3 杯，每杯 $60，合計 $180'].join('\n'),
    );
  });

  it('lists meal items without cup size, ice, or sweetness', () => {
    const summary = calculateGroupBill(
      [
        order({
          id: '1',
          drinkName: '排骨便當',
          kind: 'meal',
          size: 'M',
          sugar: '',
          ice: '',
          basePrice: 90,
          unitPrice: 90,
          totalPrice: 90,
          note: '不要辣',
        }),
        order({
          id: '2',
          drinkName: '排骨便當',
          kind: 'meal',
          orderedByName: '小華',
          size: 'M',
          sugar: '',
          ice: '',
          basePrice: 90,
          unitPrice: 90,
          quantity: 2,
          totalPrice: 180,
          note: '不要辣',
        }),
      ],
      [],
      0,
      0,
      'equal_person',
    );

    assert.equal(
      buildShopOrderText({ shopName: '池上便當', summary }),
      ['【池上便當】訂購總表（共 3 份｜總計 NT$270）', '1. 排骨便當 [不要辣] × 3 份，每份 $90，合計 $270'].join('\n'),
    );
  });
});

describe('buildLineInviteText', () => {
  it('uses meal wording for a meal group', () => {
    const text = buildLineInviteText({
      title: '午餐團',
      shopName: '池上便當',
      roomCode: 'TEA-1234',
      shareUrl: 'https://example.com/order',
      menuKind: 'meal',
    });
    assert.match(text, /揪團點餐囉/);
    assert.match(text, /選份數、加點與備註/);
    assert.doesNotMatch(text, /冰塊甜度/);
  });
});
