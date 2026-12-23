import type { DrinkOrder, MenuKind, PaymentStatus, RoomMember, SplitMode } from '../types';
import { orderKindOf, orderUnit } from './menuKind';

export interface PersonBill {
  key: string;
  name: string;
  userId: string;
  orders: DrinkOrder[];
  cupCount: number;
  drinksSubtotal: number;
  deliveryShare: number;
  discountShare: number;
  finalAmount: number;
  paymentStatus: PaymentStatus;
  paymentNote: string;
  memberId?: string;
}

export interface ConsolidatedDrinkLine {
  key: string;
  drinkName: string;
  size: 'M' | 'L';
  sugar: string;
  ice: string;
  toppings: string[];
  note: string;
  kind: MenuKind;
  totalQty: number;
  unitPrice: number;
  subtotal: number;
  orderers: string[];
}

export interface GroupBillSummary {
  totalCups: number;
  drinksTotal: number;
  deliveryFee: number;
  discountAmount: number;
  grandTotal: number;
  people: PersonBill[];
  paidTotal: number;
  unpaidTotal: number;
  consolidatedLines: ConsolidatedDrinkLine[];
}

export function formatCustomization(order: Pick<DrinkOrder, 'size' | 'ice' | 'sugar' | 'toppings' | 'kind'>): string {
  const kind = orderKindOf(order);
  const parts = kind === 'meal'
    ? []
    : [
        order.size === 'L' ? '大杯' : '中杯',
        order.ice,
        order.sugar,
      ].filter(Boolean);
  if (order.toppings.length > 0) {
    parts.push(`加${order.toppings.join('、')}`);
  }
  return parts.join(' · ');
}

export function summaryUnit(lines: Array<Pick<ConsolidatedDrinkLine, 'kind'>>, fallback: MenuKind = 'drink'): '杯' | '份' | '項' {
  if (lines.length === 0) return orderUnit(fallback);
  const kinds = new Set(lines.map((line) => line.kind));
  if (kinds.size === 1) return orderUnit(lines[0].kind);
  return '項';
}

/** Split `total` whole dollars by weight so the shares always add back to `total`. */
function allocateByWeight(total: number, weights: number[]): number[] {
  const count = weights.length;
  if (count === 0 || total <= 0) return weights.map(() => 0);

  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const effectiveWeights = weightSum > 0 ? weights : weights.map(() => 1);
  const effectiveSum = weightSum > 0 ? weightSum : count;

  const raw = effectiveWeights.map((weight) => (total * weight) / effectiveSum);
  const shares = raw.map((value) => Math.floor(value));
  let remainder = total - shares.reduce((sum, share) => sum + share, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    shares[order[i].index] += 1;
    remainder -= 1;
  }
  return shares;
}

export function calculateGroupBill(
  orders: DrinkOrder[],
  members: RoomMember[],
  deliveryFee: number,
  discountAmount: number,
  splitMode: SplitMode,
): GroupBillSummary {
  const safeDelivery = Math.max(0, Math.round(deliveryFee || 0));
  const safeDiscount = Math.max(0, Math.round(discountAmount || 0));

  const memberByUid = new Map<string, RoomMember>();
  const memberByName = new Map<string, RoomMember>();
  for (const m of members) {
    memberByUid.set(m.userId, m);
    memberByName.set(m.displayName.trim(), m);
  }

  const grouped = new Map<string, { name: string; userId: string; orders: DrinkOrder[] }>();

  for (const order of orders) {
    const cleanName = order.orderedByName.trim() || '朋友';
    const key = cleanName;
    const existing = grouped.get(key);
    if (existing) {
      existing.orders.push(order);
    } else {
      grouped.set(key, {
        name: cleanName,
        userId: order.userId,
        orders: [order],
      });
    }
  }

  const totalCups = orders.reduce((acc, o) => acc + o.quantity, 0);
  const drinksTotal = orders.reduce((acc, o) => acc + o.totalPrice, 0);
  const effectiveDiscount = Math.min(drinksTotal + safeDelivery, safeDiscount);
  const grandTotal = Math.max(0, drinksTotal + safeDelivery - effectiveDiscount);

  const people: PersonBill[] = [];
  const entries = Array.from(grouped.entries());
  const cupCounts = entries.map(([, entry]) =>
    entry.orders.reduce((sum, order) => sum + order.quantity, 0),
  );
  const drinkTotals = entries.map(([, entry]) =>
    entry.orders.reduce((sum, order) => sum + order.totalPrice, 0),
  );
  const deliveryWeights =
    splitMode === 'per_cup' && totalCups > 0 ? cupCounts : entries.map(() => 1);
  const deliveryShares = allocateByWeight(safeDelivery, deliveryWeights);
  const payableBeforeDiscount = drinkTotals.map(
    (drinks, index) => drinks + (deliveryShares[index] || 0),
  );
  const discountShares = allocateByWeight(effectiveDiscount, payableBeforeDiscount);

  entries.forEach(([key, entry], idx) => {
    const cupCount = cupCounts[idx];
    const drinksSubtotal = drinkTotals[idx];
    const deliveryShare = deliveryShares[idx] || 0;
    const discountShare = discountShares[idx] || 0;
    const finalAmount = Math.max(0, drinksSubtotal + deliveryShare - discountShare);

    const matchedMember =
      memberByName.get(entry.name) ||
      (entry.orders.length > 0 && memberByUid.get(entry.orders[0].userId)?.displayName === entry.name
        ? memberByUid.get(entry.orders[0].userId)
        : undefined);

    people.push({
      key,
      name: entry.name,
      userId: matchedMember?.userId ?? entry.userId,
      orders: entry.orders,
      cupCount,
      drinksSubtotal,
      deliveryShare,
      discountShare,
      finalAmount,
      paymentStatus: matchedMember?.paymentStatus ?? 'unpaid',
      paymentNote: matchedMember?.paymentNote ?? '',
      memberId: matchedMember?.id,
    });
  });

  people.sort((a, b) => b.finalAmount - a.finalAmount);

  const paidTotal = people
    .filter((p) => p.paymentStatus === 'confirmed')
    .reduce((sum, p) => sum + p.finalAmount, 0);
  const unpaidTotal = Math.max(0, grandTotal - paidTotal);

  // Consolidate identical drinks for calling the beverage shop
  const consolidatedMap = new Map<string, ConsolidatedDrinkLine>();
  for (const order of orders) {
    const sortedToppings = [...order.toppings].sort();
    const kind = orderKindOf(order);
    const key = [
      kind,
      order.drinkName,
      kind === 'meal' ? '' : order.size,
      kind === 'meal' ? '' : order.ice,
      kind === 'meal' ? '' : order.sugar,
      sortedToppings.join('+'),
      order.note.trim(),
    ].join('|');

    const prev = consolidatedMap.get(key);
    if (prev) {
      prev.totalQty += order.quantity;
      prev.subtotal += order.totalPrice;
      if (!prev.orderers.includes(order.orderedByName)) {
        prev.orderers.push(order.orderedByName);
      }
    } else {
      consolidatedMap.set(key, {
        key,
        drinkName: order.drinkName,
        size: order.size,
        sugar: order.sugar,
        ice: order.ice,
        toppings: [...order.toppings],
        note: order.note.trim(),
        kind,
        totalQty: order.quantity,
        unitPrice: order.unitPrice,
        subtotal: order.totalPrice,
        orderers: [order.orderedByName],
      });
    }
  }

  const consolidatedLines = Array.from(consolidatedMap.values()).sort(
    (a, b) => b.totalQty - a.totalQty || a.drinkName.localeCompare(b.drinkName, 'zh-Hant'),
  );

  return {
    totalCups,
    drinksTotal,
    deliveryFee: safeDelivery,
    discountAmount: effectiveDiscount,
    grandTotal,
    people,
    paidTotal,
    unpaidTotal,
    consolidatedLines,
  };
}

export function buildShopOrderText(params: {
  shopName: string;
  summary: GroupBillSummary;
}): string {
  const { shopName, summary } = params;
  const unit = summaryUnit(summary.consolidatedLines);
  const lines = [
    `【${shopName}】訂購總表（共 ${summary.totalCups} ${unit}｜總計 NT$${summary.grandTotal}）`,
    ...summary.consolidatedLines.map((line, i) => {
      const lineUnit = orderUnit(line.kind);
      const customization = formatCustomization(line);
      return `${i + 1}. ${line.drinkName}${customization ? ` (${customization})` : ''}${line.note ? ` [${line.note}]` : ''} × ${line.totalQty} ${lineUnit}，每${lineUnit} $${line.unitPrice}，合計 $${line.subtotal}`;
    }),
  ];
  return lines.join('\n');
}

export function buildLineInviteText(params: {
  title: string;
  shopName: string;
  roomCode: string;
  deadlineText?: string;
  shareUrl: string;
  menuKind?: 'drink' | 'meal';
}): string {
  const meal = params.menuKind === 'meal';
  const lines = [
    meal ? `🍱 揪團點餐囉！【${params.shopName}】` : `🧋 揪喝飲料囉！【${params.shopName}】`,
    `團名：${params.title}`,
    params.deadlineText ? `收單時間：${params.deadlineText}` : null,
    `房間代碼：${params.roomCode}`,
    meal
      ? `點連結直接選份數、加點與備註 👉 ${params.shareUrl}`
      : `點連結直接選冰塊甜度加料 👉 ${params.shareUrl}`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function buildLineSplitMessage(params: {
  title: string;
  shopName: string;
  summary: GroupBillSummary;
  linePayUrl?: string;
  linePayNote?: string;
  shareUrl?: string;
}): string {
  const { title, shopName, summary, linePayUrl, linePayNote, shareUrl } = params;
  const statusTag = (s: PaymentStatus) =>
    s === 'confirmed' ? '已收款' : s === 'paid_reported' ? '已回報付款' : '待付款';

  const lines: string[] = [
    `【${shopName}】揪團分帳明細`,
    `團名：${title}`,
    `共 ${summary.totalCups} ${summaryUnit(summary.consolidatedLines)}｜總計 NT$${summary.grandTotal}`,
  ];

  if (summary.deliveryFee > 0) {
    lines.push(`（含外送費 NT$${summary.deliveryFee}）`);
  }
  if (summary.discountAmount > 0) {
    lines.push(`（已折抵團購優惠 -NT$${summary.discountAmount}）`);
  }

  lines.push('──────────');

  for (const person of summary.people) {
    const drinksText = person.orders
      .map(
        (o) =>
          `  • ${o.drinkName}${formatCustomization(o) ? ` (${formatCustomization(o)})` : ''} ×${o.quantity} $${o.totalPrice}`,
      )
      .join('\n');
    const feeNote =
      person.deliveryShare > 0 || person.discountShare > 0
        ? ` [外送+${person.deliveryShare}${person.discountShare > 0 ? ` / 折抵-${person.discountShare}` : ''}]`
        : '';
    lines.push(
      `▸ ${person.name}：NT$${person.finalAmount}（${statusTag(person.paymentStatus)}）${feeNote}\n${drinksText}`,
    );
  }

  lines.push('──────────');

  if (linePayUrl) {
    lines.push(`💚 LINE Pay / 收款連結：${linePayUrl}`);
  }
  if (linePayNote) {
    lines.push(`📌 收款備註：${linePayNote}`);
  }
  if (shareUrl) {
    lines.push(`🔗 查看訂單與回報付款：${shareUrl}`);
  }

  return lines.join('\n');
}

export function buildLineShareUrl(message: string): string {
  return `https://line.me/R/share?text=${encodeURIComponent(message)}`;
}
