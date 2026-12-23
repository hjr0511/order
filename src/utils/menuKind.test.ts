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
