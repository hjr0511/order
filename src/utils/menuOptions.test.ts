import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultIceChoice, defaultSugarChoice, menuIceChoices, menuSugarChoices } from './menuOptions';

describe('menuOptions', () => {
  it('uses the sweetness and ice labels printed on the menu', () => {
    const sugar = menuSugarChoices({ sugarOptions: ['全糖', '七分', '五分', '三分', '無糖'] });
    const ice = menuIceChoices({ iceOptions: ['正常', '少冰', '微冰', '去冰'] }, false);
    assert.deepEqual(sugar, ['全糖', '七分', '五分', '三分', '無糖']);
    assert.deepEqual(ice, ['正常', '少冰', '微冰', '去冰']);
    assert.equal(defaultSugarChoice(sugar), '五分');
    assert.equal(defaultIceChoice(ice), '微冰');
  });

  it('keeps the previous defaults when a menu has no sweetness or ice list', () => {
    assert.deepEqual(menuSugarChoices({}), ['正常糖', '少糖', '半糖', '微糖', '一分糖', '無糖']);
    assert.equal(menuIceChoices({}, false).includes('完全去冰'), true);
    assert.equal(menuIceChoices({}, true).includes('熱'), true);
  });
});
