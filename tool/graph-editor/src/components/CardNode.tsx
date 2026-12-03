import React from 'react';
import {
  Edit3,
  Copy,
  Trash2,
  Flag,
  ArrowRight,
  Image as ImageIcon,
  Music,
  Clock,
  ChevronRight,
  AlertCircle,
  Play,
  Crosshair,
} from 'lucide-react';
import { GameCard } from '../types';
import { getNodePortY, INPUT_PORT_Y, NODE_WIDTH } from '../utils/graphLayout';
import { STAT_LABELS } from '../constants/gameStats';

interface CardNodeProps {
  cardId: string;
  card: GameCard;
  isStart: boolean;
  isSelected: boolean;
  searchMatch: boolean;
  allCardIds: Set<string>;
  onSelect: (cardId: string) => void;
  onEdit: (cardId: string) => void;
  onDuplicate: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onSetAsStart: (cardId: string) => void;
  onFocusCard: (cardId: string) => void;
  onTestFromHere: (cardId: string) => void;
  onPinMouseDown: (
    e: React.MouseEvent,
    cardId: string,
    slot: 'auto' | 'single' | 'left' | 'right'
  ) => void;
  onConnectToThisNode: (cardId: string) => void;
  onNodeContextMenu: (e: React.MouseEvent, cardId: string) => void;
  isConnectingTarget: boolean;
}

const CardNodeComponent: React.FC<CardNodeProps> = ({
  cardId,
  card,
  isStart,
  isSelected,
  searchMatch,
  allCardIds,
  onSelect,
  onEdit,
  onDuplicate,
  onDelete,
  onSetAsStart,
  onFocusCard,
  onTestFromHere,
  onPinMouseDown,
  onConnectToThisNode,
  onNodeContextMenu,
  isConnectingTarget,
}) => {
  const isEnding = cardId.startsWith('ending_') || card.type === 'no_button';

  // Unreal Engine 5 Blueprint Header Palette (Sharp, Metallic-Flat, High Contrast)
  const getHeaderStyle = () => {
    if (isEnding) {
      return {
        headerBg: 'bg-gradient-to-r from-[#9f1239] to-[#be123c] dark:from-[#881337] dark:to-[#9f1239]',
        borderBottom: 'border-[#881337] dark:border-[#be123c]/40',
        typeText: 'پایانی',
        dotColor: 'bg-rose-300',
      };
    }
    if (card.type === 'auto') {
      return {
        headerBg: 'bg-gradient-to-r from-[#0369a1] to-[#0284c7] dark:from-[#0c4a6e] dark:to-[#0369a1]',
        borderBottom: 'border-[#075985] dark:border-[#38bdf8]/30',
        typeText: 'خودکار',
        dotColor: 'bg-sky-300',
      };
    }
    if (card.type === 'two_button') {
      return {
        headerBg: 'bg-gradient-to-r from-[#6d28d9] to-[#7c3aed] dark:from-[#4c1d95] dark:to-[#6d28d9]',
        borderBottom: 'border-[#5b21b6] dark:border-[#a78bfa]/30',
        typeText: 'دو انتخابی',
        dotColor: 'bg-violet-300',
      };
    }
    return {
      headerBg: 'bg-gradient-to-r from-[#047857] to-[#059669] dark:from-[#064e3b] dark:to-[#047857]',
      borderBottom: 'border-[#065f46] dark:border-[#34d399]/30',
      typeText: 'تک انتخابی',
      dotColor: 'bg-emerald-300',
    };
  };

  const style = getHeaderStyle();

  const isGotoValid = (targetId?: string) => {
    if (!targetId) return false;
    return allCardIds.has(targetId);
  };

  const getButtonBoxStyle = (color?: string) => {
    if (color === 'red') {
      return 'bg-rose-50/80 dark:bg-[#2f1d21] text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800/60';
    }
    if (color === 'green') {
      return 'bg-emerald-50/80 dark:bg-[#1a2c24] text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60';
    }
    return 'bg-amber-50/80 dark:bg-[#2d2619] text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800/60';
  };

  const renderEffectsRow = (effects?: Record<string, string | number>) => {
    if (!effects) return null;
    const entries = Object.entries(effects).filter(([, v]) => String(v) !== '+0' && String(v) !== '0');
    const displayEntries = entries.length > 0 ? entries : Object.entries(effects).slice(0, 2);
    if (displayEntries.length === 0) return null;

    return (
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-[10px] font-mono tabular-nums">
        {displayEntries.map(([k, v]) => {
          const isSetNumber = typeof v === 'number';
          const valStr = isSetNumber ? `=${v}` : String(v);
          const num = typeof v === 'number' ? v : parseInt(valStr, 10) || 0;
          const isPositive = !isSetNumber && (valStr.startsWith('+') ? num > 0 : num > 0);
          const isNeutral = !isSetNumber && num === 0;
          return (
            <span
              key={k}
              className={
                isSetNumber
                  ? 'text-sky-700 dark:text-sky-400 font-semibold'
                  : isNeutral
                  ? 'text-slate-500 dark:text-[#8b8b90]'
                  : isPositive
                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                  : 'text-rose-700 dark:text-rose-400 font-semibold'
              }
            >
              {STAT_LABELS[k] || k}: {valStr}
            </span>
          );
        })}
      </div>
    );
  };

  const renderGotoChip = (targetId?: string) => {
    const valid = isGotoValid(targetId);
    return (
      <div className="flex items-center gap-1 shrink-0">
        {targetId ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (valid) onFocusCard(targetId);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            title={valid ? `پرش دوربین به ${targetId}` : 'مقصد در کارت‌ها یافت نشد'}
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border font-semibold transition-colors max-w-[120px] truncate ${
              valid
                ? 'bg-white/90 dark:bg-[#1e1e20] text-slate-800 dark:text-[#d4d4d8] border-slate-300 dark:border-[#45454a] hover:border-blue-500 hover:text-blue-600 dark:hover:text-sky-400'
                : 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
            }`}
          >
            {targetId}
          </button>
        ) : (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-dashed border-slate-300 dark:border-[#45454a] text-slate-400 dark:text-[#71717a]">
            بدون مقصد
          </span>
        )}
        {!valid && targetId && (
          <span className="text-rose-600 dark:text-rose-400" title="مقصد نامعتبر است">
            <AlertCircle className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        if (isConnectingTarget) {
          onConnectToThisNode(cardId);
        } else {
          onSelect(cardId);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onEdit(cardId);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect(cardId);
        onNodeContextMenu(e, cardId);
      }}
      onMouseUp={(e) => {
        if (isConnectingTarget) {
          e.stopPropagation();
          onConnectToThisNode(cardId);
        }
      }}
      style={{ width: `${NODE_WIDTH}px` }}
      dir="ltr"
      className={`tgsge-node-card relative rounded-lg overflow-visible select-none cursor-grab active:cursor-grabbing bg-white dark:bg-[#232325] border transition-colors duration-150 ${
        isSelected
          ? 'border-[#2680eb] ring-2 ring-[#2680eb]/45 shadow-lg dark:shadow-black/60'
          : searchMatch
          ? 'border-sky-500 ring-2 ring-sky-400/40 shadow-md dark:shadow-black/50'
          : isConnectingTarget
          ? 'border-emerald-500 ring-2 ring-emerald-500/45 shadow-md'
          : isStart
          ? 'border-amber-500/90 ring-1 ring-amber-400/35 shadow-sm dark:shadow-black/40'
          : 'border-slate-300 dark:border-[#3c3c40] hover:border-slate-400 dark:hover:border-[#55555c] shadow-xs dark:shadow-black/40'
      }`}
    >
      {/* 1. INPUT PIN (Unreal Engine Execution Socket) */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onConnectToThisNode(cardId);
        }}
        onMouseUp={(e) => {
          e.stopPropagation();
          onConnectToThisNode(cardId);
        }}
        style={{ top: `${INPUT_PORT_Y - 11}px` }}
        title="پین ورودی اتصال"
        className={`absolute -left-3 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-115 z-20 ${
          isConnectingTarget
            ? 'border-emerald-400 bg-emerald-600 text-white scale-110 shadow-md'
            : isStart
            ? 'border-amber-500 bg-amber-50 dark:bg-[#2a2415] text-amber-600 dark:text-amber-400'
            : 'border-[#2680eb] bg-white dark:bg-[#1e1e20] text-[#2680eb] dark:text-sky-400'
        }`}
      >
        <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
      </div>

      {/* 2. OUTPUT PINS (Unreal Engine Execution / Decision Pins) */}
      {card.type === 'auto' && (
        <div
          onMouseDown={(e) => onPinMouseDown(e, cardId, 'auto')}
          style={{ top: `${getNodePortY(card, 'auto') - 11}px` }}
          title="بکشید و روی کارت مقصد رها کنید"
          className="absolute -right-3 w-6 h-6 rounded-full border-2 border-sky-500 bg-white dark:bg-[#1e1e20] hover:bg-sky-500 text-sky-600 dark:text-sky-400 hover:text-white flex items-center justify-center cursor-crosshair transition-transform hover:scale-115 z-20"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      )}

      {card.type === 'single_button' && card.button && (
        <div
          onMouseDown={(e) => onPinMouseDown(e, cardId, 'single')}
          style={{ top: `${getNodePortY(card, 'single') - 11}px` }}
          title="بکشید و روی کارت مقصد رها کنید"
          className="absolute -right-3 w-6 h-6 rounded-full border-2 border-emerald-500 bg-white dark:bg-[#1e1e20] hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white flex items-center justify-center cursor-crosshair transition-transform hover:scale-115 z-20"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      )}

      {card.type === 'two_button' && card.buttons && (
        <>
          {card.buttons.left && (
            <div
              onMouseDown={(e) => onPinMouseDown(e, cardId, 'left')}
              style={{ top: `${getNodePortY(card, 'left') - 11}px` }}
              title="خروجی انتخاب اول — بکشید به مقصد"
              className="absolute -right-3 w-6 h-6 rounded-full border-2 border-violet-500 bg-white dark:bg-[#1e1e20] hover:bg-violet-500 text-violet-600 dark:text-violet-400 hover:text-white flex items-center justify-center cursor-crosshair transition-transform hover:scale-115 z-20"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          )}
          {card.buttons.right && (
            <div
              onMouseDown={(e) => onPinMouseDown(e, cardId, 'right')}
              style={{ top: `${getNodePortY(card, 'right') - 11}px` }}
              title="خروجی انتخاب دوم — بکشید به مقصد"
              className="absolute -right-3 w-6 h-6 rounded-full border-2 border-violet-500 bg-white dark:bg-[#1e1e20] hover:bg-violet-500 text-violet-600 dark:text-violet-400 hover:text-white flex items-center justify-center cursor-crosshair transition-transform hover:scale-115 z-20"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          )}
        </>
      )}

      {/* UNREAL BLUEPRINT NODE HEADER */}
      <div
        className={`${style.headerBg} h-11 px-3 rounded-t-[7px] border-b ${style.borderBottom} flex items-center justify-between text-white`}
      >
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/25 text-white/95 whitespace-nowrap shrink-0">
            {style.typeText}
          </span>
          <span
            className="text-[11px] font-mono text-white font-semibold truncate max-w-[130px]"
            title={cardId}
          >
            {cardId}
          </span>
          {isStart && (
            <span className="bg-amber-400 text-slate-950 font-bold text-[9px] px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">
              شروع
            </span>
          )}
        </div>

        {/* Header Quick Actions */}
        <div
          className="flex items-center gap-0.5 shrink-0"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTestFromHere(cardId);
            }}
            className="p-1 rounded text-white/80 hover:text-white hover:bg-white/20 transition-colors"
            title="تست شبیه‌ساز از این کارت"
          >
            <Play className="w-3 h-3 fill-current" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(cardId);
            }}
            className="p-1 rounded text-white/80 hover:text-white hover:bg-white/20 transition-colors"
            title="ویرایش کارت"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(cardId);
            }}
            className="p-1 rounded text-white/80 hover:text-white hover:bg-white/20 transition-colors"
            title="کپی کارت"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          {!isStart && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSetAsStart(cardId);
              }}
              className="p-1 rounded text-white/80 hover:text-amber-300 hover:bg-white/20 transition-colors"
              title="تنظیم به عنوان کارت شروع"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(cardId);
            }}
            className="p-1 rounded text-white/75 hover:text-rose-200 hover:bg-black/25 transition-colors"
            title="حذف کارت"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* NODE BODY */}
      <div className="p-3 text-xs space-y-2 bg-white dark:bg-[#232325] rounded-b-[7px]">
        {/* Card Title */}
        <div
          dir="rtl"
          className="font-semibold text-slate-900 dark:text-[#f3f4f6] text-[12px] truncate flex items-center justify-between gap-2"
        >
          <span className="truncate">{card.title || 'بدون عنوان'}</span>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onFocusCard(cardId);
            }}
            title="تمرکز دوربین روی این کارت"
            className="text-slate-400 dark:text-[#71717a] hover:text-blue-500 dark:hover:text-sky-400 shrink-0 transition-colors"
          >
            <Crosshair className="w-3 h-3" />
          </button>
        </div>

        {/* Story Text Box (Fixed 64px height for pin precision) */}
        <div
          dir="rtl"
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => {
            if (e.currentTarget.scrollHeight > e.currentTarget.clientHeight) {
              e.stopPropagation();
            }
          }}
          className="h-[64px] overflow-y-auto text-[11px] leading-relaxed text-slate-700 dark:text-[#cbd5e1] bg-slate-50 dark:bg-[#1b1b1d] p-2 rounded border border-slate-200 dark:border-[#343438]"
        >
          {card.text || <span className="text-slate-400 dark:text-[#6b7280] italic">متن داستان خالی است</span>}
        </div>

        {/* Media Assets (Clean unboxed metadata line) */}
        {(card.image || card.music) && (
          <div className="flex items-center gap-3 h-6 text-[10px] text-slate-500 dark:text-[#a1a1aa] overflow-hidden">
            {card.image && (
              <span className="flex items-center gap-1 truncate max-w-[140px]">
                <ImageIcon className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="font-mono truncate">{card.image}</span>
              </span>
            )}
            {card.music && (
              <span className="flex items-center gap-1 truncate max-w-[140px]">
                <Music className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0" />
                <span className="font-mono truncate">{card.music}</span>
              </span>
            )}
          </div>
        )}

        {/* Button Box Title */}
        {card.button_box_title && (
          <div dir="rtl" className="text-[10px] text-slate-500 dark:text-[#9ca3af] font-medium truncate">
            {card.button_box_title}
          </div>
        )}

        {/* ACTION / OUTPUT AREA */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#343438] space-y-2">
          {/* AUTO */}
          {card.type === 'auto' && (
            <div className="flex items-center justify-between bg-sky-50/70 dark:bg-[#192833] px-2.5 py-1.5 rounded border border-sky-200 dark:border-sky-800/50">
              <div className="flex items-center gap-1.5 text-sky-800 dark:text-sky-300 text-[11px] font-medium">
                <Clock className="w-3.5 h-3.5" />
                <span className="tabular-nums">{card.delay || 2} ثانیه</span>
              </div>
              {renderGotoChip(card.goto)}
            </div>
          )}

          {/* SINGLE BUTTON */}
          {card.type === 'single_button' && card.button && (
            <div className={`p-2 rounded border ${getButtonBoxStyle(card.button.color)}`}>
              <div className="flex items-center justify-between gap-2">
                <span dir="rtl" className="font-semibold text-[11px] truncate">
                  {card.button.label}
                </span>
                {renderGotoChip(card.button.goto)}
              </div>
              {renderEffectsRow(card.button.effects)}
            </div>
          )}

          {/* TWO BUTTON */}
          {card.type === 'two_button' && card.buttons && (
            <div className="space-y-1.5">
              {card.buttons.left && (
                <div className={`p-2 rounded border ${getButtonBoxStyle(card.buttons.left.color)}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span dir="rtl" className="font-semibold text-[11px] truncate">
                      {card.buttons.left.label}
                    </span>
                    {renderGotoChip(card.buttons.left.goto)}
                  </div>
                  {renderEffectsRow(card.buttons.left.effects)}
                </div>
              )}
              {card.buttons.right && (
                <div className={`p-2 rounded border ${getButtonBoxStyle(card.buttons.right.color)}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span dir="rtl" className="font-semibold text-[11px] truncate">
                      {card.buttons.right.label}
                    </span>
                    {renderGotoChip(card.buttons.right.goto)}
                  </div>
                  {renderEffectsRow(card.buttons.right.effects)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CardNode = React.memo(CardNodeComponent);
