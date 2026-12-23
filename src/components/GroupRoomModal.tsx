import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Link2,
  LogIn,
  MessageCircle,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { GroupRoom, MenuData, SplitMode } from '../types';
import { menuKindOf } from '../utils/menuKind';
import { buildLineInviteText, buildLineShareUrl } from '../utils/splitBilling';

interface GroupRoomModalProps {
  isOpen: boolean;
  user: { uid: string; displayName: string } | null;
  activeRoom: GroupRoom | null;
  myRooms: GroupRoom[];
  currentMenu: MenuData;
  localOrderCount: number;
  defaultLinePayUrl: string;
  defaultLinePayNote: string;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onCreateRoom: (payload: {
    title: string;
    deadlineText: string;
    deliveryFee: number;
    discountAmount: number;
    splitMode: SplitMode;
    linePayUrl: string;
    linePayNote: string;
  }) => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onSelectRoom: (roomId: string) => void;
  onLeaveToLocal: () => void;
}

export const GroupRoomModal: React.FC<GroupRoomModalProps> = ({
  isOpen,
  user,
  activeRoom,
  myRooms,
  currentMenu,
  localOrderCount,
  defaultLinePayUrl,
  defaultLinePayNote,
  onClose,
  onSignIn,
  onCreateRoom,
  onJoinRoom,
  onSelectRoom,
  onLeaveToLocal,
}) => {
  const [tab, setTab] = useState<'share' | 'create' | 'join'>(
    activeRoom ? 'share' : 'create',
  );
  const [title, setTitle] = useState(`${currentMenu.shopName} 下午茶揪團`);
  const [deadlineText, setDeadlineText] = useState('今天 15:00 收單');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal_person');
  const [linePayUrl, setLinePayUrl] = useState(defaultLinePayUrl);
  const [linePayNote, setLinePayNote] = useState(defaultLinePayNote);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    setTitle(`${currentMenu.shopName} 下午茶揪團`);
  }, [currentMenu.shopName]);

  useEffect(() => {
    setLinePayUrl(defaultLinePayUrl);
    setLinePayNote(defaultLinePayNote);
  }, [defaultLinePayUrl, defaultLinePayNote]);

  useEffect(() => {
    if (activeRoom) {
      setTab('share');
    } else {
      setTab('create');
    }
  }, [activeRoom, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const shareUrl = activeRoom
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoom.roomCode)}`
    : '';

  useEffect(() => {
    if (!shareUrl || !isOpen) return;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#1A1D1B', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl, isOpen]);

  if (!isOpen) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('瀏覽器不支援自動複製，請手動選取文字複製。');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentMenu.items.length === 0) {
      setError('請先掃描菜單，再建立揪團房間。');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onCreateRoom({
        title: title.trim() || `${currentMenu.shopName} 揪團`,
        deadlineText: deadlineText.trim(),
        deliveryFee: Math.max(0, Number(deliveryFee) || 0),
        discountAmount: Math.max(0, Number(discountAmount) || 0),
        splitMode,
        linePayUrl: linePayUrl.trim(),
        linePayNote: linePayNote.trim(),
      });
      setTab('share');
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立揪團房間失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await onJoinRoom(joinCode);
      setJoinCode('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入房間失敗');
    } finally {
      setBusy(false);
    }
  };

  const lineInviteUrl = activeRoom
    ? buildLineShareUrl(
        buildLineInviteText({
          title: activeRoom.title,
          shopName: activeRoom.shopName,
          roomCode: activeRoom.roomCode,
          deadlineText: activeRoom.deadlineText,
          shareUrl,
          menuKind: menuKindOf(currentMenu),
        }),
      )
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="揪團房間管理"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden animate-sheet-up shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#D8D5CE]" />
        </div>

        <div className="px-5 pt-3 pb-4 border-b border-[#EEECE7] flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#1A1D1B]">朋友揪團房間</h3>
            <p className="text-xs text-[#5F6761] mt-0.5">
              即時同步購物車、自動算分帳與 LINE 收款
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉揪團視窗"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5F6761] hover:bg-[#F3F1EC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {!user ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#1D6B4A]/10 text-[#1D6B4A] flex items-center justify-center mx-auto">
                <Users className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-base font-bold text-[#1A1D1B]">
                  登入 Google 立即跟朋友即時揪團
                </h4>
                <p className="text-sm text-[#5F6761] mt-1.5 leading-relaxed max-w-sm mx-auto">
                  登入後即可建立雲端揪團房間、產生 LINE 邀請連結與 QR Code，朋友點飲料會即時同步到你的畫面並自動計算分帳。
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onSignIn();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Google 登入已取消或失敗');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] transition-colors inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? '登入中...' : '使用 Google 帳號快速登入'}</span>
              </button>
              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>
          ) : (
            <>
              {/* Segmented Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1EFEA] rounded-xl">
                {activeRoom && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('share');
                      setError(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                      tab === 'share'
                        ? 'bg-white text-[#1A1D1B] shadow-xs'
                        : 'text-[#5F6761] hover:text-[#1A1D1B]'
                    }`}
                  >
                    邀請朋友
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTab('create');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    tab === 'create'
                      ? 'bg-white text-[#1A1D1B] shadow-xs'
                      : 'text-[#5F6761] hover:text-[#1A1D1B]'
                  }`}
                >
                  開新揪團
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('join');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    tab === 'join'
                      ? 'bg-white text-[#1A1D1B] shadow-xs'
                      : 'text-[#5F6761] hover:text-[#1A1D1B]'
                  }`}
                >
                  加入房間
                </button>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              {/* Share Active Room Tab */}
              {tab === 'share' && activeRoom && (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl bg-[#F8F7F4] border border-[#E7E5E0] text-center space-y-3">
                    <p className="text-xs text-[#5F6761]">
                      {activeRoom.shopName} · {activeRoom.title}
                    </p>
                    <div className="font-num text-2xl font-bold tracking-widest text-[#1A1D1B]">
                      {activeRoom.roomCode}
                    </div>
                    {qrDataUrl && (
                      <div className="inline-block p-3 bg-white rounded-2xl border border-[#E7E5E0]">
                        <img
                          src={qrDataUrl}
                          alt="揪團房間 QR Code"
                          className="w-40 h-40"
                        />
                      </div>
                    )}
                    <p className="text-xs text-[#5F6761]">
                      讓朋友掃描 QR Code 或直接分享到 LINE 群組一起點飲料
                    </p>
                  </div>

                  <a
                    href={lineInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] px-5 rounded-xl bg-[#06C755] text-white text-sm font-semibold hover:bg-[#05B34C] transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>透過 LINE 邀請朋友點飲料</span>
                  </a>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => copyText(shareUrl, 'link')}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#1A1D1B] hover:bg-[#F8F7F4] flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === 'link' ? (
                        <>
                          <Check className="w-4 h-4 text-[#1D6B4A]" />
                          <span>已複製連結</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-4 h-4" />
                          <span>複製揪團連結</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => copyText(activeRoom.roomCode, 'code')}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#1A1D1B] hover:bg-[#F8F7F4] flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === 'code' ? (
                        <>
                          <Check className="w-4 h-4 text-[#1D6B4A]" />
                          <span>已複製代碼</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>複製房間代碼</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Create Room Tab */}
              {tab === 'create' && (
                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-[#F8F7F4] border border-[#EEECE7] text-xs text-[#5F6761]">
                    {currentMenu.items.length === 0
                      ? '目前還沒有菜單。請先掃描菜單，再建立揪團房間。'
                      : `將以目前菜單「${currentMenu.shopName}」（${currentMenu.items.length} 品項）開團${
                          localOrderCount > 0 ? `，並自動帶入你剛選的 ${localOrderCount} 筆品項。` : '。'
                        }`}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                      揪團名稱
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                        收單時間
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={deadlineText}
                        onChange={(e) => setDeadlineText(e.target.value)}
                        placeholder="例：15:00 收單"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                        外送費（NT$）
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={deliveryFee}
                        onChange={(e) => setDeliveryFee(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm font-num focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                        團購折扣（NT$）
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm font-num focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                        運費分攤方式
                      </label>
                      <select
                        value={splitMode}
                        onChange={(e) => setSplitMode(e.target.value as SplitMode)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                      >
                        <option value="equal_person">按人數均分</option>
                        <option value="per_cup">按份數比例</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                      主揪 LINE Pay / iPASS MONEY 收款連結（選填）
                    </label>
                    <input
                      type="url"
                      maxLength={300}
                      value={linePayUrl}
                      onChange={(e) => setLinePayUrl(e.target.value)}
                      placeholder="https://line.me/ti/p/... 或個人收款連結"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                      LINE 收款備註 / 帳號提示（選填）
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={linePayNote}
                      onChange={(e) => setLinePayNote(e.target.value)}
                      placeholder="例如：LINE ID @alex_tea 或轉帳台新 812 末五碼私訊我"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || currentMenu.items.length === 0}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{busy ? '建立中...' : '立即建立雲端揪團房間'}</span>
                  </button>
                </form>
              )}

              {/* Join Room Tab */}
              {tab === 'join' && (
                <form onSubmit={handleJoin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1A1D1B] mb-1.5">
                      輸入朋友給的房間代碼
                    </label>
                    <input
                      type="text"
                      required
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="例如：TEA-4829"
                      className="w-full min-h-[48px] px-4 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] font-num text-base tracking-widest uppercase text-[#1A1D1B] focus:outline-none focus:border-[#1D6B4A] focus:bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !joinCode.trim()}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D6B4A] text-white text-sm font-semibold hover:bg-[#16553A] transition-colors disabled:opacity-60"
                  >
                    {busy ? '加入中...' : '進入揪團房間'}
                  </button>
                </form>
              )}

              {/* My Active Cloud Rooms */}
              {myRooms.length > 0 && (
                <div className="pt-4 border-t border-[#EEECE7]">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-[#5F6761]">
                      我參與的揪團房間（{myRooms.length}）
                    </span>
                    {activeRoom && (
                      <button
                        type="button"
                        onClick={() => {
                          onLeaveToLocal();
                          onClose();
                        }}
                        className="text-xs text-[#5F6761] hover:text-[#1A1D1B] underline"
                      >
                        切換回單人試點
                      </button>
                    )}
                  </div>
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {myRooms.map((r) => {
                      const isCurrent = activeRoom?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onSelectRoom(r.id);
                            onClose();
                          }}
                          className={`w-full text-left px-3.5 py-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                            isCurrent
                              ? 'border-[#1D6B4A] bg-[#1D6B4A]/6'
                              : 'border-[#E7E5E0] hover:bg-[#F8F7F4]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1A1D1B] truncate">
                              {r.shopName} · {r.title}
                            </p>
                            <p className="text-xs text-[#5F6761] font-num mt-0.5">
                              {r.roomCode} · {r.memberIds.length} 人 ·{' '}
                              {r.status === 'open'
                                ? '點餐中'
                                : r.status === 'locked'
                                  ? '已收單結算'
                                  : '已結案'}
                            </p>
                          </div>
                          {isCurrent && (
                            <span className="text-xs font-semibold text-[#1D6B4A] shrink-0">
                              目前
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
