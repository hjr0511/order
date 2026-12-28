import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type DrinkOrder,
  type DrinkSize,
  type MenuItem,
  type MenuKind,
  type ToppingOption,
} from '../types';
import { getItemThumbnail } from '../data/presetMenus';
import { itemKindOf, orderUnit } from '../utils/menuKind';
import { defaultIceChoice, defaultSugarChoice, menuIceChoices, menuSugarChoices } from '../utils/menuOptions';
import { defaultItemSize, itemPriceForSize, itemSizes, sizeChoiceLabel } from '../utils/menuSizes';

interface DrinkCustomizeSheetProps {
  item: MenuItem;
  menuKind?: MenuKind;
  toppings: ToppingOption[];
  sugarOptions?: string[];
  iceOptions?: string[];
  defaultOrdererName: string;
  quickOrdererNames: string[];
  onClose: () => void;
  onConfirm: (order: Omit<DrinkOrder, 'id' | 'roomId' | 'userId'>) => Promise<void> | void;
}

export const DrinkCustomizeSheet: React.FC<DrinkCustomizeSheetProps> = ({
  item,
  menuKind,
  toppings,
  sugarOptions,
  iceOptions,
  defaultOrdererName,
  quickOrdererNames,
  onClose,
  onConfirm,
}) => {
  const kind = itemKindOf({ menuKind }, item);
  const isMeal = kind === 'meal';
  const unit = orderUnit(kind);
  const availableSizes = itemSizes(item);
  const sugarChoices = useMemo(() => menuSugarChoices({ sugarOptions }), [sugarOptions]);
  const iceChoices = useMemo(() => menuIceChoices({ iceOptions }, item.allowHot), [iceOptions, item.allowHot]);
  const [size, setSize] = useState<DrinkSize>(() => defaultItemSize(item));
  const [ice, setIce] = useState<string>(() => defaultIceChoice(iceChoices));
  const [sugar, setSugar] = useState<string>(() => defaultSugarChoice(sugarChoices));
  const [selectedToppings, setSelectedToppings] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [orderedByName, setOrderedByName] = useState<string>(defaultOrdererName);
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // 判斷所有可用杯型的價格是否相同
  const pricesAreSame = availableSizes.every(
    (s) => itemPriceForSize(item, s) === itemPriceForSize(item, availableSizes[0])
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const basePrice = isMeal ? item.priceM || item.priceL : itemPriceForSize(item, size);

  useEffect(() => {
    setSize(defaultItemSize(item));
    setIce(defaultIceChoice(iceChoices));
    setSugar(defaultSugarChoice(sugarChoices));
  }, [item, iceChoices, sugarChoices]);

  const toppingsPrice = useMemo(() => {
    return selectedToppings.reduce((sum, name) => {
      const found = toppings.find((t) => t.name === name);
      return sum + (found?.price ?? 0);
    }, 0);
  }, [selectedToppings, toppings]);

  const unitPrice = basePrice + toppingsPrice;
  const totalPrice = unitPrice * quantity;

  const toggleTopping = (name: string) => {
    setSelectedToppings((prev) => {
      if (prev.includes(name)) {
        return prev.filter((t) => t !== name);
      }
      if (prev.length >= SCHEMA_LIMITS.MAX_ORDER_TOPPINGS) {
        return prev;
      }
      return [...prev, name];
    });
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm({
        orderedByName: orderedByName.trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || defaultOrdererName || '我',
        drinkName: item.name,
        category: item.category,
        size: isMeal ? 'M' : size,
        sugar: isMeal ? '' : sugar,
        ice: isMeal ? '' : ice,
        toppings: selectedToppings,
        kind,
        basePrice,
        toppingsPrice,
        unitPrice,
        quantity,
        totalPrice,
        note: note.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const thumbUrl = item.imageUrl || getItemThumbnail(kind, item.category, item.name);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
