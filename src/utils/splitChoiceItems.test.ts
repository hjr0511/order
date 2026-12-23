import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitChoiceNames } from './splitChoiceItems';

describe('splitChoiceNames', () => {
  it('splits a risotto or pasta choice into two dishes with the same sauce', () => {
    assert.deepEqual(splitChoiceNames('青醬燉飯 / 義大利麵'), ['青醬燉飯', '青醬義大利麵']);
    assert.deepEqual(splitChoiceNames('蕃茄紅醬燉飯／義大利麵'), ['蕃茄紅醬燉飯', '蕃茄紅醬義大利麵']);
    assert.deepEqual(splitChoiceNames('黑松露白醬燉飯 / 義大利麵'), ['黑松露白醬燉飯', '黑松露白醬義大利麵']);
  });

  it('keeps a dish that is already only pasta or only risotto', () => {
    assert.deepEqual(splitChoiceNames('青醬 橄欖油鮮蝦義大利麵'), ['青醬 橄欖油鮮蝦義大利麵']);
    assert.deepEqual(splitChoiceNames('北海道干貝鮮蝦黑松露燉飯'), ['北海道干貝鮮蝦黑松露燉飯']);
  });

  it('does not split prices or cup sizes', () => {
    assert.deepEqual(splitChoiceNames('春山焙火烏龍 35/45'), ['春山焙火烏龍 35/45']);
    assert.deepEqual(splitChoiceNames('香醇奶茶 M/L'), ['香醇奶茶 M/L']);
  });
});
