import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { MenuData, MenuItem } from '../types';
import { SAMPLE_SCANNED_MENUS } from '../data/presetMenus';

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
        const maxSide = 1600;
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

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftMenu, setDraftMenu] = useState<MenuData | null>(null);
  const [applying, setApplying] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('');
  const [newItemPriceM, setNewItemPriceM] = useState('50');
  const [newItemPriceL, setNewItemPriceL] = useState('60');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setScanning(true);
    setDraftMenu(null);

    try {
      const { base64, mimeType, previewUrl: url } = await compressImageToBase64(file);
      setPreviewUrl(url);

      const response = await fetch(new URL('api/scan-menu', window.location.href), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const raw = await response.text();
      let data: { error?: string } & Partial<MenuData> = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error('目前是靜態網頁，無法連線菜單辨識服務。請改用下方範例茶單，或稍後在有伺服器的環境再掃描。');
      }
      if (!response.ok) {
        throw new Error(data.error || '菜單辨識失敗，請重新拍攝清晰的菜單照片。');
      }

      setDraftMenu(data as MenuData);
      setNewItemCategory((data.categories && data.categories[0]) || '招牌飲品');
    } catch (err) {
      if (err instanceof TypeError) {
        setError('目前是靜態網頁，無法連線菜單辨識服務。請改用下方範例茶單，或稍後在有伺服器的環境再掃描。');
      } else {
        setError(err instanceof Error ? err.message : '無法解析菜單，請稍後再試。');
      }
    } finally {
      setScanning(false);
    }
  };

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

    setDraftMenu({
      ...draftMenu,
      categories: nextCats,
      items: [
        {
          id: `manual_${Date.now()}`,
          name: newItemName.trim(),
          category: cat,
          priceM: pM,
          priceL: pL,
          description: '',
          allowHot: true,
          popular: false,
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
          handleFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFileSelected(e.target.files?.[0]);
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
            拍下飲料菜單，秒速轉成揪團點單
          </h2>
          <p className="text-sm text-[#5F6761] mt-2 leading-relaxed">
            直接拍攝紙本菜單或上傳店家官網價目表截圖，系統將自動辨識店名、分類、中大杯價格與加料清單，辨識後可直接套用給全團朋友點選。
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
            <span>從相簿上傳價目表</span>
          </button>
        </div>

        {/* Scanning State */}
        {scanning && (
          <div className="mt-6 p-6 rounded-2xl bg-[#F8F7F4] border border-[#E7E5E0] flex flex-col sm:flex-row items-center gap-5">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="掃描中的菜單預覽"
                className="w-24 h-24 rounded-xl object-cover border border-[#E7E5E0] shrink-0"
              />
            )}
            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D6B4A]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>正在辨識所有飲料品項與中大杯價格...</span>
              </div>
              <p className="text-xs text-[#5F6761] mt-1.5">
                AI 正在逐行解析分類、飲品名稱、M/L 價格與加料表，通常需約 3–6 秒。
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
                辨識完成 · 共擷取 {draftMenu.items.length} 款飲品
              </p>
              <h3 className="text-xl font-bold text-[#1A1D1B]">
                確認並微調菜單品項
              </h3>
            </div>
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
                placeholder="飲品名稱"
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
                placeholder="中杯價"
                className="col-span-1 sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm font-num"
              />
              <input
                type="number"
                value={newItemPriceL}
                onChange={(e) => setNewItemPriceL(e.target.value)}
                placeholder="大杯價"
                className="col-span-1 sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-white text-sm font-num"
              />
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
                    {item.allowHot ? ' · 可熱飲' : ' · 限冷飲'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs text-[#5F6761]">
                    <span>M</span>
                    <input
                      type="number"
                      value={item.priceM}
                      onChange={(e) =>
                        handleUpdateDraftItem(idx, {
                          priceM: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-16 min-h-[38px] px-2 rounded-lg border border-[#E7E5E0] font-num text-sm text-right text-[#1A1D1B]"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-xs text-[#5F6761]">
                    <span>L</span>
                    <input
                      type="number"
                      value={item.priceL}
                      onChange={(e) =>
                        handleUpdateDraftItem(idx, {
                          priceL: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-16 min-h-[38px] px-2 rounded-lg border border-[#E7E5E0] font-num text-sm text-right text-[#1A1D1B]"
                    />
                  </label>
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

      {/* Quick Preset Tea Menus (For instant testing without a physical paper menu) */}
      <section className="bg-white border border-[#E7E5E0] rounded-3xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-4 h-4 text-[#1D6B4A]" />
          <h3 className="text-base font-bold text-[#1A1D1B]">
            手邊沒有紙本菜單？直接載入範例茶單體驗
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SAMPLE_SCANNED_MENUS.map((preset) => {
            const isCurrent = currentMenu.shopName === preset.shopName;
            return (
              <button
                key={preset.shopName}
                type="button"
                disabled={isRoomActive && !canEditRoomMenu}
                onClick={() => {
                  setDraftMenu(preset);
                  setError(null);
                  setPreviewUrl(null);
                }}
                className={`text-left p-4 rounded-2xl border transition-all disabled:opacity-50 ${
                  isCurrent
                    ? 'border-[#1D6B4A] bg-[#1D6B4A]/5'
                    : 'border-[#E7E5E0] hover:border-[#CFCBC2] bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#1A1D1B]">
                    {preset.shopName}
                  </span>
                  <span className="text-xs text-[#5F6761] font-num">
                    {preset.items.length} 品項
                  </span>
                </div>
                <p className="text-xs text-[#5F6761] mt-1">
                  {preset.categories.join(' · ')}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
