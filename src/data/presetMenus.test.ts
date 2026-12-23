import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ASSETS, getHeroImage, getItemThumbnail } from './presetMenus';

describe('menu images', () => {
  it('uses the tea bar photo for drink mode and the meal photo for meal mode', () => {
    assert.equal(getHeroImage('drink'), ASSETS.heroTeaBar);
    assert.equal(getHeroImage('meal'), ASSETS.heroMeal);
  });

  it('keeps drink thumbnails for drink items and meal photos for meal items', () => {
    assert.equal(getItemThumbnail('drink', '奶茶', '珍珠奶茶'), ASSETS.bobaMilkTea);
    assert.equal(getItemThumbnail('meal', '便當', '排骨便當'), ASSETS.mealBento);
    assert.equal(getItemThumbnail('meal', '飯類', '滷肉飯'), ASSETS.mealRice);
    assert.equal(getItemThumbnail('meal', '麵類', '牛肉麵'), ASSETS.mealNoodle);
    assert.equal(getItemThumbnail('drink', '飲品', '紅茶'), ASSETS.oolongTea);
  });
});
