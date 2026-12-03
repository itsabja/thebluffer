import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  Undo2,
  Redo2,
  Search,
  Layers,
  Play,
  Sliders,
  FolderKanban,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Settings,
  Sun,
  Moon,
  PanelRight,
  Menu,
  Users,
} from 'lucide-react';
import { EditorSettings, GameCharacter, GameData, ValidationResult } from '../types';

export type FilterCategory =
  | 'all'
  | 'auto'
  | 'single_button'
  | 'two_button'
  | 'ending'
  | 'orphan'
  | 'broken';

interface HeaderProps {
  gameData: GameData;
  activeCharacterId: string;
  activeCharacter: GameCharacter;
  validation: ValidationResult;
  settings: EditorSettings;
  autoSaveStatus: 'saved' | 'saving';
  lastSavedTime: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filterType: FilterCategory;
  onFilterChange: (f: FilterCategory) => void;
  matchCount: number;
  currentMatchIndex: number;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onSelectCharacter: (charId: string) => void;
  onOpenCharacterManager: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenSimulator: () => void;
  onOpenConditions: () => void;
  onOpenAssets: () => void;
  onOpenSettings: () => void;
  onToggleOutliner: () => void;
  onToggleTheme: () => void;
  onAddNewCard: () => void;
  onAutoLayout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  gameData,
  activeCharacterId,
  activeCharacter,
  validation,
  settings,
  autoSaveStatus,
  lastSavedTime,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  searchQuery,
  onSearchChange,
  filterType,
  onFilterChange,
  matchCount,
  currentMatchIndex,
  onNextMatch,
  onPrevMatch,
  onSelectCharacter,
  onOpenCharacterManager,
  onOpenImport,
  onOpenExport,
  onOpenSimulator,
  onOpenConditions,
  onOpenAssets,
  onOpenSettings,
  onToggleOutliner,
  onToggleTheme,
  onAddNewCard,
  onAutoLayout,
}) => {
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  const activeCardsCount = Object.keys(activeCharacter?.cards || {}).length;
  const totalCardsAllChars = Object.values(gameData.characters || {}).reduce(
    (sum, ch) => sum + Object.keys(ch.cards || {}).length,
    0
  );
  const conditionsCount = (activeCharacter?.conditions || []).length;
  const characterEntries = Object.entries(gameData.characters || {});

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setIsToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="bg-white dark:bg-[#252526] border-b border-slate-200 dark:border-[#38383c] px-3 sm:px-4 py-2 text-slate-800 dark:text-[#e5e7eb] z-30 select-none text-xs shrink-0">
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* ZONE 1: BRAND & PROJECT STATUS */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-7 h-7 rounded-md bg-[#2680eb] text-white font-bold flex items-center justify-center text-[11px] font-mono shrink-0">
            TG
          </div>

          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="font-bold text-sm text-slate-900 dark:text-white tracking-tight hidden xl:inline"
              title="The Gambler Story Graph Editor"
            >
              The Gambler Story Graph Editor
            </span>
            <span
              className="font-bold text-sm text-slate-900 dark:text-white tracking-tight xl:hidden font-mono"
              title="The Gambler Story Graph Editor"
            >
              TGSGE
            </span>
            <span className="text-slate-300 dark:text-[#45454a] hidden sm:inline">·</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400 text-[11px] hidden sm:inline truncate max-w-[110px]">
              {gameData.menu?.title || 'بلوف زن'}
            </span>
            <span className="text-slate-300 dark:text-[#45454a] hidden sm:inline">·</span>
            <span
              className="text-slate-500 dark:text-[#9ca3af] text-[11px] font-mono tabular-nums hidden sm:inline"
              title={`کل کارت‌های پروژه: ${totalCardsAllChars}`}
            >
              {activeCardsCount} نود
            </span>
            <span className="text-slate-300 dark:text-[#45454a] hidden md:inline">·</span>
            <span className="text-slate-500 dark:text-[#9ca3af] text-[11px] font-mono tabular-nums hidden md:inline">
              v{gameData.game_version}
            </span>
          </div>

          {/* Validation Status Button */}
          <button
            type="button"
            onClick={onToggleOutliner}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              validation.isValid
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/50'
            }`}
            title="مشاهده وضعیت اعتبار گراف"
          >
            {validation.isValid ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">سالم</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">{validation.errorsCount} خطا</span>
              </>
            )}
          </button>

          {/* Auto-Save Clean Text Indicator */}
          <span
            className="hidden 2xl:inline text-[11px] text-slate-500 dark:text-[#8b8b90] whitespace-nowrap tabular-nums"
            title={`آخرین ذخیره خودکار: ${lastSavedTime}`}
          >
            {autoSaveStatus === 'saving' ? 'در حال ذخیره...' : `ذخیره خودکار (${lastSavedTime})`}
          </span>
        </div>

        {/* ZONE 2: SEARCH & FILTER (Desktop & Tablet) */}
        <div className="hidden md:flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1 flex items-center bg-slate-100 dark:bg-[#1b1b1d] rounded-md border border-slate-300 dark:border-[#3e3e42] focus-within:border-[#2680eb] px-2 py-0.5 transition-colors">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#71717a] shrink-0" />
            <input
              type="text"
              placeholder="جستجو در نودها (Ctrl+F)..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-transparent text-slate-800 dark:text-[#e5e7eb] text-[11px] px-2 py-1 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-[#71717a]"
            />
            {searchQuery && (
              <div className="flex items-center gap-0.5 shrink-0">
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-[#9ca3af] px-1">
                  {matchCount > 0 ? `${currentMatchIndex + 1}/${matchCount}` : '0'}
                </span>
                <button
                  type="button"
                  onClick={onPrevMatch}
                  disabled={matchCount === 0}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                  title="نتیجه قبلی"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onNextMatch}
                  disabled={matchCount === 0}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                  title="نتیجه بعدی"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="پاک کردن"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          <select
            value={filterType}
            onChange={(e) => onFilterChange(e.target.value as FilterCategory)}
            className="bg-slate-100 dark:bg-[#1b1b1d] hover:bg-slate-200 dark:hover:bg-[#2d2d30] text-slate-700 dark:text-[#e5e7eb] text-[11px] font-medium rounded-md border border-slate-300 dark:border-[#3e3e42] px-2 py-1.5 cursor-pointer focus:outline-none focus:border-[#2680eb]"
            title="فیلتر نوع کارت"
          >
            <option value="all">همه کارت‌ها</option>
            <option value="auto">خودکار</option>
            <option value="single_button">تک انتخابی</option>
            <option value="two_button">دو انتخابی</option>
            <option value="ending">پایان‌ها</option>
            <option value="orphan">سرگردان</option>
            <option value="broken">دارای خطا</option>
          </select>
        </div>

        {/* ZONE 3: WORKSPACE ACTIONS */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
            className="md:hidden p-1.5 rounded-md bg-slate-100 dark:bg-[#323236] border border-slate-300 dark:border-[#45454a] text-slate-700 dark:text-[#e5e7eb]"
            title="جستجو و فیلتر"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Undo / Redo */}
          <div className="hidden sm:flex items-center bg-slate-100 dark:bg-[#1b1b1d] rounded-md border border-slate-300 dark:border-[#3e3e42] p-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1 text-slate-700 dark:text-[#d4d4d8] hover:bg-white dark:hover:bg-[#323236] rounded disabled:opacity-30 transition-colors"
              title="بازگشت (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-[1px] h-3.5 bg-slate-300 dark:bg-[#3e3e42]" />
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1 text-slate-700 dark:text-[#d4d4d8] hover:bg-white dark:hover:bg-[#323236] rounded disabled:opacity-30 transition-colors"
              title="انجام مجدد (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Auto Layout */}
          <button
            type="button"
            onClick={onAutoLayout}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] text-[11px] font-medium rounded-md border border-slate-300 dark:border-[#45454a] transition-colors whitespace-nowrap"
            title="چیدمان خودکار نودها"
          >
            <Layers className="w-3.5 h-3.5 text-[#2680eb]" />
            <span>چیدمان</span>
          </button>

          {/* Outliner Toggle */}
          <button
            type="button"
            onClick={onToggleOutliner}
            className={`p-1.5 rounded-md border transition-colors ${
              settings.showOutliner
                ? 'bg-[#2680eb] text-white border-[#2680eb]'
                : 'bg-slate-100 dark:bg-[#323236] text-slate-700 dark:text-[#d4d4d8] border-slate-300 dark:border-[#45454a] hover:bg-slate-200 dark:hover:bg-[#3e3e42]'
            }`}
            title="پنل فهرست و بازرس نودها"
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>

          {/* New Card */}
          <button
            type="button"
            onClick={onAddNewCard}
            className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-[#2680eb] hover:bg-blue-600 text-white font-medium text-[11px] rounded-md transition-colors whitespace-nowrap"
            title="ایجاد کارت جدید"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span className="hidden sm:inline">کارت جدید</span>
          </button>

          {/* Run Simulator */}
          <button
            type="button"
            onClick={onOpenSimulator}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-[11px] rounded-md transition-colors whitespace-nowrap"
            title="اجرای شبیه‌ساز بازی"
          >
            <Play className="w-3 h-3 fill-current" />
            <span className="hidden sm:inline">اجرا</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-md bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] transition-colors"
            title={settings.theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره فتوشاپ'}
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-slate-700" />
            )}
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-md bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] transition-colors"
            title="تنظیمات پروژه، نسخه و پوسته"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* Consolidated Tools Menu */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setIsToolsOpen(!isToolsOpen)}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] text-[11px] font-medium rounded-md border border-slate-300 dark:border-[#45454a] transition-colors whitespace-nowrap"
              title="منوی ابزارها و فایل"
            >
              <Menu className="w-3.5 h-3.5 sm:hidden" />
              <span className="hidden sm:inline">ابزارها</span>
              <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:inline" />
            </button>

            {isToolsOpen && (
              <div
                dir="rtl"
                className="absolute left-0 mt-1.5 w-56 bg-white dark:bg-[#252526] border border-slate-200 dark:border-[#3e3e42] rounded-lg shadow-2xl py-1.5 z-50 text-xs animate-modal-in"
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenCharacterManager();
                    setIsToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] transition-colors text-right"
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-amber-500" />
                    <span>مدیریت شخصیت‌ها</span>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {characterEntries.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenConditions();
                    setIsToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] transition-colors text-right"
                >
                  <div className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-violet-500" />
                    <span>شرط‌های پایان ({activeCharacter?.name})</span>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {conditionsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenAssets();
                    setIsToolsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] transition-colors text-right"
                >
                  <FolderKanban className="w-3.5 h-3.5 text-sky-500" />
                  <span>فایل‌ها و منوی آغازین</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onAutoLayout();
                    setIsToolsOpen(false);
                  }}
                  className="lg:hidden w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] transition-colors text-right"
                >
                  <Layers className="w-3.5 h-3.5 text-[#2680eb]" />
                  <span>چیدمان خودکار نودها</span>
                </button>

                <div className="border-t border-slate-200 dark:border-[#3a3a3e] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    onOpenImport();
                    setIsToolsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] transition-colors text-right"
                >
                  <Upload className="w-3.5 h-3.5 text-[#2680eb]" />
                  <span>ورود JSON یا بسته پروژه</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenExport();
                    setIsToolsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 transition-colors text-right font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>خروجی و دانلود JSON</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Character Switcher Strip */}
      <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#343438] overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-[#9ca3af] flex items-center gap-1 shrink-0">
            <Users className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">شخصیت:</span>
          </span>

          <div className="flex items-center gap-1 overflow-x-auto">
            {characterEntries.map(([charId, char]) => {
              const isActive = charId === activeCharacterId;
              const charErrors = validation.issues.filter(
                (i) => i.type === 'error' && i.characterId === charId
              ).length;
              const count = Object.keys(char.cards || {}).length;

              return (
                <button
                  key={charId}
                  type="button"
                  onClick={() => onSelectCharacter(charId)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap border ${
                    isActive
                      ? 'bg-[#2680eb] text-white border-[#2680eb]'
                      : 'bg-slate-100 dark:bg-[#1b1b1d] hover:bg-slate-200 dark:hover:bg-[#2d2d30] text-slate-700 dark:text-[#d4d4d8] border-slate-300 dark:border-[#3e3e42]'
                  }`}
                >
                  {charErrors > 0 && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isActive ? 'bg-rose-200' : 'bg-rose-500'
                      }`}
                      title={`${charErrors} خطا`}
                    />
                  )}
                  <span className="font-semibold">{char.name || charId}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isActive ? 'text-blue-100' : 'text-slate-400 dark:text-[#8b8b90]'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCharacterManager}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
          title="افزودن، ویرایش یا حذف شخصیت‌ها"
        >
          <Plus className="w-3 h-3 text-amber-500" />
          <span>مدیریت شخصیت‌ها</span>
        </button>
      </div>

      {/* Mobile Collapsible Search Bar */}
      {isMobileSearchOpen && (
        <div className="md:hidden flex items-center gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#38383c]">
          <div className="flex-1 flex items-center bg-slate-100 dark:bg-[#1b1b1d] rounded-md border border-slate-300 dark:border-[#3e3e42] px-2 py-0.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="جستجو در نودها..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-transparent text-slate-800 dark:text-[#e5e7eb] text-xs px-2 py-1 focus:outline-none"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => onFilterChange(e.target.value as FilterCategory)}
            className="bg-slate-100 dark:bg-[#1b1b1d] text-slate-700 dark:text-[#e5e7eb] text-xs rounded-md border border-slate-300 dark:border-[#3e3e42] px-2 py-1.5"
          >
            <option value="all">همه</option>
            <option value="auto">خودکار</option>
            <option value="single_button">تک انتخابی</option>
            <option value="two_button">دو انتخابی</option>
            <option value="ending">پایان</option>
            <option value="orphan">سرگردان</option>
            <option value="broken">خطاها</option>
          </select>
        </div>
      )}
    </header>
  );
};
