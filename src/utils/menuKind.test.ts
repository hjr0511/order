import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyMenuKind, detectMenuKind, looksLikeDrinkItem } from './menuKind';

describe('menuKind', () => {
  it('treats a bento menu as meals', () => {
    const kind = detectMenuKind({
      shopName: '池上便當',
      categories: ['便當'],
      items: [{ name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false, id: '1' }],
    });
    assert.equal(kind, 'meal');
  });

  it('keeps a drink menu as drinks when cup sizes are present', () => {
    const kind = detectMenuKind({
      shopName: '喫茶小舖',
      categories: ['鮮奶'],
      items: [{
        name: '穀香鮮奶',
        category: '鮮奶',
        priceM: 75,
        priceL: 85,
        sizes: ['M', 'L'],
        description: '',
        allowHot: false,
        popular: false,
        id: '1',
      }],
    });
    assert.equal(kind, 'drink');
  });

  it('keeps tea on a meal menu as a drink item', () => {
    assert.equal(looksLikeDrinkItem('古早味紅茶'), true);
    assert.equal(looksLikeDrinkItem('豆漿'), true);
    assert.equal(looksLikeDrinkItem('檸檬汁'), true);
    assert.equal(looksLikeDrinkItem('排骨便當'), false);
    const menu = applyMenuKind({
      shopName: '池上便當',
      shopPhone: '',
      categories: ['便當', '飲品'],
      items: [
        { id: '1', name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false },
        { id: '2', name: '古早味紅茶', category: '飲品', priceM: 25, priceL: 30, sizes: ['M', 'L'], description: '', allowHot: true, popular: false },
      ],
      toppings: [],
    }, 'meal');
    assert.equal(menu.items[0].kind, 'meal');
    assert.equal(menu.items[1].kind, 'drink');
    assert.deepEqual(menu.items[1].sizes, ['M', 'L']);
  });

  it('keeps a bento menu as meals when cup sizes or sweetness are present', () => {
    const kind = detectMenuKind({
      shopName: '池上便當',
      categories: ['便當'],
      items: [{
        name: '雞腿便當',
        category: '便當',
        priceM: 100,
        priceL: 120,
        sizes: ['M', 'L'],
        description: '',
        allowHot: false,
        popular: false,
        id: '1',
      }],
      sugarOptions: ['半糖', '無糖', '全糖'],
    });
    assert.equal(kind, 'meal');
  });

  it('keeps a drink shop as drinks when it also sells chicken', () => {
    const kind = detectMenuKind({
      shopName: '山嵐茶飲',
      categories: ['鮮奶', '小點'],
      items: [
        { id: '1', name: '珍珠奶茶', category: '鮮奶', priceM: 55, priceL: 65, sizes: ['M', 'L'], description: '', allowHot: true, popular: false },
        { id: '2', name: '雞腿排', category: '小點', priceM: 70, priceL: 70, description: '', allowHot: false, popular: false },
      ],
    });
    assert.equal(kind, 'drink');
    const menu = applyMenuKind({
      shopName: '山嵐茶飲',
      shopPhone: '',
      categories: ['鮮奶', '小點'],
      items: [
        { id: '1', name: '珍珠奶茶', category: '鮮奶', priceM: 55, priceL: 65, sizes: ['M', 'L'], description: '', allowHot: true, popular: false },
        { id: '2', name: '雞腿排', category: '小點', priceM: 70, priceL: 70, description: '', allowHot: false, popular: false },
      ],
      toppings: [],
    }, 'drink');
    assert.equal(menu.items[0].kind, 'drink');
    assert.equal(menu.items[1].kind, 'meal');
  });

  it('keeps soy milk and lemon juice as drinks on a meal menu', () => {
    const menu = applyMenuKind({
      shopName: '池上便當',
      shopPhone: '',
      categories: ['便當', '飲品'],
      items: [
        { id: '1', name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false },
        { id: '2', name: '豆漿', category: '飲品', priceM: 25, priceL: 25, description: '', allowHot: true, popular: false },
        { id: '3', name: '檸檬汁', category: '飲品', priceM: 30, priceL: 30, description: '', allowHot: false, popular: false },
      ],
      toppings: [],
    }, 'meal');
    assert.equal(menu.items[1].kind, 'drink');
    assert.equal(menu.items[2].kind, 'drink');
  });

  it('lets a manual meal switch apply to every item', () => {
    const menu = applyMenuKind({
      shopName: '池上便當',
      shopPhone: '',
      categories: ['便當', '飲品'],
      items: [
        { id: '1', name: '排骨便當', category: '便當', priceM: 90, priceL: 90, description: '', allowHot: false, popular: false },
        { id: '2', name: '古早味紅茶', category: '飲品', priceM: 25, priceL: 30, sizes: ['M', 'L'], description: '', allowHot: true, popular: false },
      ],
      toppings: [],
    }, 'meal', false);
    assert.equal(menu.menuKind, 'meal');
    assert.equal(menu.items[1].kind, 'meal');
  });

  it('keeps a manual meal choice when the menu is classified again', () => {
    const switched = applyMenuKind({
      shopName: '池上便當',
      shopPhone: '',
      categories: ['便當', '飲品'],
      items: [
        { id: '2', name: '古早味紅茶', category: '飲品', priceM: 25, priceL: 30, sizes: ['M', 'L'], description: '', allowHot: true, popular: false },
      ],
      toppings: [],
    }, 'meal', false);
    const again = applyMenuKind(switched, switched.menuKind || 'meal');
    assert.equal(again.items[0].kind, 'meal');
  });
});
