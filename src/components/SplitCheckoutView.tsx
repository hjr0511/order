import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  Phone,
  Settings2,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import type {
  GroupRoom,
  MenuKind,
  PaymentStatus,
  RoomStatus,
  SplitMode,
} from '../types';
import {
  buildLineShareUrl,
  buildLineSplitMessage,
  buildShopOrderText,
  formatCustomization,
  summaryUnit,
  type GroupBillSummary,
  type PersonBill,
} from '../utils/splitBilling';
import { menuKindOf, orderUnit } from '../utils/menuKind';

interface SplitCheckoutViewProps {
  shopName: string;
  menuKind?: MenuKind;
  shopPhone: string;
  roomTitle: string;
  activeRoom: GroupRoom | null;
  currentUserId: string | null;
  isHost: boolean;
  summary: GroupBillSummary;
  linePayUrl: string;
  linePayNote: string;
  deliveryFee: number;
  discountAmount: number;
  splitMode: SplitMode;
  onUpdateBillingSettings: (patch: {
    deliveryFee?: number;
    discountAmount?: number;
    splitMode?: SplitMode;
    linePayUrl?: string;
    linePayNote?: string;
    status?: RoomStatus;
  }) => Promise<void> | void;
  onUpdatePersonPayment: (
    person: PersonBill,
    nextStatus: PaymentStatus,
    note: string,
  ) => Promise<void> | void;
  onOpenGroupModal: () => void;
}

export const SplitCheckoutView: React.FC<SplitCheckoutViewProps> = ({
  shopName,
  menuKind,
  shopPhone,
  roomTitle,
  activeRoom,
  currentUserId,
  isHost,
  summary,
  linePayUrl,
  linePayNote,
  deliveryFee,
  discountAmount,
  splitMode,
  onUpdateBillingSettings,
  onUpdatePersonPayment,
  onOpenGroupModal,
}) => {
  const [subTab, setSubTab] = useState<'split' | 'shop_sheet'>('shop_sheet');
  const [showSettings, setShowSettings] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkedShopLines, setCheckedShopLines] = useState<Record<string, boolean>>({});

  // Editable host billing settings
  const [feeInput, setFeeInput] = useState(String(deliveryFee));
  const [discountInput, setDiscountInput] = useState(String(discountAmount));
  const [modeInput, setModeInput] = useState<SplitMode>(splitMode);
  const [urlInput, setUrlInput] = useState(linePayUrl);
  const [noteInput, setNoteInput] = useState(linePayNote);
  const [savingSettings, setSavingSettings] = useState(false);

  // LINE Quick Checkout modal state
  const [checkoutPerson, setCheckoutPerson] = useState<PersonBill | null>(null);
  const [payNote, setPayNote] = useState('');
  const [payQrUrl, setPayQrUrl] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  useEffect(() => {
    setFeeInput(String(deliveryFee));
    setDiscountInput(String(discountAmount));
    setModeInput(splitMode);
    setUrlInput(linePayUrl);
    setNoteInput(linePayNote);
  }, [deliveryFee, discountAmount, splitMode, linePayUrl, linePayNote]);

  useEffect(() => {
    if (!checkoutPerson) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCheckoutPerson(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkoutPerson]);

  useEffect(() => {
    if (!checkoutPerson || !linePayUrl) {
      setPayQrUrl('');
      return;
    }
    QRCode.toDataURL(linePayUrl, {
      width: 200,
      margin: 1,
      color: { dark: '#1A1D1B', light: '#FFFFFF' },
    })
      .then(setPayQrUrl)
      .catch(() => setPayQrUrl(''));
  }, [checkoutPerson, linePayUrl]);

  const shareUrl = activeRoom
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoom.roomCode)}`
    : '';

  const shopMessage = buildShopOrderText({ shopName, summary });
  const shopShareHref = buildLineShareUrl(shopMessage);

  const lineMessage = buildLineSplitMessage({
    title: roomTitle,
    shopName,
    summary,
    linePayUrl,
    linePayNote,
    shareUrl,
  });

  const lineShareHref = buildLineShareUrl(lineMessage);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onUpdateBillingSettings({
        deliveryFee: Math.max(0, Math.round(Number(feeInput) || 0)),
        discountAmount: Math.max(0, Math.round(Number(discountInput) || 0)),
        splitMode: modeInput,
        linePayUrl: urlInput.trim(),
        linePayNote: noteInput.trim(),
      });
      setShowSettings(false);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyShopSheet = () => {
    copyText(shopMessage, 'shop_sheet');
  };

  const paidPercent =
    summary.grandTotal > 0
      ? Math.min(100, Math.round((summary.paidTotal / summary.grandTotal) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Financial Summary Strip */}
      <section className="bg-white border border-[#E7E5E0] rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#5F6761] mb-1">
              {shopName} · {roomTitle}
            </p>
            <div className="flex items-baseline gap-3">
              <span className="font-num text-3xl font-bold text-[#1A1D1B]">
                NT${summary.grandTotal}
              </span>
              <span className="text-sm text-[#5F6761] font-num">
                共 {summary.totalCups} {summaryUnit(summary.consolidatedLines, menuKindOf({ menuKind }))} · {summary.people.length} 人
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isHost && activeRoom && activeRoom.status !== 'completed' && (
              <button
                type="button"
                onClick={() =>
                  onUpdateBillingSettings({
                    status: activeRoom.status === 'open' ? 'locked' : 'open',
                  })
                }
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#1A1D1B] hover:bg-[#F8F7F4] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {activeRoom.status === 'open' ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>收單鎖定</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>重新開放點餐</span>
                  </>
                )}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  showSettings
                    ? 'border-[#1D6B4A] bg-[#1D6B4A]/8 text-[#1D6B4A]'
                    : 'border-[#E7E5E0] text-[#1A1D1B] hover:bg-[#F8F7F4]'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>運費與 LINE 收款設定</span>
              </button>
            )}
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-[#EEECE7]">
          <div>
            <p className="text-xs text-[#5F6761]">品項小計</p>
            <p className="font-num text-base font-semibold text-[#1A1D1B] mt-0.5">
              NT${summary.drinksTotal}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5F6761]">
              外送費 / 折扣
            </p>
            <p className="font-num text-base font-semibold text-[#1A1D1B] mt-0.5">
              +{summary.deliveryFee} / -{summary.discountAmount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5F6761]">已收 / 待收</p>
            <p className="font-num text-base font-semibold text-[#1D6B4A] mt-0.5">
              ${summary.paidTotal}
              <span className="text-[#8A918C] font-normal"> / ${summary.unpaidTotal}</span>
            </p>
          </div>
        </div>

        {/* Collection Progress Bar */}
        {summary.grandTotal > 0 && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-[#5F6761] mb-1.5">
              <span>收款進度</span>
              <span className="font-num font-medium text-[#1A1D1B]">{paidPercent}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#EEECE7] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1D6B4A] transition-all duration-300"
                style={{ width: `${paidPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Collapsible Host Settings Panel */}
        {showSettings && isHost && (
          <form
            onSubmit={handleSaveSettings}
            className="mt-5 pt-5 border-t border-[#EEECE7] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1">
                  外送費（NT$）
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] font-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1">
                  團購折扣（NT$）
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] font-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1">
                  運費分攤規則
                </label>
                <select
                  value={modeInput}
                  onChange={(e) => setModeInput(e.target.value as SplitMode)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm"
                >
                  <option value="equal_person">按人數均分</option>
                  <option value="per_cup">按份數比例</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1">
                  LINE Pay / iPASS MONEY 收款連結
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://line.me/..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1">
                  LINE 收款備註 / 帳號提示
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="例：LINE ID @alex 或中信 822 末五碼私訊"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#5F6761]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] px-5 rounded-xl bg-[#1D6B4A] text-white text-xs font-semibold hover:bg-[#16553A]"
              >
                {savingSettings ? '儲存中...' : '儲存分帳與收款設定'}
              </button>
            </div>
          </form>
        )}

        {/* Primary LINE Actions */}
        <div className="mt-5 pt-5 border-t border-[#EEECE7] space-y-3">
          <div>
            <p className="text-xs font-semibold text-[#1A1D1B] mb-2">傳給店家的訂購文字</p>
            <pre className="whitespace-pre-wrap break-words rounded-2xl bg-[#F8F7F4] border border-[#EEECE7] px-4 py-3 text-sm leading-6 text-[#1A1D1B] font-sans">
              {summary.totalCups === 0
                ? '點完後，這裡會列出要傳給店家的品項、數量與金額。'
                : shopMessage}
            </pre>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={shopShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`min-h-[48px] px-5 rounded-xl bg-[#06C755] text-white text-sm font-semibold hover:bg-[#05B34C] transition-colors flex items-center justify-center gap-2 ${
                summary.totalCups === 0 ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>透過 LINE 傳給店家</span>
            </a>

            <button
              type="button"
              disabled={summary.totalCups === 0}
              onClick={() => copyText(shopMessage, 'shop_copy')}
              className="min-h-[48px] px-5 rounded-xl border border-[#D8D5CE] bg-[#FAF9F6] text-[#1A1D1B] text-sm font-semibold hover:bg-[#F1EFEA] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {copiedId === 'shop_copy' ? (
                <>
                  <Check className="w-4 h-4 text-[#1D6B4A]" />
                  <span>已複製店家訂購文字</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>複製店家訂購文字</span>
                </>
              )}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={lineShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`min-h-[44px] px-5 rounded-xl border border-[#06C755] text-[#06C755] text-sm font-semibold hover:bg-[#06C755]/8 transition-colors flex items-center justify-center gap-2 ${
                summary.totalCups === 0 ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>透過 LINE 傳送分帳明細</span>
            </a>

            <button
              type="button"
              disabled={summary.totalCups === 0}
              onClick={() => copyText(lineMessage, 'line_msg')}
              className="min-h-[44px] px-5 rounded-xl border border-[#D8D5CE] bg-white text-[#1A1D1B] text-sm font-semibold hover:bg-[#F1EFEA] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {copiedId === 'line_msg' ? (
                <>
                  <Check className="w-4 h-4 text-[#1D6B4A]" />
                  <span>已複製 LINE 分帳文字</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>複製 LINE 分帳訊息</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Switcher: Per-Person Split vs Shop Call-in Sheet */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#EEECE7] rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('split')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'split'
                ? 'bg-white text-[#1A1D1B] shadow-xs'
                : 'text-[#5F6761] hover:text-[#1A1D1B]'
            }`}
          >
            每人分帳明細（{summary.people.length}）
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shop_sheet')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'shop_sheet'
                ? 'bg-white text-[#1A1D1B] shadow-xs'
                : 'text-[#5F6761] hover:text-[#1A1D1B]'
            }`}
          >
            店家叫單總表（{summary.consolidatedLines.length}）
          </button>
        </div>

        {!activeRoom && (
          <button
            type="button"
            onClick={onOpenGroupModal}
            className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-[#1A1D1B] text-white text-xs font-semibold items-center gap-1.5 hover:bg-[#313633] whitespace-nowrap"
          >
            轉為雲端揪團同步
          </button>
        )}
      </div>

      {/* Empty State */}
      {summary.totalCups === 0 ? (
        <div className="bg-white border border-[#E7E5E0] rounded-3xl p-10 text-center">
          <p className="text-base font-semibold text-[#1A1D1B]">
            目前購物車還沒有品項
          </p>
          <p className="text-sm text-[#5F6761] mt-1">
            先從菜單挑選品項加入購物車，這裡就會整理給店家的訂購文字，並幫每個人算好金額。
          </p>
        </div>
      ) : subTab === 'split' ? (
        /* Per-Person Split List */
        <div className="space-y-3">
          {summary.people.map((person) => {
            const isConfirmed = person.paymentStatus === 'confirmed';
            const isReported = person.paymentStatus === 'paid_reported';
            const canSelfCheckout =
              !activeRoom ||
              isHost ||
              person.userId === currentUserId ||
              !person.memberId;

            return (
              <article
                key={person.key}
                className="bg-white border border-[#E7E5E0] rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#F1EFEA]">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h4 className="text-base font-bold text-[#1A1D1B]">
                        {person.name}
                      </h4>
                      <span className="text-xs text-[#5F6761]">
                        {person.cupCount} {summaryUnit(summary.consolidatedLines, menuKindOf({ menuKind }))}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs">
                      {isConfirmed ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#1D6B4A]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>已確認收款</span>
                        </span>
                      ) : isReported ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>已透過 LINE 回報付款（待主揪確認）</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#5F6761]">
                          <Wallet className="w-3.5 h-3.5" />
                          <span>尚未付款</span>
                        </span>
                      )}
                      {person.paymentNote && (
                        <span className="text-[#8A918C]">
                          · {person.paymentNote}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-num text-xl font-bold text-[#1A1D1B]">
                      NT${person.finalAmount}
                    </div>
                    {(person.deliveryShare > 0 || person.discountShare > 0) && (
                      <div className="font-num text-[11px] text-[#5F6761] mt-0.5">
                        品項 ${person.drinksSubtotal}
                        {person.deliveryShare > 0 ? ` · 外送 +$${person.deliveryShare}` : ''}
                        {person.discountShare > 0 ? ` · 折抵 -$${person.discountShare}` : ''}
                      </div>
                    )}
                  </div>
                </div>

                {/* Drink breakdown */}
                <ul className="py-3 space-y-2">
                  {person.orders.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#1A1D1B]">
                          {o.drinkName}
                        </span>
                        <span className="text-xs text-[#5F6761] ml-1.5 font-num">
                          ×{o.quantity}
                        </span>
                        {(formatCustomization(o) || o.note) && (
                          <p className="text-xs text-[#5F6761] mt-0.5">
                            {formatCustomization(o)}
                            {o.note ? `${formatCustomization(o) ? ' · ' : ''}備註：${o.note}` : ''}
                          </p>
                        )}
                      </div>
                      <span className="font-num text-sm text-[#1A1D1B] shrink-0">
                        ${o.totalPrice}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Action Row */}
                <div className="pt-3 border-t border-[#F1EFEA] flex flex-wrap items-center justify-end gap-2">
                  {canSelfCheckout && !isConfirmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutPerson(person);
                        setPayNote(person.paymentNote || '已透過 LINE Pay 轉帳');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#06C755] text-white text-xs font-semibold hover:bg-[#05B34C] transition-colors inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>LINE 快速結帳</span>
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePersonPayment(
                          person,
                          isConfirmed ? 'unpaid' : 'confirmed',
                          isConfirmed ? '' : person.paymentNote || '主揪已確認收款',
                        )
                      }
                      className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                        isConfirmed
                          ? 'border-[#E7E5E0] text-[#5F6761] hover:bg-[#F8F7F4]'
                          : 'border-[#1D6B4A] bg-[#1D6B4A]/8 text-[#1D6B4A] hover:bg-[#1D6B4A]/15'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isConfirmed ? '標記為未付款' : '主揪確認已收款'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Consolidated Shop Call-in Sheet */
        <section className="bg-white border border-[#E7E5E0] rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEECE7]">
            <div>
              <h3 className="text-base font-bold text-[#1A1D1B]">
                {shopName} 合併點單總表
              </h3>
              <p className="text-xs text-[#5F6761] mt-0.5">
                {menuKindOf({ menuKind }) === 'meal'
                  ? '已自動合併相同品項與加點，方便主揪直接唸給店員'
                  : '已自動合併相同冰塊甜度與加料的品項，方便主揪直接唸給店員'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {shopPhone && (
                <a
                  href={`tel:${shopPhone.replace(/[^0-9+]/g, '')}`}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1D6B4A] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#16553A]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="font-num">{shopPhone}</span>
                </a>
              )}
              <a
                href={shopShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#06C755] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#05B34C]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>傳給店家</span>
              </a>
              <button
                type="button"
                onClick={handleCopyShopSheet}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#1A1D1B] hover:bg-[#F8F7F4] inline-flex items-center gap-1.5"
              >
                {copiedId === 'shop_sheet' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#1D6B4A]" />
                    <span>已複製總表</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>複製叫單總表</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#F1EFEA]">
            {summary.consolidatedLines.map((line) => {
              const checked = Boolean(checkedShopLines[line.key]);
              return (
                <button
                  key={line.key}
                  type="button"
                  onClick={() =>
                    setCheckedShopLines((prev) => ({
                      ...prev,
                      [line.key]: !prev[line.key],
                    }))
                  }
                  className={`w-full text-left py-3.5 flex items-start gap-3.5 transition-opacity ${
                    checked ? 'opacity-45 line-through' : ''
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'border-[#1D6B4A] bg-[#1D6B4A] text-white'
                        : 'border-[#CFCBC2] bg-white'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-[#1A1D1B]">
                        {line.drinkName}
                      </span>
                      <span className="font-num text-base font-bold text-[#1D6B4A] shrink-0 text-right">
                        × {line.totalQty} {orderUnit(line.kind)}
                        <span className="block text-xs font-semibold text-[#1A1D1B] mt-0.5">
                          每{orderUnit(line.kind)} ${line.unitPrice} · 合計 ${line.subtotal}
                        </span>
                      </span>
                    </div>
                    {(formatCustomization(line) || line.note) && (
                      <p className="text-xs text-[#5F6761] mt-0.5">
                        {formatCustomization(line)}
                        {line.note ? `${formatCustomization(line) ? ' · ' : ''}備註：${line.note}` : ''}
                      </p>
                    )}
                    <p className="text-[11px] text-[#8A918C] mt-1">
                      點餐人：{line.orderers.join('、')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* LINE Quick Checkout Bottom Sheet / Modal */}
      {checkoutPerson && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="LINE 快速結帳"
          onClick={() => setCheckoutPerson(null)}
        >
          <div
            className="w-full sm:max-w-md max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden animate-sheet-up shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#D8D5CE]" />
            </div>

            <div className="px-5 pt-3 pb-4 border-b border-[#EEECE7] flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#06C755]">
                  LINE 快速結帳與分帳回報
                </p>
                <h3 className="text-lg font-bold text-[#1A1D1B] mt-0.5">
                  {checkoutPerson.name} 的應付金額
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPerson(null)}
                aria-label="關閉結帳視窗"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5F6761] hover:bg-[#F3F1EC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Amount Display */}
              <div className="p-5 rounded-2xl bg-[#F8F7F4] border border-[#E7E5E0] text-center">
                <p className="text-xs text-[#5F6761]">
                  {shopName} · 共 {checkoutPerson.cupCount} {summaryUnit(summary.consolidatedLines, menuKindOf({ menuKind }))}
                </p>
                <div className="font-num text-4xl font-bold text-[#1A1D1B] my-2">
                  NT${checkoutPerson.finalAmount}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(String(checkoutPerson.finalAmount), 'amt')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D6B4A] hover:underline"
                >
                  {copiedId === 'amt' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>已複製金額</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>複製金額數字</span>
                    </>
                  )}
                </button>
              </div>

              {/* Host LINE Pay Link / QR / Note */}
              <div className="space-y-3">
                {linePayUrl ? (
                  <>
                    <a
                      href={linePayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] px-5 rounded-xl bg-[#06C755] text-white text-sm font-semibold hover:bg-[#05B34C] transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>開啟主揪 LINE Pay / iPASS MONEY 付款</span>
                    </a>
                    {payQrUrl && (
                      <div className="text-center pt-1">
                        <div className="inline-block p-2.5 bg-white rounded-2xl border border-[#E7E5E0]">
                          <img
                            src={payQrUrl}
                            alt="主揪 LINE Pay 收款 QR Code"
                            className="w-36 h-36"
                          />
                        </div>
                        <p className="text-[11px] text-[#5F6761] mt-1.5">
                          也可使用手機 LINE 掃描此 QR Code 快速轉帳
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <a
                    href={buildLineShareUrl(
                      `我已準備好付款【${shopName}】餐費 NT$${checkoutPerson.finalAmount}（${checkoutPerson.name}），請問主揪 LINE Pay / 轉帳帳號？`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] px-5 rounded-xl bg-[#06C755] text-white text-sm font-semibold hover:bg-[#05B34C] transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>透過 LINE 聯繫主揪付款</span>
                  </a>
                )}

                {linePayNote && (
                  <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] flex items-center justify-between gap-2">
                    <div className="text-xs text-[#1A1D1B] min-w-0">
                      <span className="text-[#5F6761] block mb-0.5">主揪收款資訊</span>
                      <span className="font-medium break-all">{linePayNote}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(linePayNote, 'pay_note')}
                      className="min-h-[38px] px-3 rounded-lg border border-[#E7E5E0] bg-white text-xs font-medium shrink-0"
                    >
                      {copiedId === 'pay_note' ? '已複製' : '複製'}
                    </button>
                  </div>
                )}
              </div>

              {/* Payment Confirmation Input */}
              <div>
                <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                  付款備註（例如：LINE Pay 已轉 / 帳號末五碼）
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="已透過 LINE Pay 轉帳"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                />
              </div>

              <button
                type="button"
                disabled={submittingPay}
                onClick={async () => {
                  setSubmittingPay(true);
                  try {
                    await onUpdatePersonPayment(
                      checkoutPerson,
                      isHost ? 'confirmed' : 'paid_reported',
                      payNote.trim() || 'LINE 已付款',
                    );
                    setCheckoutPerson(null);
                  } finally {
                    setSubmittingPay(false);
                  }
                }}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submittingPay
                    ? '更新狀態中...'
                    : isHost
                      ? '標記為已收款'
                      : '我已完成 LINE 付款（通知主揪）'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
