import React, { useMemo, useState } from 'react';
import {
  X,
  Crosshair,
  Edit3,
  Play,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Plus,
  Layers,
  Info,
} from 'lucide-react';
import { GameCard, GameCharacter, GraphEdge, ValidationResult } from '../types';

interface OutlinerSidebarProps {
  isOpen: boolean;
  cards: Record<string, GameCard>;
  startCardId: string;
  characterName: string;
  characters: Record<string, GameCharacter>;
  activeCharacterId: string;
  edges: GraphEdge[];
  validation: ValidationResult;
  selectedCardId: string | null;
  onClose: () => void;
  onFocusCard: (cardId: string) => void;
  onSelectCharacterAndCard: (charId: string, cardId?: string) => void;
  onEditCard: (cardId: string) => void;
  onTestFromCard: (cardId: string) => void;
  onCreateLinkedCard: (sourceCardId: string, slot: 'auto' | 'single' | 'left' | 'right') => void;
  onCreateMissingCard: (missingId: string) => void;
}

export const OutlinerSidebar: React.FC<OutlinerSidebarProps> = ({
  isOpen,
  cards,
  startCardId,
  characterName,
  characters,
  activeCharacterId,
  edges,
  validation,
  selectedCardId,
  onClose,
  onFocusCard,
  onSelectCharacterAndCard,
  onEditCard,
  onTestFromCard,
  onCreateLinkedCard,
  onCreateMissingCard,
}) => {
  const [tab, setTab] = useState<'nodes' | 'inspector' | 'issues'>('nodes');
  const [localFilter, setLocalFilter] = useState('');

  const cardEntries = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    return Object.entries(cards).filter(([id, card]) => {
      if (!q) return true;
      return id.toLowerCase().includes(q) || (card.title || '').toLowerCase().includes(q);
    });
  }, [cards, localFilter]);

  const selectedCard = selectedCardId ? cards[selectedCardId] : undefined;

  const incomingEdges = useMemo(() => {
    if (!selectedCardId) return [];
    return edges.filter((e) => e.targetCardId === selectedCardId);
  }, [edges, selectedCardId]);

  const outgoingSlots = useMemo(() => {
    if (!selectedCardId || !selectedCard) return [];
    const list: Array<{
      slot: 'auto' | 'single' | 'left' | 'right';
      label: string;
      goto: string;
      exists: boolean;
    }> = [];

    if (selectedCard.type === 'auto') {
      const g = selectedCard.goto || '';
      list.push({ slot: 'auto', label: 'خودکار', goto: g, exists: Boolean(g && cards[g]) });
    } else if (selectedCard.type === 'single_button' && selectedCard.button) {
      const g = selectedCard.button.goto || '';
      list.push({
        slot: 'single',
        label: selectedCard.button.label || 'دکمه',
        goto: g,
        exists: Boolean(g && cards[g]),
      });
    } else if (selectedCard.type === 'two_button' && selectedCard.buttons) {
      if (selectedCard.buttons.left) {
        const g = selectedCard.buttons.left.goto || '';
        list.push({
          slot: 'left',
          label: selectedCard.buttons.left.label || 'انتخاب ۱',
          goto: g,
          exists: Boolean(g && cards[g]),
        });
      }
      if (selectedCard.buttons.right) {
        const g = selectedCard.buttons.right.goto || '';
        list.push({
          slot: 'right',
          label: selectedCard.buttons.right.label || 'انتخاب ۲',
          goto: g,
          exists: Boolean(g && cards[g]),
        });
      }
    }
    return list;
  }, [selectedCardId, selectedCard, cards]);

  if (!isOpen) return null;

  const getTypeColor = (id: string, type: string) => {
    if (id.startsWith('ending_') || type === 'no_button') return 'bg-rose-500';
    if (type === 'auto') return 'bg-sky-500';
    if (type === 'two_button') return 'bg-violet-500';
    return 'bg-emerald-500';
  };

  return (
    <aside
      dir="rtl"
      className="fixed lg:relative inset-y-0 right-0 top-[49px] lg:top-0 z-40 w-72 sm:w-80 lg:w-72 bg-white dark:bg-[#252526] border-l border-slate-200 dark:border-[#3a3a3e] flex flex-col shrink-0 shadow-xl lg:shadow-none select-none"
    >
      {/* Top Tabs */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022]">
        <div className="flex items-center gap-1 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setTab('nodes')}
            className={`px-2.5 py-1 rounded transition-colors ${
              tab === 'nodes'
                ? 'bg-[#2680eb] text-white'
                : 'text-slate-600 dark:text-[#a1a1aa] hover:bg-slate-200 dark:hover:bg-[#323236]'
            }`}
          >
            نودها ({Object.keys(cards).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('inspector')}
            className={`px-2.5 py-1 rounded transition-colors ${
              tab === 'inspector'
                ? 'bg-[#2680eb] text-white'
                : 'text-slate-600 dark:text-[#a1a1aa] hover:bg-slate-200 dark:hover:bg-[#323236]'
            }`}
          >
            بازرس
          </button>
          <button
            type="button"
            onClick={() => setTab('issues')}
            className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
              tab === 'issues'
                ? 'bg-[#2680eb] text-white'
                : validation.errorsCount > 0
                ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                : 'text-slate-600 dark:text-[#a1a1aa] hover:bg-slate-200 dark:hover:bg-[#323236]'
            }`}
          >
            <span>عیب‌یاب</span>
            {validation.issues.length > 0 && (
              <span className="font-mono text-[10px] tabular-nums">({validation.issues.length})</span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#323236]"
          title="بستن پنل"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* TAB 1: OUTLINER NODES */}
      {tab === 'nodes' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-slate-200 dark:border-[#343438] space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#9ca3af]">
              <span>شخصیت فعال:</span>
              <span className="font-bold text-slate-800 dark:text-white">{characterName}</span>
            </div>
            <input
              type="text"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="فیلتر سریع نام یا شناسه..."
              className="w-full bg-slate-50 dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#3f3f46] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#e5e7eb] placeholder:text-slate-400 dark:placeholder:text-[#71717a] focus:outline-none focus:border-[#2680eb]"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
            {cardEntries.map(([id, card]) => {
              const isSel = selectedCardId === id;
              const isStart = startCardId === id;
              return (
                <div
                  key={id}
                  onClick={() => onFocusCard(id)}
                  onDoubleClick={() => onEditCard(id)}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md cursor-pointer transition-colors text-xs ${
                    isSel
                      ? 'bg-[#2680eb]/15 dark:bg-[#2680eb]/25 border border-[#2680eb]/50 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-[#2d2d30] border border-transparent text-slate-700 dark:text-[#d4d4d8]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${getTypeColor(id, card.type)}`} />
                    <div className="min-w-0">
                      <div className="font-medium truncate flex items-center gap-1.5">
                        <span className="truncate">{card.title || id}</span>
                        {isStart && (
                          <span className="text-[9px] text-amber-600 dark:text-amber-400 font-bold shrink-0">
                            شروع
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 dark:text-[#8b8b90] truncate">
                        {id}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditCard(id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-blue-500 dark:hover:text-sky-400 transition-opacity"
                    title="ویرایش"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: NODE INSPECTOR */}
      {tab === 'inspector' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {!selectedCardId || !selectedCard ? (
            <div className="py-12 text-center text-slate-400 dark:text-[#71717a] space-y-2">
              <Layers className="w-7 h-7 mx-auto opacity-50" />
              <p>یک نود را روی صفحه انتخاب کنید تا اتصالات آن نمایش داده شود.</p>
            </div>
          ) : (
            <>
              <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-[#343438]">
                <div className="font-mono text-[11px] text-[#2680eb] dark:text-sky-400 font-semibold truncate">
                  {selectedCardId}
                </div>
                <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                  {selectedCard.title || 'بدون عنوان'}
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onEditCard(selectedCardId)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-[#2680eb] hover:bg-blue-600 text-white rounded font-medium"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ویرایش</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestFromCard(selectedCardId)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>تست</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onFocusCard(selectedCardId)}
                    className="p-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] rounded text-slate-700 dark:text-[#e5e7eb]"
                    title="تمرکز دوربین"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Outgoing Links */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-[#9ca3af] flex items-center gap-1">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>خروجی‌ها ({outgoingSlots.length})</span>
                </div>
                {outgoingSlots.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-[#71717a]">کارت پایانی بدون خروجی</p>
                ) : (
                  <div className="space-y-1.5">
                    {outgoingSlots.map((item) => (
                      <div
                        key={item.slot}
                        className="p-2 rounded bg-slate-50 dark:bg-[#1e1e20] border border-slate-200 dark:border-[#343438] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800 dark:text-[#e5e7eb] truncate">
                            {item.label}
                          </span>
                          {item.exists ? (
                            <button
                              type="button"
                              onClick={() => onFocusCard(item.goto)}
                              className="font-mono text-[10px] text-[#2680eb] dark:text-sky-400 hover:underline truncate max-w-[110px]"
                            >
                              {item.goto}
                            </button>
                          ) : (
                            <span className="font-mono text-[10px] text-rose-500">
                              {item.goto || 'متصل نیست'}
                            </span>
                          )}
                        </div>
                        {!item.exists && (
                          <button
                            type="button"
                            onClick={() =>
                              item.goto
                                ? onCreateMissingCard(item.goto)
                                : onCreateLinkedCard(selectedCardId, item.slot)
                            }
                            className="w-full py-1 px-2 rounded bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold flex items-center justify-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>
                              {item.goto ? `ساخت خودکار کارت "${item.goto}"` : 'ساخت کارت بعدی و اتصال'}
                            </span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Incoming Links */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-[#9ca3af] flex items-center gap-1">
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>ورودی‌ها ({incomingEdges.length})</span>
                </div>
                {incomingEdges.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-[#71717a]">
                    {selectedCardId === startCardId ? 'نقطه شروع سناریو' : 'بدون نود ورودی'}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {incomingEdges.map((edge) => (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onFocusCard(edge.sourceCardId)}
                        className="w-full text-right p-2 rounded bg-slate-50 dark:bg-[#1e1e20] hover:bg-slate-100 dark:hover:bg-[#2d2d30] border border-slate-200 dark:border-[#343438] flex items-center justify-between gap-2 transition-colors"
                      >
                        <span className="truncate text-slate-700 dark:text-[#d4d4d8]">
                          {cards[edge.sourceCardId]?.title || edge.sourceCardId}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {edge.sourceCardId}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: DIAGNOSTICS */}
      {tab === 'issues' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
          {validation.issues.length === 0 ? (
            <div className="py-10 text-center text-emerald-600 dark:text-emerald-400 space-y-2">
              <CheckCircle2 className="w-7 h-7 mx-auto" />
              <p className="font-medium">ساختار گراف بدون خطا و کامل است</p>
            </div>
          ) : (
            validation.issues.map((issue) => {
              const targetCharId = issue.characterId;
              const canJump = Boolean(
                (targetCharId && characters[targetCharId]) ||
                  (issue.cardId && cards[issue.cardId])
              );
              return (
                <div
                  key={issue.id}
                  onClick={() => {
                    if (targetCharId && characters[targetCharId]) {
                      if (targetCharId !== activeCharacterId) {
                        onSelectCharacterAndCard(targetCharId, issue.cardId);
                      } else if (issue.cardId && cards[issue.cardId]) {
                        onFocusCard(issue.cardId);
                      }
                    } else if (issue.cardId && cards[issue.cardId]) {
                      onFocusCard(issue.cardId);
                    }
                  }}
                  className={`p-2.5 rounded-md border space-y-1 transition-colors ${
                    canJump ? 'cursor-pointer hover:brightness-95 dark:hover:brightness-110' : ''
                  } ${
                  issue.type === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                    : issue.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                    : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/60 text-sky-900 dark:text-sky-200'
                }`}
              >
                <div className="flex items-start gap-1.5 font-semibold">
                  {issue.type === 'error' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-snug">{issue.title}</span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">{issue.message}</p>
              </div>
              );
            })
          )}
        </div>
      )}
    </aside>
  );
};
