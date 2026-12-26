import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MenuData, MenuItem, MenuKind } from '../types';
import { scanMenuImage } from '../services/clientMenuScan';
import { imageFilesFromClipboard } from '../utils/clipboardImage';
import { MAX_MENU_SCAN_IMAGES, mergeScannedMenus } from '../utils/mergeMenus';
import { formatItemPrice, itemSizes } from '../utils/menuSizes';
import { applyMenuKind, itemKindOf, looksLikeDrinkItem, looksLikeMealItem, menuKindOf } from '../utils/menuKind';

interface MenuScannerViewProps {
  currentMenu: MenuData;
  isRoomActive: boolean;
  canEditRoomMenu: boolean;
  onApplyMenu: (menu: MenuData) => Promise<void> | void;
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片檔案失敗'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        resolve({
          base64: raw.split(',')[1] || '',
          mimeType: file.type || 'image/jpeg',
          previewUrl: raw,
        });
      };
      img.onload = () => {
        const maxSide = 2400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('瀏覽器無法處理圖片壓縮'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const MenuScannerView: React.FC<MenuScannerViewProps> = ({
  currentMenu,
  isRoomActive,
  canEditRoomMenu,
  onApplyMenu,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [mergedPageCount, setMergedPageCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('正在辨識所有品項與價格...');
  const [error, setError] = useState<string | null>(null);
  const [draftMenu, setDraftMenu] = useState<MenuData | null>(null);
  const [applying, setApplying] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('');
  const [newItemPriceM, setNewItemPriceM] = useState('50');
  const [newItemPriceL, setNewItemPriceL] = useState('60');

  const handleFilesSelected = async (
    fileList: FileList | File[] | null | undefined,
    baseMenu: MenuData | null = null,
  ) => {
    const files = Array.from(fileList || []).filter((file) => file.type.startsWith('image/'));
    if (files.length === 0) return;

    const remaining = baseMenu ? Math.max(0, MAX_MENU_SCAN_IMAGES - mergedPageCount) : MAX_MENU_SCAN_IMAGES;
    const selected = files.slice(0, remaining);
    const notices: string[] = [];
    if (files.length > selected.length) {
      notices.push(`一次最多辨識 ${MAX_MENU_SCAN_IMAGES} 張菜單照片，已先處理前 ${selected.length} 張。`);
    }
    if (selected.length === 0) {
      setError(`一次最多合併 ${MAX_MENU_SCAN_IMAGES} 張菜單照片。`);
      return;
    }
    setError(notices[0] || null);
    setScanning(true);
    if (!baseMenu) {
      setDraftMenu(null);
      setPreviewUrls([]);
      setMergedPageCount(0);
    }
    setScanMessage(selected.length > 1 ? `正在辨識第 1 / ${selected.length} 張菜單...` : '正在辨識所有品項與價格...');

    const scanned: MenuData[] = baseMenu ? [baseMenu] : [];
    const failedPages: number[] = [];
    const previews: string[] = baseMenu ? [...previewUrls] : [];

    try {
      for (let index = 0; index < selected.length; index += 1) {
        const page = index + 1;
        setScanMessage(
          selected.length > 1
            ? `正在辨識第 ${page} / ${selected.length} 張菜單...`
            : '正在辨識所有品項與價格...',
        );
        try {
          const { base64, mimeType, previewUrl } = await compressImageToBase64(selected[index]);
          previews.push(previewUrl);
          setPreviewUrls([...previews]);
          const data = await scanMenuImage({
            imageBase64: base64,
            mimeType,
            previewUrl,
            onProgress: (progress) => {
              setScanMessage(
                selected.length > 1
                  ? `第 ${page} / ${selected.length} 張：${progress.message}`
                  : progress.message,
              );
            },
          });
          scanned.push(data);
        } catch {
          failedPages.push(page);
        }
      }

      const newPages = scanned.length - (baseMenu ? 1 : 0);
      if (newPages === 0) {
        throw new Error('照片中未偵測到有效的品項，請拉近拍攝菜單文字後再試。');
      }

      const data = mergeScannedMenus(scanned);
      setDraftMenu(data);
      setMergedPageCount((baseMenu ? mergedPageCount : 0) + newPages);
      setNewItemCategory((data.categories && data.categories[0]) || (data.menuKind === 'meal' ? '餐點' : '招牌飲品'));
      if (failedPages.length > 0) {
        notices.push(`第 ${failedPages.join('、')} 張沒有辨識出品項，已先合併其餘成功的照片。`);
      }
      setError(notices.length > 0 ? notices.join(' ') : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法解析菜單，請稍後再試。');
    } finally {
      setScanning(false);
    }
  };

  const handleFilesSelectedRef = useRef(handleFilesSelected);
  handleFilesSelectedRef.current = handleFilesSelected;
  const scanningRef = useRef(scanning);
  scanningRef.current = scanning;
  const draftMenuRef = useRef(draftMenu);
  draftMenuRef.current = draftMenu;

  const mergeNextRef = useRef(false);

  const startScan = (fileList: FileList | File[] | null | undefined, mergeIntoDraft = false) => {
    const baseMenu = mergeIntoDraft ? draftMenuRef.current : null;
    if (baseMenu && mergedPageCount >= MAX_MENU_SCAN_IMAGES) {
      setError(`一次最多合併 ${MAX_MENU_SCAN_IMAGES} 張菜單照片。`);
      return;
    }
    void handleFilesSelectedRef.current(fileList, baseMenu);
  };

  const startScanRef = useRef(startScan);
  startScanRef.current = startScan;

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const images = imageFilesFromClipboard(event.clipboardData);
      if (images.length === 0) return;

      event.preventDefault();
      if (scanningRef.current) return;
      startScanRef.current(images, Boolean(draftMenuRef.current));
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleUpdateDraftItem = (idx: number, patch: Partial<MenuItem>) => {
    setDraftMenu((prev) => {
      if (!prev) return prev;
      const nextItems = [...prev.items];
      nextItems[idx] = { ...nextItems[idx], ...patch };
      return { ...prev, items: nextItems };
    });
  };

  const handleRemoveDraftItem = (idx: number) => {
    setDraftMenu((prev) => {
      if (!prev) return prev;
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  };

  const handleAddManualItem = () => {
    if (!draftMenu || !newItemName.trim()) return;
    const pM = Math.max(0, Math.round(Number(newItemPriceM) || 50));
    const pL = Math.max(pM, Math.round(Number(newItemPriceL) || pM));
    const cat = newItemCategory.trim() || draftMenu.categories[0] || '招牌飲品';
    const nextCats = draftMenu.categories.includes(cat)
      ? draftMenu.categories
      : [...draftMenu.categories, cat];
    const itemName = newItemName.trim();
    const itemKind = looksLikeDrinkItem(itemName, cat)
      ? 'drink'
      : looksLikeMealItem(itemName, cat)
        ? 'meal'
        : menuKindOf(draftMenu);

    setDraftMenu({
      ...draftMenu,
      categories: nextCats,
      items: [
        {
          id: `manual_${Date.now()}`,
          name: itemName,
          category: cat,
          priceM: pM,
          priceL: itemKind === 'meal' ? pM : pL,
          description: '',
          allowHot: itemKind !== 'meal',
          popular: false,
          kind: itemKind,
          ...(itemKind === 'drink' ? { sizes: ['M', 'L'] } : {}),
        },
        ...draftMenu.items,
      ],
    });
    setNewItemName('');
  };

  const handleApply = async () => {
    if (!draftMenu || draftMenu.items.length === 0 || applying) return;
    setApplying(true);
    try {
      await onApplyMenu(draftMenu);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          startScan(e.target.files, mergeNextRef.current);
          mergeNextRef.current = false;
          e.target.value = '';
        }}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          startScan(e.target.files, mergeNextRef.current);
          mergeNextRef.current = false;
          e.target.value = '';
        }}
      />

      {/* Main Scanner Card */}
      <section className="bg-white border border-[#E7E5E0] rounded-3xl p-6 sm:p-8">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-[#1D6B4A] mb-1.5">
            AI 菜單光學辨識
          </p>
          <h2 className="text-2xl font-bold text-[#1A1D1B] tracking-tight text-balance">
            拍下飲料或餐點菜單，秒速轉成揪團點單
          </h2>
          <p className="text-sm text-[#5F6761] mt-2 leading-relaxed">
            直接拍攝紙本菜單、從相簿一次選最多 4 張價目表，或在電腦用 Win+Shift+S 截圖後按 Ctrl+V。多張照片會合成同一份菜單；辨識後可手動切換飲料或餐點，再套用給全團朋友點選。
          </p>
        </div>

        {isRoomActive && !canEditRoomMenu && (
          <div className="mt-4 p-3.5 rounded-2xl bg-[#FAF6EC] border border-[#E9DFC3] text-xs text-[#6B5416]">
            目前您正以團員身分參與「{currentMenu.shopName}」揪團，僅主揪可替換房間內的菜單；您仍可先試掃菜單預覽。
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={scanning}
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-[56px] px-5 py-3.5 rounded-2xl bg-[#1D6B4A] text-white text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-[#16553A] active:scale-[0.98] transition-all disabled:opacity-60"
          >
            <Camera className="w-5 h-5 shrink-0" />
            <span>開啟相機掃描菜單</span>
          </button>

          <button
            type="button"
            disabled={scanning}
            onClick={() => albumInputRef.current?.click()}
            className="min-h-[56px] px-5 py-3.5 rounded-2xl border border-[#D8D5CE] bg-[#FAF9F6] text-[#1A1D1B] text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-[#F1EFEA] active:scale-[0.98] transition-all disabled:opacity-60"
          >
            <ImagePlus className="w-5 h-5 shrink-0" />
            <span>從相簿上傳價目表（最多 4 張）</span>
          </button>
        </div>

        <p className="mt-3 flex items-start gap-2 text-xs text-[#5F6761] leading-relaxed">
          <ClipboardPaste className="w-4 h-4 shrink-0 mt-0.5 text-[#1D6B4A]" />
          <span>電腦可按 Win+Shift+S 截下菜單，再按 Ctrl+V 直接貼上辨識。若剪貼簿有多張圖，會一起合成同一份菜單。</span>
        </p>

        {/* Scanning State */}
        {scanning && (
          <div className="mt-6 p-6 rounded-2xl bg-[#F8F7F4] border border-[#E7E5E0] flex flex-col sm:flex-row items-center gap-5">
            {previewUrls.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                {previewUrls.map((url, index) => (
                  <img
                    key={`${url.slice(0, 24)}-${index}`}
                    src={url}
                    alt={`掃描中的菜單預覽 ${index + 1}`}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-[#E7E5E0]"
                  />
                ))}
              </div>
            )}
            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D6B4A]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{scanMessage}</span>
              </div>
              <p className="text-xs text-[#5F6761] mt-1.5">
                系統會用 AI 解析分類、品項名稱與價格。若 AI 暫時不可用，會改用本機文字辨識。辨識後可手動切換飲料或餐點。
              </p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="mt-5 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-sm text-red-800">{error}</div>
          </div>
        )}
      </section>

      {/* Scanned Draft Review & Apply */}
      {draftMenu && !scanning && (
        <section className="bg-white border border-[#E7E5E0] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EEECE7]">
            <div>
              <p className="text-xs text-[#1D6B4A] font-medium mb-1">
                辨識完成 · 共擷取 {draftMenu.items.length} 款品項
                {mergedPageCount > 1 ? ` · 已合併 ${mergedPageCount} 張照片` : ''}
              </p>
              <h3 className="text-xl font-bold text-[#1A1D1B]">
                確認並微調菜單品項
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanning || mergedPageCount >= MAX_MENU_SCAN_IMAGES}
              onClick={() => {
                mergeNextRef.current = true;
                albumInputRef.current?.click();
              }}
              className="min-h-[48px] px-4 rounded-xl border border-[#D8D5CE] bg-white text-[#1A1D1B] text-sm font-semibold hover:bg-[#F1EFEA] transition-colors disabled:opacity-50"
            >
              再加入菜單照片
            </button>
            <button
              type="button"
              disabled={applying || draftMenu.items.length === 0 || (isRoomActive && !canEditRoomMenu)}
              onClick={handleApply}
              className="min-h-[48px] px-6 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Check className="w-4 h-4" />
              <span>{applying ? '套用中...' : '套用此菜單開始點餐'}</span>
            </button>
            </div>
          </div>

          {/* Shop Info Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5F6761] mb-1.5">
                店家名稱
              </label>
              <input
                type="text"
                value={draftMenu.shopName}
                onChange={(e) =>
                  setDraftMenu({ ...draftMenu, shopName: e.target.value })
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm font-medium text-[#1A1D1B] focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5F6761] mb-1.5">
                店家電話（方便主揪叫單）
              </label>
              <input
                type="text"
                value={draftMenu.shopPhone}
                onChange={(e) =>
                  setDraftMenu({ ...draftMenu, shopPhone: e.target.value })
                }
                placeholder="例如：02-2771-8892"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm font-num text-[#1A1D1B] focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <p className="block text-xs font-medium text-[#5F6761] mb-1.5">這張菜單是</p>
            <div className="inline-flex p-1 bg-[#EEECE7] rounded-xl">
              {([
                ['drink', '飲料'],
                ['meal', '餐點'],
              ] as Array<[MenuKind, string]>).map(([kind, label]) => {
                const active = menuKindOf(draftMenu) === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setDraftMenu(applyMenuKind(draftMenu, kind, false))}
                    className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors ${
                      active ? 'bg-white text-[#1A1D1B] shadow-xs' : 'text-[#5F6761] hover:text-[#1A1D1B]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#5F6761] mt-1.5">
              {menuKindOf(draftMenu) === 'meal'
                ? '餐點只選數量、加點與備註，不會要求杯型、冰塊或甜度。'
                : '飲料可選杯型、冰塊、甜度與加料。'}
            </p>
          </div>

          {menuKindOf(draftMenu) === 'drink' && (draftMenu.sugarOptions?.length || draftMenu.iceOptions?.length) ? (
            <div className="p-4 rounded-2xl bg-[#F8F7F4] border border-[#EEECE7] space-y-2">
              {draftMenu.sugarOptions && draftMenu.sugarOptions.length > 0 && (
                <p className="text-xs text-[#1A1D1B]">
                  <span className="font-semibold">甜度 </span>
                  {draftMenu.sugarOptions.join('、')}
                </p>
              )}
              {draftMenu.iceOptions && draftMenu.iceOptions.length > 0 && (
                <p className="text-xs text-[#1A1D1B]">
                  <span className="font-semibold">冰量 </span>
                  {draftMenu.iceOptions.join('、')}
                </p>
              )}
            </div>
          ) : null}

          {/* Quick Manual Add Row */}
          <div className="p-4 rounded-2xl bg-[#F8F7F4] border border-[#EEECE7]">
            <p className="text-xs font-semibold text-[#1A1D1B] mb-3">
              補加遺漏的品項
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="品項名稱"
                className="col-span-2 sm:col-span-4 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm"
              />
              <input
                type="text"
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value)}
                placeholder="分類"
                className="col-span-2 sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm"
              />
              <input
                type="number"
                value={newItemPriceM}
                onChange={(e) => setNewItemPriceM(e.target.value)}
                placeholder={menuKindOf(draftMenu) === 'meal' ? '價格' : '中杯價'}
                className="col-span-1 sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm font-num"
              />
              {menuKindOf(draftMenu) !== 'meal' && (
              <input
                type="number"
                value={newItemPriceL}
                onChange={(e) => setNewItemPriceL(e.target.value)}
                placeholder="大杯價"
                className="col-span-1 sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm font-num"
              />
              )}
              <button
                type="button"
                onClick={handleAddManualItem}
                aria-label="新增品項"
                className="col-span-2 sm:col-span-1 min-h-[44px] rounded-xl bg-[#1A1D1B] text-white flex items-center justify-center hover:bg-[#333835] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Extracted Items Editable List */}
          <div className="divide-y divide-[#EEECE7] max-h-[440px] overflow-y-auto pr-1">
            {draftMenu.items.map((item, idx) => (
              <div
                key={item.id}
                className="py-3 flex flex-wrap sm:flex-nowrap items-center gap-2.5"
              >
                <div className="flex-1 min-w-[160px]">
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      handleUpdateDraftItem(idx, { name: e.target.value })
                    }
                    className="w-full text-sm font-medium text-[#1A1D1B] bg-transparent border-b border-transparent focus:border-[#1D6B4A] focus:outline-none py-0.5"
                  />
                  <div className="text-xs text-[#5F6761] mt-0.5">
                    {item.category}
                    {itemKindOf(draftMenu, item) === 'meal' ? '' : item.allowHot ? ' · 可熱飲' : ' · 限冷飲'}
                    {' · '}
                    {formatItemPrice({ ...item, kind: itemKindOf(draftMenu, item) })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {itemKindOf(draftMenu, item) === 'meal' ? (
                    <label className="flex items-center gap-1 text-xs text-[#5F6761]">
                      <span>價格</span>
                      <input
                        type="number"
                        value={item.priceM}
                        onChange={(e) => {
                          const price = Math.max(0, Number(e.target.value) || 0);
                          handleUpdateDraftItem(idx, { priceM: price, priceL: price });
                        }}
                        className="w-16 min-h-[38px] px-2 rounded-lg border border-[#E7E5E0] font-num text-sm text-right text-[#1A1D1B]"
                      />
                    </label>
                  ) : itemSizes(item).includes('M') && (
                    <label className="flex items-center gap-1 text-xs text-[#5F6761]">
                      <span>M</span>
                      <input
                        type="number"
                        value={item.priceM}
                        onChange={(e) => {
                          const priceM = Math.max(0, Number(e.target.value) || 0);
                          handleUpdateDraftItem(idx, itemSizes(item).includes('L') ? { priceM } : { priceM, priceL: priceM });
                        }}
                        className="w-16 min-h-[38px] px-2 rounded-lg border border-[#E7E5E0] font-num text-sm text-right text-[#1A1D1B]"
                      />
                    </label>
                  )}
                  {itemKindOf(draftMenu, item) !== 'meal' && itemSizes(item).includes('L') && (
                    <label className="flex items-center gap-1 text-xs text-[#5F6761]">
                      <span>L</span>
                      <input
                        type="number"
                        value={item.priceL}
                        onChange={(e) => {
                          const priceL = Math.max(0, Number(e.target.value) || 0);
                          handleUpdateDraftItem(idx, itemSizes(item).includes('M') ? { priceL } : { priceM: priceL, priceL });
                        }}
                        className="w-16 min-h-[38px] px-2 rounded-lg border border-[#E7E5E0] font-num text-sm text-right text-[#1A1D1B]"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveDraftItem(idx)}
                    aria-label={`刪除 ${item.name}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#8A918C] hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

    </div>
  );
};
