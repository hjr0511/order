import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatItemPrice, itemSizes, normalizeSizes } from './menuSizes';

describe('menuSizes', () => {
  it('shows only the marked cup size', () => {
    assert.equal(formatItemPrice({ priceM: 45, priceL: 45, sizes: ['L'] }), 'L $45');
    assert.equal(formatItemPrice({ priceM: 45, priceL: 45, sizes: ['M'] }), 'M $45');
    assert.equal(formatItemPrice({ priceM: 50, priceL: 65, sizes: ['M', 'L'] }), 'M $50 · L $65');
  });

  it('keeps both sizes for older menus without size marks', () => {
    assert.deepEqual(itemSizes({}), ['M', 'L']);
  });

  it('reads Chinese cup labels from a scan', () => {
    assert.deepEqual(normalizeSizes(['大杯']), ['L']);
    assert.deepEqual(normalizeSizes('中杯'), ['M']);
    assert.deepEqual(normalizeSizes(['L', 'M']), ['M', 'L']);
  });
});
