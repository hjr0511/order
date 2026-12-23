import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type DrinkOrder,
  type GroupRoom,
  type MenuData,
  type PaymentStatus,
  type RoomStatus,
  type SplitMode,
  type UserProfile,
} from '../types';

function clampStr(value: string | undefined | null, max: number, fallback = ''): string {
  const s = String(value ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

function safeMenuItems(items: MenuData['items'], fallbackCategory: string) {
  return items.slice(0, SCHEMA_LIMITS.MAX_MENU_ITEMS).map((item, idx) => ({
    id: clampStr(item.id || `item_${idx}`, 64, `item_${idx}`),
    name: clampStr(item.name, SCHEMA_LIMITS.DRINK_NAME_MAX, '精選品項'),
    category: clampStr(item.category, SCHEMA_LIMITS.CATEGORY_MAX, fallbackCategory),
    priceM: Math.max(0, Math.min(2000, Math.round(item.priceM))),
    priceL: Math.max(0, Math.min(2000, Math.round(item.priceL))),
    ...(item.sizes?.some((size) => size === 'M' || size === 'L')
      ? { sizes: item.sizes.filter((size) => size === 'M' || size === 'L') }
      : {}),
    description: clampStr(item.description, 60),
    allowHot: Boolean(item.allowHot),
    popular: Boolean(item.popular),
    ...(item.kind === 'meal' || item.kind === 'drink' ? { kind: item.kind } : {}),
  }));
}

function safeMenuKind(menu: MenuData): 'drink' | 'meal' {
  return menu.menuKind === 'meal' ? 'meal' : 'drink';
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TEA-${suffix}`;
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      displayName: d.displayName || '飲料團員',
      linePayUrl: d.linePayUrl || '',
      lineId: d.lineId || '',
      bankHint: d.bankHint || '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const ref = doc(db, 'users', profile.uid);
    const snap = await getDoc(ref);
    const safeDisplayName = clampStr(profile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX, '飲料團員') || '飲料團員';
    const safeLinePayUrl = clampStr(profile.linePayUrl, SCHEMA_LIMITS.LINE_PAY_URL_MAX);
    const safeLineId = clampStr(profile.lineId, 60);
    const safeBankHint = clampStr(profile.bankHint, SCHEMA_LIMITS.LINE_PAY_NOTE_MAX);

    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        linePayUrl: safeLinePayUrl,
        lineId: safeLineId,
        bankHint: safeBankHint,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: profile.uid,
        displayName: safeDisplayName,
        linePayUrl: safeLinePayUrl,
        lineId: safeLineId,
        bankHint: safeBankHint,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMyRooms(uid: string): Promise<GroupRoom[]> {
  const path = 'rooms';
  try {
    const q = query(
      collection(db, 'rooms'),
      where('memberIds', 'array-contains', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        roomCode: d.roomCode,
        title: d.title,
        shopName: d.shopName,
        shopPhone: d.shopPhone || '',
        hostId: d.hostId,
        hostName: d.hostName,
        status: d.status as RoomStatus,
        deliveryFee: Number(d.deliveryFee || 0),
        discountAmount: Number(d.discountAmount || 0),
        splitMode: (d.splitMode as SplitMode) || 'equal_person',
        deadlineText: d.deadlineText || '',
        linePayUrl: d.linePayUrl || '',
        linePayNote: d.linePayNote || '',
        memberIds: Array.isArray(d.memberIds) ? d.memberIds : [],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createGroupRoom(params: {
  uid: string;
  displayName: string;
  title: string;
  menu: MenuData;
  deliveryFee: number;
  discountAmount: number;
  splitMode: SplitMode;
  deadlineText: string;
  linePayUrl: string;
  linePayNote: string;
  initialOrders?: Array<Omit<DrinkOrder, 'id' | 'roomId' | 'userId'>>;
}): Promise<string> {
  const roomCode = generateRoomCode();
  const roomId = roomCode;
  const path = `rooms/${roomId}`;

  try {
    const batch = writeBatch(db);
    const safeHostName = clampStr(params.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX, '主揪') || '主揪';
    const safeTitle = clampStr(params.title, SCHEMA_LIMITS.ROOM_TITLE_MAX, `${params.menu.shopName} 揪團`) || `${params.menu.shopName} 揪團`;
    const safeShopName = clampStr(params.menu.shopName, SCHEMA_LIMITS.SHOP_NAME_MAX, '手搖茶飲') || '手搖茶飲';
    const safeShopPhone = clampStr(params.menu.shopPhone, SCHEMA_LIMITS.SHOP_PHONE_MAX);

    const roomRef = doc(db, 'rooms', roomId);
    batch.set(roomRef, {
      roomCode,
      title: safeTitle,
      shopName: safeShopName,
      shopPhone: safeShopPhone,
      hostId: params.uid,
      hostName: safeHostName,
      status: 'open',
      deliveryFee: Math.max(0, Math.min(5000, Math.round(params.deliveryFee || 0))),
      discountAmount: Math.max(0, Math.min(5000, Math.round(params.discountAmount || 0))),
      splitMode: params.splitMode,
      deadlineText: clampStr(params.deadlineText, SCHEMA_LIMITS.DEADLINE_MAX),
      linePayUrl: clampStr(params.linePayUrl, SCHEMA_LIMITS.LINE_PAY_URL_MAX),
      linePayNote: clampStr(params.linePayNote, SCHEMA_LIMITS.LINE_PAY_NOTE_MAX),
      memberIds: [params.uid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const memberRef = doc(db, 'rooms', roomId, 'members', params.uid);
    batch.set(memberRef, {
      roomId,
      userId: params.uid,
      displayName: safeHostName,
      role: 'host',
      paymentStatus: 'unpaid',
      paymentNote: '',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const safeCategories = params.menu.categories
      .map((c) => clampStr(c, SCHEMA_LIMITS.CATEGORY_MAX))
      .filter(Boolean)
      .slice(0, SCHEMA_LIMITS.MAX_CATEGORIES);
    const safeItems = safeMenuItems(params.menu.items, safeCategories[0] || '原茶');
    const safeToppings = params.menu.toppings.slice(0, SCHEMA_LIMITS.MAX_TOPPINGS).map((t) => ({
      name: clampStr(t.name, 24),
      price: Math.max(0, Math.min(1000, Math.round(t.price))),
    }));
    const safeSugarOptions = (params.menu.sugarOptions || []).map((option) => clampStr(option, 12)).filter(Boolean).slice(0, 12);
    const safeIceOptions = (params.menu.iceOptions || []).map((option) => clampStr(option, 12)).filter(Boolean).slice(0, 12);

    const menuRef = doc(db, 'rooms', roomId, 'menus', 'current');
    batch.set(menuRef, {
      roomId,
      hostId: params.uid,
      shopName: safeShopName,
      categories: safeCategories.length > 0 ? safeCategories : ['招牌飲品'],
      items: safeItems,
      toppings: safeToppings,
      menuKind: safeMenuKind(params.menu),
      ...(safeSugarOptions.length > 0 ? { sugarOptions: safeSugarOptions } : {}),
      ...(safeIceOptions.length > 0 ? { iceOptions: safeIceOptions } : {}),
      updatedBy: params.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Migrate any local sandbox drinks the host already picked before creating the cloud room
    if (params.initialOrders && params.initialOrders.length > 0) {
      for (const ord of params.initialOrders.slice(0, 120)) {
        await addDrinkOrder(roomId, params.uid, ord);
      }
    }

    return roomId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinGroupRoom(
  rawRoomCode: string,
  uid: string,
  displayName: string,
): Promise<{ roomId: string; status: RoomStatus }> {
  const roomId = rawRoomCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!roomId || !SCHEMA_LIMITS.ID_PATTERN.test(roomId)) {
    throw new Error('房間代碼格式不正確，請確認後再試（例如：TEA-4829）。');
  }

  const path = `rooms/${roomId}`;
  try {
    const roomRef = doc(db, 'rooms', roomId);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error(`找不到代碼為 ${roomId} 的揪團房間，請確認連結或代碼是否正確。`);
    }

    const roomData = snap.data();
    const memberIds: string[] = Array.isArray(roomData.memberIds) ? roomData.memberIds : [];
    const status = roomData.status as RoomStatus;

    if (memberIds.includes(uid)) {
      return { roomId, status };
    }

    if (status !== 'open') {
      throw new Error('這個揪團房間已經收單或結案，無法加入新團員。');
    }

    if (memberIds.length >= SCHEMA_LIMITS.MAX_MEMBERS) {
      throw new Error('這個揪團房間已達 40 人上限。');
    }

    const batch = writeBatch(db);
    const safeName = clampStr(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX, '朋友') || '朋友';

    batch.update(roomRef, {
      memberIds: [...memberIds, uid],
      updatedAt: serverTimestamp(),
    });

    const memberRef = doc(db, 'rooms', roomId, 'members', uid);
    batch.set(memberRef, {
      roomId,
      userId: uid,
      displayName: safeName,
      role: 'member',
      paymentStatus: 'unpaid',
      paymentNote: '',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { roomId, status };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('找不到') || err.message.includes('已經收單') || err.message.includes('上限'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateRoomMenu(
  roomId: string,
  uid: string,
  menu: MenuData,
): Promise<void> {
  const path = `rooms/${roomId}/menus/current`;
  try {
    const safeShopName = clampStr(menu.shopName, SCHEMA_LIMITS.SHOP_NAME_MAX, '手搖茶飲') || '手搖茶飲';
    const safeCategories = menu.categories
      .map((c) => clampStr(c, SCHEMA_LIMITS.CATEGORY_MAX))
      .filter(Boolean)
      .slice(0, SCHEMA_LIMITS.MAX_CATEGORIES);
    const safeItems = safeMenuItems(menu.items, safeCategories[0] || '原茶');
    const safeToppings = menu.toppings.slice(0, SCHEMA_LIMITS.MAX_TOPPINGS).map((t) => ({
      name: clampStr(t.name, 24),
      price: Math.max(0, Math.min(1000, Math.round(t.price))),
    }));
    const safeSugarOptions = (menu.sugarOptions || []).map((option) => clampStr(option, 12)).filter(Boolean).slice(0, 12);
    const safeIceOptions = (menu.iceOptions || []).map((option) => clampStr(option, 12)).filter(Boolean).slice(0, 12);

    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', roomId, 'menus', 'current'), {
      shopName: safeShopName,
      categories: safeCategories.length > 0 ? safeCategories : ['招牌飲品'],
      items: safeItems,
      toppings: safeToppings,
      menuKind: safeMenuKind(menu),
      sugarOptions: safeSugarOptions,
      iceOptions: safeIceOptions,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'rooms', roomId), {
      shopName: safeShopName,
      shopPhone: clampStr(menu.shopPhone, SCHEMA_LIMITS.SHOP_PHONE_MAX),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateRoomSettings(
  roomId: string,
  updates: Partial<{
    title: string;
    shopName: string;
    shopPhone: string;
    status: RoomStatus;
    deliveryFee: number;
    discountAmount: number;
    splitMode: SplitMode;
    deadlineText: string;
    linePayUrl: string;
    linePayNote: string;
  }>,
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) {
      payload.title = clampStr(updates.title, SCHEMA_LIMITS.ROOM_TITLE_MAX, '飲料揪團') || '飲料揪團';
    }
    if (updates.shopName !== undefined) {
      payload.shopName = clampStr(updates.shopName, SCHEMA_LIMITS.SHOP_NAME_MAX, '手搖茶飲') || '手搖茶飲';
    }
    if (updates.shopPhone !== undefined) {
      payload.shopPhone = clampStr(updates.shopPhone, SCHEMA_LIMITS.SHOP_PHONE_MAX);
    }
    if (updates.status !== undefined) {
      payload.status = updates.status;
    }
    if (updates.deliveryFee !== undefined) {
      payload.deliveryFee = Math.max(0, Math.min(5000, Math.round(updates.deliveryFee)));
    }
    if (updates.discountAmount !== undefined) {
      payload.discountAmount = Math.max(0, Math.min(5000, Math.round(updates.discountAmount)));
    }
    if (updates.splitMode !== undefined) {
      payload.splitMode = updates.splitMode;
    }
    if (updates.deadlineText !== undefined) {
      payload.deadlineText = clampStr(updates.deadlineText, SCHEMA_LIMITS.DEADLINE_MAX);
    }
    if (updates.linePayUrl !== undefined) {
      payload.linePayUrl = clampStr(updates.linePayUrl, SCHEMA_LIMITS.LINE_PAY_URL_MAX);
    }
    if (updates.linePayNote !== undefined) {
      payload.linePayNote = clampStr(updates.linePayNote, SCHEMA_LIMITS.LINE_PAY_NOTE_MAX);
    }

    await updateDoc(doc(db, 'rooms', roomId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addDrinkOrder(
  roomId: string,
  uid: string,
  order: Omit<DrinkOrder, 'id' | 'roomId' | 'userId'>,
): Promise<string> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `rooms/${roomId}/orders/${orderId}`;
  try {
    const qty = Math.max(1, Math.min(SCHEMA_LIMITS.MAX_QTY, Math.round(order.quantity)));
    const basePrice = Math.max(0, Math.min(2000, Math.round(order.basePrice)));
    const toppingsPrice = Math.max(0, Math.min(1000, Math.round(order.toppingsPrice)));
    const unitPrice = basePrice + toppingsPrice;
    const totalPrice = unitPrice * qty;
    const kind = order.kind === 'meal' ? 'meal' : 'drink';
    const sugar = kind === 'meal' ? clampStr(order.sugar, 20) : clampStr(order.sugar, 20, '微糖') || '微糖';
    const ice = kind === 'meal' ? clampStr(order.ice, 20) : clampStr(order.ice, 20, '微冰') || '微冰';

    await setDoc(doc(db, 'rooms', roomId, 'orders', orderId), {
      roomId,
      userId: uid,
      orderedByName: clampStr(order.orderedByName, SCHEMA_LIMITS.DISPLAY_NAME_MAX, '朋友') || '朋友',
      drinkName: clampStr(order.drinkName, SCHEMA_LIMITS.DRINK_NAME_MAX, '品項') || '品項',
      category: clampStr(order.category, SCHEMA_LIMITS.CATEGORY_MAX, '品項') || '品項',
      size: order.size,
      sugar,
      ice,
      kind,
      toppings: order.toppings.slice(0, SCHEMA_LIMITS.MAX_ORDER_TOPPINGS).map((t) => clampStr(t, 24)).filter(Boolean),
      basePrice,
      toppingsPrice,
      unitPrice,
      quantity: qty,
      totalPrice,
      note: clampStr(order.note, SCHEMA_LIMITS.NOTE_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDrinkOrderQuantity(
  roomId: string,
  order: DrinkOrder,
  nextQuantity: number,
): Promise<void> {
  const path = `rooms/${roomId}/orders/${order.id}`;
  try {
    if (nextQuantity <= 0) {
      await deleteDoc(doc(db, 'rooms', roomId, 'orders', order.id));
      return;
    }
    const qty = Math.max(1, Math.min(SCHEMA_LIMITS.MAX_QTY, Math.round(nextQuantity)));
    await updateDoc(doc(db, 'rooms', roomId, 'orders', order.id), {
      quantity: qty,
      totalPrice: order.unitPrice * qty,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function clearRoomOrders(roomId: string): Promise<void> {
  const path = `rooms/${roomId}/orders`;
  try {
    const snap = await getDocs(collection(db, 'rooms', roomId, 'orders'));
    for (let index = 0; index < snap.docs.length; index += 400) {
      const batch = writeBatch(db);
      for (const orderDoc of snap.docs.slice(index, index + 400)) {
        batch.delete(orderDoc.ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteDrinkOrder(roomId: string, orderId: string): Promise<void> {
  const path = `rooms/${roomId}/orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateMemberPayment(
  roomId: string,
  memberUid: string,
  paymentStatus: PaymentStatus,
  paymentNote: string,
): Promise<void> {
  const path = `rooms/${roomId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', memberUid), {
      paymentStatus,
      paymentNote: clampStr(paymentNote, SCHEMA_LIMITS.PAYMENT_NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
