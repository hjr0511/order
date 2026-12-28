import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  Camera,
  Coffee,
  LogOut,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  EMPTY_MENU,
  getHeroAlt,
  getHeroImage,
  getItemThumbnail,
  isBuiltInSampleMenu,
} from './data/presetMenus';
import { SCHEMA_LIMITS } from './types';
import type {
  DrinkOrder,
  GroupRoom,
  MenuData,
  MenuItem,
  PaymentStatus,
  RoomMember,
  RoomStatus,
  MenuKind,
  SplitMode,
  UserProfile,
} from './types';
import { calculateGroupBill, type PersonBill } from './utils/splitBilling';
import { formatItemPrice } from './utils/menuSizes';
import { applyMenuKind, itemKindOf, menuKindOf } from './utils/menuKind';
import {
  addDrinkOrder,
  clearRoomOrders,
  createGroupRoom,
  deleteDrinkOrder,
  fetchMyRooms,
  joinGroupRoom,
  loadUserProfile,
  saveUserProfile,
  updateDrinkOrderQuantity,
  updateMemberPayment,
  updateRoomMenu,
  updateRoomSettings,
} from './services/roomService';
import { DrinkCustomizeSheet } from './components/DrinkCustomizeSheet';
import { MenuScannerView } from './components/MenuScannerView';
import { GroupRoomModal } from './components/GroupRoomModal';
import { SplitCheckoutView } from './components/SplitCheckoutView';
import { CartSidebar } from './components/CartSidebar';

type AppTab = 'menu' | 'scan' | 'cart' | 'split';

const LOCAL_STORAGE_KEY = 'jiucha_local_sandbox_v1';

interface LocalSandboxState {
  menu: MenuData;
  orders: DrinkOrder[];
  deliveryFee: number;
  discountAmount: number;
  splitMode: SplitMode;
  linePayUrl: string;
  linePayNote: string;
  localPayments: Record<string, { status: PaymentStatus; note: string }>;
}

function loadLocalSandbox(): LocalSandboxState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.menu && Array.isArray(parsed.menu.items)) {
        const sampleMenu = isBuiltInSampleMenu(parsed.menu);
        return {
          menu: sampleMenu
            ? EMPTY_MENU
            : parsed.menu.menuKind === 'meal' || parsed.menu.menuKind === 'drink'
              ? applyMenuKind(parsed.menu, parsed.menu.menuKind)
              : parsed.menu,
          orders: sampleMenu ? [] : Array.isArray(parsed.orders) ? parsed.orders : [],
          deliveryFee: sampleMenu ? 0 : Number(parsed.deliveryFee || 0),
          discountAmount: sampleMenu ? 0 : Number(parsed.discountAmount || 0),
          splitMode: parsed.splitMode === 'per_cup' ? 'per_cup' : 'equal_person',
          linePayUrl: String(parsed.linePayUrl || ''),
          linePayNote: String(parsed.linePayNote || ''),
          localPayments: sampleMenu ? {} : parsed.localPayments || {},
        };
      }
    }
  } catch {
    // Fallback to defaults
  }
  return {
    menu: EMPTY_MENU,
    orders: [],
    deliveryFee: 0,
    discountAmount: 0,
    splitMode: 'equal_person',
    linePayUrl: '',
    linePayNote: '',
    localPayments: {},
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('menu');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Cloud Group Room state
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase() : null;
  });
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<GroupRoom | null>(null);
  const [roomMenu, setRoomMenu] = useState<MenuData | null>(null);
  const [roomMenuReady, setRoomMenuReady] = useState(false);
  const [roomOrdersReady, setRoomOrdersReady] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);
  const [roomOrders, setRoomOrders] = useState<DrinkOrder[]>([]);
  const [myRooms, setMyRooms] = useState<GroupRoom[]>([]);

  // Local Sandbox state (instant interactive ordering before signing in)
  const [localState, setLocalState] = useState<LocalSandboxState>(loadLocalSandbox);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(localState));
    } catch {
      // Ignore quota errors
    }
  }, [localState]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [prof, rooms] = await Promise.all([
            loadUserProfile(nextUser.uid),
            fetchMyRooms(nextUser.uid),
          ]);
          setProfile(prof);
          setMyRooms(rooms);
        } catch (err) {
          console.error('Failed to load initial user data:', err);
        }
      } else {
        setProfile(null);
        setMyRooms([]);
        setActiveRoomId(null);
        setActiveRoom(null);
        setRoomMenu(null);
        setRoomMenuReady(false);
        setRoomOrdersReady(false);
        setRoomMembers([]);
        setRoomOrders([]);
      }
    });
    return unsub;
  }, []);

  // Auto-join URL ?room=CODE once authenticated
  useEffect(() => {
    if (!authReady || !user || !pendingRoomCode) return;
    const code = pendingRoomCode;
    setPendingRoomCode(null);
    joinGroupRoom(code, user.uid, user.displayName || '朋友')
      .then(async ({ roomId }) => {
        setActiveRoomId(roomId);
        const rooms = await fetchMyRooms(user.uid);
        setMyRooms(rooms);
        showToast(`已成功加入揪團房間 ${roomId}`);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : '加入房間失敗');
      });
  }, [authReady, user, pendingRoomCode]);

  // Real-time Firestore listeners for active cloud room
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !activeRoomId) return;

    setActiveRoom(null);
    setRoomMenu(null);
    setRoomMenuReady(false);
    setRoomOrders([]);
    setRoomOrdersReady(false);

    const roomPath = `rooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setActiveRoom(null);
          return;
        }
        const d = snap.data();
        setActiveRoom({
          id: snap.id,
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
        });
      },
      (err) => handleFirestoreError(err, OperationType.GET, roomPath),
    );

    const menuPath = `rooms/${activeRoomId}/menus/current`;
    const unsubMenu = onSnapshot(
      doc(db, 'rooms', activeRoomId, 'menus', 'current'),
      (snap) => {
        if (!snap.exists()) {
          setRoomMenu(EMPTY_MENU);
          setRoomMenuReady(true);
          return;
        }
        const d = snap.data();
        const loadedMenu: MenuData = {
          shopName: d.shopName,
          shopPhone: activeRoom?.shopPhone || '',
          categories: Array.isArray(d.categories) ? d.categories : [],
          items: Array.isArray(d.items) ? d.items : [],
          toppings: Array.isArray(d.toppings) ? d.toppings : [],
          sugarOptions: Array.isArray(d.sugarOptions) ? d.sugarOptions : undefined,
          iceOptions: Array.isArray(d.iceOptions) ? d.iceOptions : undefined,
          menuKind: d.menuKind === 'meal' || d.menuKind === 'drink' ? d.menuKind : undefined,
        };
        setRoomMenu(loadedMenu.menuKind ? applyMenuKind(loadedMenu, loadedMenu.menuKind) : loadedMenu);
        setRoomMenuReady(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, menuPath),
    );

    const membersPath = `rooms/${activeRoomId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'members'), limit(40)),
      (snap) => {
        setRoomMembers(
          snap.docs.map((mDoc) => {
            const d = mDoc.data();
            return {
              id: mDoc.id,
              roomId: d.roomId,
              userId: d.userId,
              displayName: d.displayName,
              role: d.role,
              paymentStatus: d.paymentStatus as PaymentStatus,
              paymentNote: d.paymentNote || '',
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, membersPath),
    );

    const ordersPath = `rooms/${activeRoomId}/orders`;
    const unsubOrders = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'orders')),
      (snap) => {
        setRoomOrdersReady(true);
        setRoomOrders(
          snap.docs.map((oDoc) => {
            const d = oDoc.data();
            return {
              id: oDoc.id,
              roomId: d.roomId,
              userId: d.userId,
              orderedByName: d.orderedByName,
              drinkName: d.drinkName,
              category: d.category,
              size: d.size,
              sugar: d.sugar,
              ice: d.ice,
              toppings: Array.isArray(d.toppings) ? d.toppings : [],
              basePrice: Number(d.basePrice || 0),
              toppingsPrice: Number(d.toppingsPrice || 0),
              unitPrice: Number(d.unitPrice || 0),
              quantity: Number(d.quantity || 1),
              totalPrice: Number(d.totalPrice || 0),
              note: d.note || '',
              kind: d.kind === 'meal' || d.kind === 'drink' ? d.kind : undefined,
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, ordersPath),
    );

    return () => {
      unsubRoom();
      unsubMenu();
      unsubMembers();
      unsubOrders();
    };
  }, [authReady, uid, activeRoomId]);

  // Unified effective state (Cloud Room vs Local Sandbox)
  const roomPending = Boolean(activeRoomId && user && (!activeRoom || !roomMenuReady || !roomOrdersReady));
  const isCloudRoom = Boolean(activeRoom && activeRoomId && user && !roomPending);
  const currentMenu: MenuData = roomPending
    ? EMPTY_MENU
    : isCloudRoom && roomMenu
      ? { ...roomMenu, shopPhone: activeRoom?.shopPhone || roomMenu.shopPhone }
      : localState.menu;
  const currentOrders: DrinkOrder[] = roomPending ? [] : isCloudRoom ? roomOrders : localState.orders;
  const currentDeliveryFee = isCloudRoom ? activeRoom!.deliveryFee : localState.deliveryFee;
  const currentDiscount = isCloudRoom ? activeRoom!.discountAmount : localState.discountAmount;
  const currentSplitMode: SplitMode = isCloudRoom ? activeRoom!.splitMode : localState.splitMode;
  const currentLinePayUrl = isCloudRoom ? activeRoom!.linePayUrl : localState.linePayUrl;
  const currentLinePayNote = isCloudRoom ? activeRoom!.linePayNote : localState.linePayNote;
  const currentRoomStatus: RoomStatus = isCloudRoom ? activeRoom!.status : 'open';
  const isHost = isCloudRoom ? activeRoom!.hostId === user?.uid : true;

  const effectiveMembers: RoomMember[] = useMemo(() => {
    if (isCloudRoom) return roomMembers;
    return Object.entries(localState.localPayments).map(([name, info]) => ({
      id: name,
      roomId: 'local',
      userId: 'local',
      displayName: name,
      role: 'member',
      paymentStatus: info.status,
      paymentNote: info.note,
    }));
  }, [isCloudRoom, roomMembers, localState.localPayments]);

  const billSummary = useMemo(
    () =>
      calculateGroupBill(
        currentOrders,
        effectiveMembers,
        currentDeliveryFee,
        currentDiscount,
        currentSplitMode,
      ),
    [
      currentOrders,
      effectiveMembers,
      currentDeliveryFee,
      currentDiscount,
      currentSplitMode,
    ],
  );

  const allCategories = useMemo(() => {
    const currentKind = menuKindOf(currentMenu);
    const cats = new Set<string>();
    for (const item of currentMenu.items) {
      if (itemKindOf(currentMenu, item) === currentKind && item.category) {
        cats.add(item.category);
      }
    }
    return ['全部', ...Array.from(cats)];
  }, [currentMenu]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const currentKind = menuKindOf(currentMenu);
    return currentMenu.items.filter((item) => {
      const itemKind = itemKindOf(currentMenu, item);
      const matchKind = itemKind === currentKind;
      const matchCat =
        selectedCategory === '全部' || item.category === selectedCategory;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchKind && matchCat && matchQuery;
    });
  }, [currentMenu, selectedCategory, searchQuery]);

  const quickOrdererNames = useMemo(() => {
    const set = new Set<string>();
    if (user?.displayName) set.add(user.displayName);
    roomMembers.forEach((m) => set.add(m.displayName));
    currentOrders.forEach((o) => set.add(o.orderedByName));
    if (!isCloudRoom && set.size === 0) {
      ['我', '小美', '阿哲', '怡君'].forEach((n) => set.add(n));
    }
    return Array.from(set).slice(0, 8);
  }, [user?.displayName, roomMembers, currentOrders, isCloudRoom]);

  // Handlers
  const handleAddOrder = async (
    order: Omit<DrinkOrder, 'id' | 'roomId' | 'userId'>,
  ) => {
    if (roomPending) {
      showToast('房間菜單還在載入，請稍候再點餐');
      return;
    }
    if (isCloudRoom && activeRoomId && user) {
      if (currentRoomStatus !== 'open') {
        showToast('此揪團已收單鎖定，無法新增品項');
        return;
      }
      await addDrinkOrder(activeRoomId, user.uid, order);
      showToast(`已加入：${order.drinkName}（${order.orderedByName}）`);
    } else {
      const localOrder: DrinkOrder = {
        ...order,
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        roomId: 'local',
        userId: 'local',
      };
      setLocalState((prev) => ({
        ...prev,
        orders: [localOrder, ...prev.orders],
      }));
      showToast(`已加入：${order.drinkName}（${order.orderedByName}）`);
    }
  };

  const handleUpdateOrderQty = async (order: DrinkOrder, nextQty: number) => {
    if (isCloudRoom && activeRoomId) {
      await updateDrinkOrderQuantity(activeRoomId, order, nextQty);
    } else {
      const cappedQty = Math.min(SCHEMA_LIMITS.MAX_QTY, nextQty);
      setLocalState((prev) => ({
        ...prev,
        orders:
          cappedQty <= 0
            ? prev.orders.filter((o) => o.id !== order.id)
            : prev.orders.map((o) =>
                o.id === order.id
                  ? { ...o, quantity: cappedQty, totalPrice: o.unitPrice * cappedQty }
                  : o,
              ),
      }));
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (isCloudRoom && activeRoomId) {
      await deleteDrinkOrder(activeRoomId, orderId);
    } else {
      setLocalState((prev) => ({
        ...prev,
        orders: prev.orders.filter((o) => o.id !== orderId),
      }));
    }
  };

  const handleApplyScannedMenu = async (menu: MenuData) => {
    if (roomPending) {
      showToast('房間菜單還在載入，請稍候再更換菜單');
      return;
    }
    if (isCloudRoom && activeRoomId && user && isHost) {
      if (roomOrders.length > 0) {
        const confirmed = window.confirm(
          `套用「${menu.shopName}」會清空目前揪團的 ${roomOrders.length} 筆品項。要繼續嗎？`,
        );
        if (!confirmed) return;
      }
      await clearRoomOrders(activeRoomId);
      await updateRoomMenu(activeRoomId, user.uid, menu);
      showToast(`已更新揪團菜單：${menu.shopName}（${menu.items.length} 品項）`);
    } else {
      if (localState.orders.length > 0) {
        const confirmed = window.confirm(
          `套用「${menu.shopName}」會清空目前購物車的 ${localState.orders.length} 筆品項，並重設外送費與折扣。要繼續嗎？`,
        );
        if (!confirmed) return;
      }
      setLocalState((prev) => ({
        ...prev,
        menu,
        orders: [],
        deliveryFee: 0,
        discountAmount: 0,
        localPayments: {},
      }));
      showToast(`已套用菜單：${menu.shopName}（${menu.items.length} 品項）`);
    }
    setSelectedCategory('全部');
    setActiveTab('menu');
  };

  const handleMenuKindChange = async (kind: MenuKind) => {
    if (menuKindOf(currentMenu) === kind || currentMenu.items.length === 0) return;
    if (isCloudRoom && (!isHost || currentRoomStatus !== 'open' || !activeRoomId || !user)) return;
    const nextMenu = applyMenuKind(currentMenu, kind, true);
    try {
      if (isCloudRoom && activeRoomId && user) {
        await updateRoomMenu(activeRoomId, user.uid, nextMenu);
      } else {
        setLocalState((prev) => ({ ...prev, menu: nextMenu }));
      }
      setCustomizingItem(null);
      showToast(kind === 'meal' ? '已切換成餐點點餐' : '已切換成飲料點餐');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '切換點餐方式失敗');
    }
  };

  const handleCreateCloudRoom = async (payload: {
    title: string;
    deadlineText: string;
    deliveryFee: number;
    discountAmount: number;
    splitMode: SplitMode;
    linePayUrl: string;
    linePayNote: string;
  }) => {
    if (!user) return;
    const roomId = await createGroupRoom({
      uid: user.uid,
      displayName: user.displayName || '主揪',
      title: payload.title,
      menu: currentMenu,
      deliveryFee: payload.deliveryFee,
      discountAmount: payload.discountAmount,
      splitMode: payload.splitMode,
      deadlineText: payload.deadlineText,
      linePayUrl: payload.linePayUrl,
      linePayNote: payload.linePayNote,
      initialOrders: !isCloudRoom ? localState.orders : [],
    });

    if (payload.linePayUrl || payload.linePayNote) {
      await saveUserProfile({
        uid: user.uid,
        displayName: user.displayName || '主揪',
        linePayUrl: payload.linePayUrl,
        lineId: profile?.lineId || '',
        bankHint: payload.linePayNote,
      });
    }

    const rooms = await fetchMyRooms(user.uid);
    setMyRooms(rooms);
    setActiveRoomId(roomId);
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    window.history.replaceState({}, '', url.toString());
    showToast(`雲端揪團 ${roomId} 已建立，快分享到 LINE 群組！`);
  };

  const handleJoinCloudRoom = async (code: string) => {
    if (!user) return;
    const { roomId } = await joinGroupRoom(
      code,
      user.uid,
      user.displayName || '朋友',
    );
    const rooms = await fetchMyRooms(user.uid);
    setMyRooms(rooms);
    setActiveRoomId(roomId);
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    window.history.replaceState({}, '', url.toString());
    showToast(`已加入房間 ${roomId}`);
  };

  const handleUpdateBillingSettings = async (patch: {
    deliveryFee?: number;
    discountAmount?: number;
    splitMode?: SplitMode;
    linePayUrl?: string;
    linePayNote?: string;
    status?: RoomStatus;
  }) => {
    if (isCloudRoom && activeRoomId) {
      await updateRoomSettings(activeRoomId, patch);
      if (user && (patch.linePayUrl !== undefined || patch.linePayNote !== undefined)) {
        await saveUserProfile({
          uid: user.uid,
          displayName: user.displayName || '主揪',
          linePayUrl: patch.linePayUrl ?? currentLinePayUrl,
          lineId: profile?.lineId || '',
          bankHint: patch.linePayNote ?? currentLinePayNote,
        });
      }
      showToast('已更新分帳與收款設定');
    } else {
      setLocalState((prev) => ({
        ...prev,
        deliveryFee: patch.deliveryFee ?? prev.deliveryFee,
        discountAmount: patch.discountAmount ?? prev.discountAmount,
        splitMode: patch.splitMode ?? prev.splitMode,
        linePayUrl: patch.linePayUrl ?? prev.linePayUrl,
        linePayNote: patch.linePayNote ?? prev.linePayNote,
      }));
      showToast('已更新分帳與收款設定');
    }
  };

  const handleUpdatePersonPayment = async (
    person: PersonBill,
    nextStatus: PaymentStatus,
    note: string,
  ) => {
    if (isCloudRoom && activeRoomId && person.memberId) {
      await updateMemberPayment(activeRoomId, person.memberId, nextStatus, note);
      showToast(
        nextStatus === 'confirmed'
          ? `已確認 ${person.name} 完成付款`
          : nextStatus === 'paid_reported'
            ? '已回報 LINE 付款，通知主揪確認'
            : `已重設 ${person.name} 付款狀態`,
      );
    } else if (isCloudRoom) {
      showToast(`找不到「${person.name}」的團員資料，請改用團員顯示名稱點餐後再更新付款狀態`);
    } else {
      setLocalState((prev) => ({
        ...prev,
        localPayments: {
          ...prev.localPayments,
          [person.name]: { status: nextStatus, note },
        },
      }));
      showToast(
        nextStatus === 'confirmed' || nextStatus === 'paid_reported'
          ? `已記錄 ${person.name} LINE 付款`
          : `已重設 ${person.name} 付款狀態`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1A1D1B] pb-24 lg:pb-12">
      {/* Top Navigation Bar (Strict 3-Zone Contract on Desktop, Compact 56px on Mobile) */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/90 backdrop-blur-md border-b border-[#E7E5E0]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className="text-lg font-bold tracking-tight text-[#1A1D1B] whitespace-nowrap shrink-0"
          >
            揪單趣
          </button>

          {/* Zone 2: Clean Desktop Single-Line Text Navigation Links */}
          <nav
            aria-label="主導覽"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#5F6761]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'menu'
                  ? 'border-[#1D6B4A] text-[#1A1D1B] font-semibold'
                  : 'border-transparent hover:text-[#1A1D1B]'
              }`}
            >
              菜單點餐
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'scan'
                  ? 'border-[#1D6B4A] text-[#1A1D1B] font-semibold'
                  : 'border-transparent hover:text-[#1A1D1B]'
              }`}
            >
              掃描菜單
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('split')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'split'
                  ? 'border-[#1D6B4A] text-[#1A1D1B] font-semibold'
                  : 'border-transparent hover:text-[#1A1D1B]'
              }`}
            >
              LINE 分帳結帳
            </button>
            <button
              type="button"
              onClick={() => setShowGroupModal(true)}
              className="py-1 border-b-2 border-transparent hover:text-[#1A1D1B] transition-colors whitespace-nowrap shrink-0"
            >
              朋友揪團
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGroupModal(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D6B4A] text-white text-xs font-semibold hover:bg-[#16553A] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span className={isCloudRoom ? 'font-num' : ''}>
                {isCloudRoom ? activeRoom!.roomCode : '開團 / 加入'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Pending Room Invite Banner (when opened via ?room=CODE before signing in) */}
      {pendingRoomCode && !user && authReady && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-4 rounded-2xl bg-[#1D6B4A] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              朋友邀請你加入飲料揪團房間{' '}
              <strong className="font-num tracking-wider">{pendingRoomCode}</strong>
            </div>
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="min-h-[40px] px-4 rounded-xl bg-white text-[#1D6B4A] text-xs font-bold hover:bg-[#F3F1EC] whitespace-nowrap"
            >
              登入 Google 立即加入點飲料
            </button>
          </div>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 lg:pt-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary Left Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* MENU TAB */}
            {activeTab === 'menu' && (
              <>
                {/* Editorial Hero Banner */}
                <section
                  className={`relative rounded-3xl overflow-hidden bg-[#1A1D1B] flex items-end ${
                    currentMenu.items.length === 0
                      ? 'min-h-[168px] sm:min-h-[200px]'
                      : 'min-h-[210px] sm:min-h-[240px]'
                  }`}
                >
                  <img
                    src={getHeroImage(menuKindOf(currentMenu))}
                    alt={getHeroAlt(menuKindOf(currentMenu))}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />

                  <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="text-white">
                      <p className="text-xs text-white/80 mb-1">
                        {isCloudRoom
                          ? `揪團中 · ${activeRoom!.roomCode} · 主揪 ${activeRoom!.hostName}${activeRoom!.deadlineText ? ` · ${activeRoom!.deadlineText}` : ''}`
                          : menuKindOf(currentMenu) === 'meal'
                            ? '目前菜單 · 點選品項即可選擇份數、加點與備註'
                            : '目前菜單 · 點選品項即可客製去冰半糖加料'}
                      </p>
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                        {currentMenu.shopName}
                      </h1>
                      <p className="text-xs sm:text-sm text-white/80 mt-1">
                        共 {currentMenu.items.length} 款品項
                        {currentMenu.shopPhone ? ` · 電話 ${currentMenu.shopPhone}` : ''}
                        {isCloudRoom ? ` · ${roomMembers.length} 位團員同步中` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('scan')}
                        className="min-h-[44px] px-4 rounded-xl bg-white text-[#1A1D1B] text-xs font-semibold hover:bg-[#F3F1EC] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Camera className="w-4 h-4" />
                        <span>掃描新菜單</span>
                      </button>
                      {user && (
                        <button
                          type="button"
                          onClick={() => signOutUser()}
                          title={`登出 ${user.displayName || ''}`}
                          aria-label="登出帳號"
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-black/40 border border-white/20 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {roomPending && (
                  <div className="p-4 rounded-2xl bg-[#F4F7F5] border border-[#D5E3DB] text-sm text-[#1D6B4A]">
                    正在載入揪團菜單，載入完成前不會顯示本機菜單，也不能點餐。
                  </div>
                )}

                {/* Locked Room Notice */}
                {currentRoomStatus !== 'open' && (
                  <div className="p-4 rounded-2xl bg-[#FAF6EC] border border-[#E9DFC3] flex flex-wrap items-center justify-between gap-3 text-sm text-[#6B5416]">
                    <span>
                      主揪已鎖定本團點餐，請前往「LINE 分帳結帳」查看您的金額並完成付款。
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('split')}
                      className="min-h-[38px] px-4 rounded-xl bg-[#1A1D1B] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      前往分帳結帳
                    </button>
                  </div>
                )}

                {/* Search & Category Filter Toolbar */}
                {currentMenu.items.length > 0 && (
                  <div className="space-y-3">
                    {(!isCloudRoom || isHost) && currentRoomStatus === 'open' && (
                      <div className="bg-white border border-[#E7E5E0] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#1A1D1B]">點餐方式</p>
                          <p className="text-xs text-[#5F6761] mt-0.5">
                            {menuKindOf(currentMenu) === 'meal'
                              ? '餐點只選份數、加點與備註。'
                              : '飲料可選杯型、冰塊、甜度與加料。'}
                          </p>
                        </div>
                        <div className="inline-flex p-1 bg-[#EEECE7] rounded-xl self-start">
                          {([
                            ['drink', '飲料'],
                            ['meal', '餐點'],
                          ] as Array<[MenuKind, string]>).map(([kind, label]) => {
                            const active = menuKindOf(currentMenu) === kind;
                            return (
                              <button
                                key={kind}
                                type="button"
                                onClick={() => handleMenuKindChange(kind)}
                                className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors ${
                                  active ? 'bg-white text-[#1A1D1B] shadow-xs' : 'text-[#5F6761] hover:text-[#1A1D1B]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#8A918C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`搜尋 ${currentMenu.shopName} 的品項名稱...`}
                        className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[#E7E5E0] bg-white text-sm text-[#1A1D1B] placeholder:text-[#8A918C] focus:outline-none focus:border-[#1D6B4A]"
                      />
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {allCategories.map((cat) => {
                        const active = selectedCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`min-h-[42px] px-4 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                              active
                                ? 'bg-[#1A1D1B] text-white'
                                : 'bg-white border border-[#E7E5E0] text-[#5F6761] hover:text-[#1A1D1B]'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Drink Items Grid */}
                {currentMenu.items.length === 0 ? (
                  <div className="bg-white border border-[#E7E5E0] rounded-3xl p-8 text-center">
                    <p className="text-sm font-semibold text-[#1A1D1B]">
                      還沒有菜單
                    </p>
                    <p className="text-sm text-[#5F6761] mt-1">
                      請先掃描紙本菜單或上傳價目表，辨識完成後就能開始點餐。
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('scan')}
                      className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#1D6B4A] text-white text-xs font-semibold hover:bg-[#16553A]"
                    >
                      前往掃描菜單
                    </button>
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="bg-white border border-[#E7E5E0] rounded-3xl p-10 text-center">
                    <p className="text-sm font-semibold text-[#1A1D1B]">
                      找不到符合「{searchQuery}」的品項
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('全部');
                      }}
                      className="mt-3 text-xs font-semibold text-[#1D6B4A] hover:underline"
                    >
                      顯示全部品項
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {filteredItems.map((item) => {
                      const thumbUrl =
                        item.imageUrl || getItemThumbnail(itemKindOf(currentMenu, item), item.category, item.name);
                      const disabled = currentRoomStatus !== 'open';

                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => setCustomizingItem(item)}
                          className="group text-left bg-white border border-[#E7E5E0] hover:border-[#1D6B4A]/50 rounded-2xl p-3.5 flex items-center gap-3.5 transition-all active:scale-[0.99] disabled:opacity-60"
                        >
                          <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F1EFEA] shrink-0">
                            <img
                              src={thumbUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] text-[#5F6761]">
                              <span>{item.category}</span>
                              {item.popular && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#1D6B4A] font-medium">人氣推薦</span>
                                </>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-[#1A1D1B] mt-0.5 truncate">
                              {item.name}
                            </h3>
                            {item.description && (
                              <p className="text-xs text-[#5F6761] mt-0.5 line-clamp-1">
                                {item.description}
                              </p>
                            )}
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="font-num text-sm font-bold text-[#1A1D1B]">
                                {formatItemPrice({ ...item, kind: itemKindOf(currentMenu, item) })}
                              </span>
                              <span className="w-8 h-8 rounded-lg bg-[#1D6B4A]/10 text-[#1D6B4A] group-hover:bg-[#1D6B4A] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                                <Plus className="w-4 h-4" />
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* SCANNER TAB */}
            {activeTab === 'scan' && (
              <MenuScannerView
                currentMenu={currentMenu}
                isRoomActive={isCloudRoom}
                canEditRoomMenu={isHost}
                onApplyMenu={handleApplyScannedMenu}
              />
            )}

            {/* MOBILE CART TAB */}
            {activeTab === 'cart' && (
              <div className="lg:hidden">
                <CartSidebar
                  shopName={currentMenu.shopName}
                  menuKind={currentMenu.menuKind}
                  orders={currentOrders}
                  summary={billSummary}
                  roomStatus={currentRoomStatus}
                  currentUserId={user?.uid ?? null}
                  isHost={isHost}
                  isCloudRoom={isCloudRoom}
                  onUpdateQty={handleUpdateOrderQty}
                  onDeleteOrder={handleDeleteOrder}
                  onGoToSplit={() => setActiveTab('split')}
                  onOpenGroupModal={() => setShowGroupModal(true)}
                />
              </div>
            )}

            {/* SPLIT & LINE CHECKOUT TAB */}
            {activeTab === 'split' && (
              <SplitCheckoutView
                shopName={currentMenu.shopName}
                menuKind={currentMenu.menuKind}
                shopPhone={currentMenu.shopPhone}
                roomTitle={isCloudRoom ? activeRoom!.title : currentMenu.menuKind === 'meal' ? '點餐團' : '點飲料團'}
                activeRoom={activeRoom}
                currentUserId={user?.uid ?? null}
                isHost={isHost}
                summary={billSummary}
                linePayUrl={currentLinePayUrl}
                linePayNote={currentLinePayNote}
                deliveryFee={currentDeliveryFee}
                discountAmount={currentDiscount}
                splitMode={currentSplitMode}
                onUpdateBillingSettings={handleUpdateBillingSettings}
                onUpdatePersonPayment={handleUpdatePersonPayment}
                onOpenGroupModal={() => setShowGroupModal(true)}
              />
            )}
          </div>

          {/* Desktop Persistent Cart Sidebar */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-22">
            <CartSidebar
              shopName={currentMenu.shopName}
              menuKind={currentMenu.menuKind}
              orders={currentOrders}
              summary={billSummary}
              roomStatus={currentRoomStatus}
              currentUserId={user?.uid ?? null}
              isHost={isHost}
              isCloudRoom={isCloudRoom}
              onUpdateQty={handleUpdateOrderQty}
              onDeleteOrder={handleDeleteOrder}
              onGoToSplit={() => setActiveTab('split')}
              onOpenGroupModal={() => setShowGroupModal(true)}
            />
          </aside>
        </div>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (64px) */}
      <nav
        aria-label="手機底部導覽"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E5E0] pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16">
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`flex flex-col items-center justify-center h-full transition-colors ${
              activeTab === 'menu' ? 'text-[#1D6B4A]' : 'text-[#5F6761]'
            }`}
          >
            <Coffee className="w-5 h-5" />
            <span className="text-[11px] font-medium mt-1">點餐</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`flex flex-col items-center justify-center h-full transition-colors ${
              activeTab === 'scan' ? 'text-[#1D6B4A]' : 'text-[#5F6761]'
            }`}
          >
            <Camera className="w-5 h-5" />
            <span className="text-[11px] font-medium mt-1">掃菜單</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cart')}
            className={`relative flex flex-col items-center justify-center h-full transition-colors ${
              activeTab === 'cart' ? 'text-[#1D6B4A]' : 'text-[#5F6761]'
            }`}
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5" />
              {billSummary.totalCups > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1D6B4A] text-white font-num text-[10px] font-bold flex items-center justify-center">
                  {billSummary.totalCups}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium mt-1">購物車</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('split')}
            className={`flex flex-col items-center justify-center h-full transition-colors ${
              activeTab === 'split' ? 'text-[#1D6B4A]' : 'text-[#5F6761]'
            }`}
          >
            <Receipt className="w-5 h-5" />
            <span className="text-[11px] font-medium mt-1">LINE分帳</span>
          </button>
        </div>
      </nav>

      {/* Drink Customization Bottom Sheet */}
      {customizingItem && (
        <DrinkCustomizeSheet
          item={customizingItem}
          toppings={currentMenu.toppings}
          menuKind={currentMenu.menuKind}
          sugarOptions={currentMenu.sugarOptions}
          iceOptions={currentMenu.iceOptions}
          defaultOrdererName={user?.displayName || '我'}
          quickOrdererNames={quickOrdererNames}
          onClose={() => setCustomizingItem(null)}
          onConfirm={handleAddOrder}
        />
      )}

      {/* Group Room Management Modal */}
      <GroupRoomModal
        isOpen={showGroupModal}
        user={
          user
            ? { uid: user.uid, displayName: user.displayName || '主揪' }
            : null
        }
        activeRoom={activeRoom}
        myRooms={myRooms}
        currentMenu={currentMenu}
        localOrderCount={!isCloudRoom ? localState.orders.length : 0}
        defaultLinePayUrl={profile?.linePayUrl || localState.linePayUrl}
        defaultLinePayNote={profile?.bankHint || localState.linePayNote}
        onClose={() => setShowGroupModal(false)}
        onSignIn={async () => {
          await signInWithGoogle();
        }}
        onCreateRoom={handleCreateCloudRoom}
        onJoinRoom={handleJoinCloudRoom}
        onSelectRoom={(id) => {
          setActiveRoomId(id);
          const url = new URL(window.location.href);
          url.searchParams.set('room', id);
          window.history.replaceState({}, '', url.toString());
        }}
        onLeaveToLocal={() => {
          setActiveRoomId(null);
          setActiveRoom(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('room');
          window.history.replaceState({}, '', url.toString());
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1A1D1B] text-white text-xs font-medium shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
