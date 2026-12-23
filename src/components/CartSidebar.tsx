import React from 'react';
import {
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import { SCHEMA_LIMITS, type DrinkOrder, type MenuKind, type RoomStatus } from '../types';
import {
  formatCustomization,
  summaryUnit,
  type GroupBillSummary,
} from '../utils/splitBilling';
import { menuKindOf, orderKindOf, orderUnit } from '../utils/menuKind';

interface CartSidebarProps {
  shopName: string;
  menuKind?: MenuKind;
  orders: DrinkOrder[];
  summary: GroupBillSummary;
  roomStatus: RoomStatus;
  currentUserId: string | null;
  isHost: boolean;
  isCloudRoom: boolean;
  onUpdateQty: (order: DrinkOrder, nextQty: number) => Promise<void> | void;
  onDeleteOrder: (orderId: string) => Promise<void> | void;
  onGoToSplit: () => void;
  onOpenGroupModal: () => void;
}

export const CartSidebar: React.FC<CartSidebarProps> = ({
  shopName,
  menuKind,
  orders,
  summary,
  roomStatus,
  currentUserId,
  isHost,
  isCloudRoom,
  onUpdateQty,
  onDeleteOrder,
  onGoToSplit,
  onOpenGroupModal,
}) => {
  const canEdit = roomStatus === 'open';

  return (
    <div className="bg-white border border-[#E7E5E0] rounded-3xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#EEECE7] flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#1A1D1B]">
            {isCloudRoom ? '揪團同步購物車' : '我的點單購物車'}
          </h3>
          <p className="text-xs text-[#5F6761] mt-0.5 font-num">
            {shopName} · {summary.totalCups} {summaryUnit(summary.consolidatedLines, menuKindOf({ menuKind }))} · {summary.people.length} 人
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGroupModal}
          className="min-h-[40px] px-3 rounded-xl bg-[#F3F1EC] text-[#1A1D1B] text-xs font-semibold hover:bg-[#E7E5E0] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Users className="w-3.5 h-3.5" />
          <span>{isCloudRoom ? '邀請朋友' : '揪團同步'}</span>
        </button>
      </div>

      {/* Items List */}
      <div className="divide-y divide-[#F1EFEA] max-h-[55vh] lg:max-h-[460px] overflow-y-auto px-5">
        {orders.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#F3F1EC] text-[#8A918C] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#1A1D1B]">購物車空空的</p>
            <p className="text-xs text-[#5F6761]">
              點選菜單品項即可加入。飲料可調整冰塊甜度，餐點可填備註。
            </p>
          </div>
        ) : (
          summary.people.map((person) => (
            <div key={person.key} className="py-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold text-[#1D6B4A]">
                  {person.name}
                </span>
                <span className="font-num text-xs font-semibold text-[#5F6761]">
                  小計 NT${person.drinksSubtotal}
                </span>
              </div>

              <div className="space-y-3">
                {person.orders.map((order) => {
                  const canModifyItem =
                    canEdit &&
                    (!isCloudRoom || isHost || order.userId === currentUserId);

                  return (
                    <div
                      key={order.id}
                      className="flex items-start justify-between gap-2.5"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#1A1D1B] truncate">
                          {order.drinkName}
                        </p>
                        {formatCustomization(order) && (
                          <p className="text-xs text-[#5F6761] mt-0.5 leading-snug">
                            {formatCustomization(order)}
                          </p>
                        )}
                        {order.note && (
                          <p className="text-[11px] text-[#8A918C] mt-0.5">
                            備註：{order.note}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-num text-sm font-semibold text-[#1A1D1B]">
                          ${order.totalPrice}
                        </p>
                        {canModifyItem ? (
                          <div className="mt-1.5 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(order, order.quantity - 1)}
                              aria-label={`減少一${orderUnit(orderKindOf(order))}`}
                              className="w-7 h-7 rounded-lg border border-[#E7E5E0] flex items-center justify-center text-[#5F6761] hover:bg-[#F3F1EC]"
                            >
                              {order.quantity === 1 ? (
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <span className="w-6 text-center font-num text-xs font-semibold text-[#1A1D1B]">
                              {order.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(order, order.quantity + 1)}
                              disabled={order.quantity >= SCHEMA_LIMITS.MAX_QTY}
                              aria-label={`增加一${orderUnit(orderKindOf(order))}`}
                              className="w-7 h-7 rounded-lg border border-[#E7E5E0] flex items-center justify-center text-[#5F6761] hover:bg-[#F3F1EC] disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="font-num text-xs text-[#8A918C] mt-1">
                            ×{order.quantity}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer Totals & Split CTA */}
      <div className="p-5 bg-[#FAF9F6] border-t border-[#EEECE7] space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-[#5F6761]">預估總計</span>
          <span className="font-num text-xl font-bold text-[#1A1D1B]">
            NT${summary.grandTotal}
          </span>
        </div>
        {(summary.deliveryFee > 0 || summary.discountAmount > 0) && (
          <p className="text-xs text-[#5F6761] font-num">
            含外送費 +${summary.deliveryFee} · 折扣 -${summary.discountAmount}
          </p>
        )}
        <button
          type="button"
          disabled={orders.length === 0}
          onClick={onGoToSplit}
          className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <span>整理訂購文字與分帳</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
