import { HOT_OPTIONS, ICE_OPTIONS, SUGAR_OPTIONS, type MenuData } from '../types';

const HOT_LABELS = new Set(['溫', '熱', '溫熱', '熱飲']);

export function menuSugarChoices(menu: Pick<MenuData, 'sugarOptions'>): string[] {
  return menu.sugarOptions && menu.sugarOptions.length > 0 ? menu.sugarOptions : [...SUGAR_OPTIONS];
}

export function menuIceChoices(menu: Pick<MenuData, 'iceOptions'>, allowHot: boolean): string[] {
  const scanned = menu.iceOptions && menu.iceOptions.length > 0;
  const base = scanned ? [...menu.iceOptions!] : [...ICE_OPTIONS];
  if (!allowHot) {
    return scanned ? base : base.filter((option) => !HOT_LABELS.has(option));
  }
  if (scanned) {
    return base.some((option) => HOT_LABELS.has(option)) ? base : [...base, '熱'];
  }
  return [...base, ...HOT_OPTIONS.filter((option) => !base.includes(option))];
}

export function defaultSugarChoice(options: string[]): string {
  return options.find((option) => option === '五分' || option === '半糖' || option === '微糖') || options[0] || '微糖';
}

export function defaultIceChoice(options: string[]): string {
  return (
    options.find((option) => option === '微冰') ||
    options.find((option) => option === '正常' || option === '正常冰') ||
    options.find((option) => !HOT_LABELS.has(option)) ||
    options[0] ||
    '微冰'
  );
}
