import type { MenuItem } from '../types';

const CHOICE_BASES = ['義大利麵', '燉飯', '燴飯', '炒飯', '丼飯', '白飯', '冬粉', '粄條', '米粉', '飯', '麵'];

function choiceBaseOf(name: string): string | null {
  return CHOICE_BASES.find((base) => name === base || name.endsWith(base)) || null;
}

export function splitChoiceNames(name: string): string[] {
  const trimmed = name.trim();
  if (!/[\/／]/.test(trimmed) || /\d\s*[\/／]\s*\d/.test(trimmed)) return [trimmed];

  const parts = trimmed.split(/[\/／]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return [trimmed];
  if (parts.some((part) => /^(M|L|中杯|大杯)$/i.test(part) || part.length > 30)) return [trimmed];
  if (!parts.every((part) => choiceBaseOf(part))) return [trimmed];

  const firstBase = choiceBaseOf(parts[0]);
  const prefix = firstBase ? parts[0].slice(0, -firstBase.length).trim() : '';
  const names = parts.map((part, index) => {
    if (index === 0) return part;
    const base = choiceBaseOf(part);
    if (!base || part !== base || !prefix) return part;
    return `${prefix}${base}`;
  });

  return [...new Set(names)];
}

export function splitChoiceItems(items: MenuItem[], maxItems: number): MenuItem[] {
  const split: MenuItem[] = [];
  for (const item of items) {
    const names = splitChoiceNames(item.name);
    for (const [index, name] of names.entries()) {
      if (split.length >= maxItems) return split;
      split.push({
        ...item,
        id: names.length === 1 ? item.id : `${item.id}_${index + 1}`.slice(0, 64),
        name: name.slice(0, 60),
      });
    }
  }
  return split;
}
