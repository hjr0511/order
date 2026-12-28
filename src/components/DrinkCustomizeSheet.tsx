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
      aria-label={`客製化 ${item.name}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden animate-sheet-up shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#D8D5CE]" />
        </div>

        {/* Header */}
        <div className="flex items-start gap-4 px-5 pt-3 pb-4 border-b border-[#EEECE7]">
          <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#F1EFEA] shrink-0">
            <img
              src={thumbUrl}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#5F6761] mb-0.5">{item.category}</p>
            <h3 className="text-lg font-bold text-[#1A1D1B] leading-snug truncate">
              {item.name}
            </h3>
            {item.description && (
              <p className="text-xs text-[#5F6761] mt-1 line-clamp-2">
                {item.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉客製化視窗"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#5F6761] hover:bg-[#F3F1EC] hover:text-[#1A1D1B] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Customization Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {isMeal && (
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[#1A1D1B]">價格</span>
              <span className="font-num text-sm font-bold text-[#1A1D1B]">NT${basePrice}</span>
            </div>
          )}

          {/* Size Selection：只有價格不同時才顯示必選 */}
          {!isMeal && !pricesAreSame && (
            <div>
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-sm font-semibold text-[#1A1D1B]">杯型尺寸</span>
                <span className="text-xs text-[#5F6761]">必選</span>
              </div>
              <div className={`grid gap-2.5 ${availableSizes.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {availableSizes.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSize(option)}
                    className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-medium flex items-center justify-between transition-all ${
                      size === option
                        ? 'border-[#1D6B4A] bg-[#1D6B4A]/8 text-[#1D6B4A]'
                        : 'border-[#E7E5E0] bg-white text-[#1A1D1B] hover:border-[#CFCBC2]'
                    }`}
                  >
                    <span>{sizeChoiceLabel(option)}</span>
                    <span className="font-num text-xs">NT${itemPriceForSize(item, option)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 價格相同時只顯示價格 */}
          {!isMeal && pricesAreSame && (
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[#1A1D1B]">價格</span>
              <span className="font-num text-sm font-bold text-[#1A1D1B]">
                NT${itemPriceForSize(item, availableSizes[0])}
              </span>
            </div>
          )}

          {/* Ice / Temperature */}
          {!isMeal && (
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <span className="text-sm font-semibold text-[#1A1D1B]">冰塊溫度</span>
              <span className="text-xs text-[#5F6761]">
                {item.allowHot ? '可做熱飲' : '限冷飲'}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {iceChoices.map((opt) => {
                const active = ice === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setIce(opt)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-sm font-medium whitespace-nowrap transition-all ${
                      active
                        ? 'border-[#1D6B4A] bg-[#1D6B4A] text-white'
                        : 'border-[#E7E5E0] bg-white text-[#1A1D1B] hover:border-[#CFCBC2]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* Sugar Level */}
          {!isMeal && (
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <span className="text-sm font-semibold text-[#1A1D1B]">甜度調整</span>
              <span className="text-xs text-[#5F6761]">必選</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {sugarChoices.map((opt) => {
                const active = sugar === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSugar(opt)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium whitespace-nowrap transition-all ${
                      active
                        ? 'border-[#1D6B4A] bg-[#1D6B4A] text-white'
                        : 'border-[#E7E5E0] bg-white text-[#1A1D1B] hover:border-[#CFCBC2]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* Toppings */}
          {toppings.length > 0 && (
            <div>
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-sm font-semibold text-[#1A1D1B]">{isMeal ? '加點' : '加料口感'}</span>
                <span className="text-xs text-[#5F6761]">可複選</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {toppings.map((t) => {
                  const active = selectedToppings.includes(t.name);
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => toggleTopping(t.name)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm flex items-center justify-between gap-2 transition-all ${
                        active
                          ? 'border-[#1D6B4A] bg-[#1D6B4A]/8 text-[#1D6B4A] font-medium'
                          : 'border-[#E7E5E0] bg-white text-[#1A1D1B] hover:border-[#CFCBC2]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{t.name}</span>
                      </span>
                      <span className="font-num text-xs shrink-0">+${t.price}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Orderer Name (For Group Split!) */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label
                htmlFor="orderer-name"
                className="text-sm font-semibold text-[#1A1D1B]"
              >
                訂購人姓名（自動歸戶分帳）
              </label>
            </div>
            <input
              id="orderer-name"
              type="text"
              value={orderedByName}
              maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
              onChange={(e) => setOrderedByName(e.target.value)}
              placeholder="輸入你的名字或幫朋友代點"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm text-[#1A1D1B] focus:outline-none focus:border-[#1D6B4A] focus:bg-white transition-colors"
            />
            {quickOrdererNames.length > 0 && (
              <div className="flex items-center gap-2 mt-2 overflow-x-auto no-scrollbar pb-1">
                {quickOrdererNames.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setOrderedByName(n)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      orderedByName === n
                        ? 'bg-[#1A1D1B] text-white'
                        : 'bg-[#F1EFEA] text-[#5F6761] hover:text-[#1A1D1B]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="drink-note"
              className="block text-sm font-semibold text-[#1A1D1B] mb-2"
            >
              備註（選填）
            </label>
            <input
              id="drink-note"
              type="text"
              value={note}
              maxLength={SCHEMA_LIMITS.NOTE_MAX}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isMeal ? '例如：不要辣、飯少一點' : '例如：不要吸管、多一點珍珠、茶味重一點'}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm text-[#1A1D1B] focus:outline-none focus:border-[#1D6B4A] focus:bg-white transition-colors"
            />
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-4 border-t border-[#EEECE7] bg-white pb-safe flex items-center gap-3">
          <div className="flex items-center border border-[#E7E5E0] rounded-xl bg-[#FAF9F6]">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label={`減少${unit}數`}
              className="min-w-[44px] min-h-[48px] flex items-center justify-center text-[#1A1D1B] hover:bg-[#EEECE7] rounded-l-xl transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-9 text-center font-num text-base font-semibold text-[#1A1D1B]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(SCHEMA_LIMITS.MAX_QTY, q + 1))}
              aria-label={`增加${unit}數`}
              className="min-w-[44px] min-h-[48px] flex items-center justify-center text-[#1A1D1B] hover:bg-[#EEECE7] rounded-r-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] active:scale-[0.98] transition-all disabled:opacity-60 flex items-center justify-between"
          >
            <span>{submitting ? '加入中...' : '加入揪團購物車'}</span>
            <span className="font-num text-base">NT${totalPrice}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
