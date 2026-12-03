import React, { useState } from 'react';
import {
  X,
  Check,
  Settings,
  Sun,
  Moon,
  Grid,
  Download,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { EditorSettings, GameCharacter, GameData } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  gameData: GameData;
  activeCharacterId: string;
  activeCharacter: GameCharacter;
  settings: EditorSettings;
  onClose: () => void;
  onSaveProjectMeta: (meta: {
    game_version: string;
    json_version: string;
    menuTitle: string;
    start: string;
  }) => void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
  onExportBundle: () => void;
  onResetDefaultProject: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  gameData,
  activeCharacter,
  settings,
  onClose,
  onSaveProjectMeta,
  onUpdateSettings,
  onExportBundle,
  onResetDefaultProject,
}) => {
  const [menuTitle, setMenuTitle] = useState(gameData.menu?.title || 'بلوف زن');
  const [gameVersion, setGameVersion] = useState(gameData.game_version || '1.0.0');
  const [jsonVersion, setJsonVersion] = useState(gameData.json_version || '2.0.0');
  const [startCard, setStartCard] = useState(activeCharacter?.start || '');
  const [confirmReset, setConfirmReset] = useState(false);

  const allCardIds = Object.keys(activeCharacter?.cards || {});

  const handleSave = () => {
    onSaveProjectMeta({
      game_version: gameVersion.trim() || '1.0.0',
      json_version: jsonVersion.trim() || '2.0.0',
      menuTitle: menuTitle.trim() || 'بلوف زن',
      start: startCard,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-2xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#1e2d40] border border-blue-200 dark:border-[#2e4c73] flex items-center justify-center text-[#2680eb]">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                تنظیمات پروژه و محیط TGSGE
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                پیکربندی نام بازی، نسخه‌های خروجی، ظاهر فتوشاپی و رفتار خودکار گراف
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#323236] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-800 dark:text-[#e5e7eb] flex-1">
          {/* 1. Project Versions & Start Card */}
          <section className="space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-white text-xs">
              مشخصات بازی، نسخه و شروع شخصیت ({activeCharacter?.name})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-[#1e1e20] p-3.5 rounded-lg border border-slate-200 dark:border-[#343438]">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-[#cbd5e1] mb-1">
                  نام بازی (menu.title)
                </label>
                <input
                  type="text"
                  value={menuTitle}
                  onChange={(e) => setMenuTitle(e.target.value)}
                  placeholder="بلوف زن"
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-[#cbd5e1] mb-1">
                  کارت شروع «{activeCharacter?.name}» (start)
                </label>
                <select
                  dir="ltr"
                  value={startCard}
                  onChange={(e) => setStartCard(e.target.value)}
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                >
                  {allCardIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-[#cbd5e1] mb-1">
                  ورژن برنامه (game_version)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={gameVersion}
                  onChange={(e) => setGameVersion(e.target.value)}
                  placeholder="1.0.0"
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-[#cbd5e1] mb-1">
                  ورژن جیسون (json_version)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={jsonVersion}
                  onChange={(e) => setJsonVersion(e.target.value)}
                  placeholder="2.0.0"
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                />
              </div>
            </div>
          </section>

          {/* 2. Appearance & Theme (Photoshop Dark / Light) */}
          <section className="space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-white text-xs">
              تم ظاهری و شبکه صفحه
            </h3>
            <div className="bg-slate-50 dark:bg-[#1e1e20] p-3.5 rounded-lg border border-slate-200 dark:border-[#343438] space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="font-medium text-slate-700 dark:text-[#d4d4d8]">پوسته ویرایشگر</span>
                <div className="flex items-center gap-1 p-1 bg-slate-200 dark:bg-[#2a2a2d] rounded-md">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ theme: 'dark' })}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                      settings.theme === 'dark'
                        ? 'bg-[#2680eb] text-white'
                        : 'text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>تم تیره فتوشاپی</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ theme: 'light' })}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                      settings.theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>تم روشن</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-200 dark:border-[#343438]">
                <span className="font-medium text-slate-700 dark:text-[#d4d4d8]">وضوح خطوط جدول پس‌زمینه</span>
                <div className="flex items-center gap-1 p-1 bg-slate-200 dark:bg-[#2a2a2d] rounded-md">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ showGrid: true, gridOpacity: 'subtle' })}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                      settings.showGrid && settings.gridOpacity === 'subtle'
                        ? 'bg-[#2680eb] text-white'
                        : 'text-slate-600 dark:text-[#a1a1aa]'
                    }`}
                  >
                    بسیار کم‌رنگ
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ showGrid: true, gridOpacity: 'normal' })}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                      settings.showGrid && settings.gridOpacity === 'normal'
                        ? 'bg-[#2680eb] text-white'
                        : 'text-slate-600 dark:text-[#a1a1aa]'
                    }`}
                  >
                    استاندارد
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ showGrid: false })}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                      !settings.showGrid
                        ? 'bg-[#2680eb] text-white'
                        : 'text-slate-600 dark:text-[#a1a1aa]'
                    }`}
                  >
                    خاموش
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-[#343438]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.snapToGrid}
                    onChange={(e) => onUpdateSettings({ snapToGrid: e.target.checked })}
                    className="w-4 h-4 accent-[#2680eb]"
                  />
                  <span>چسبیدن نودها به شبکه (Snap to Grid)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showMinimap}
                    onChange={(e) => onUpdateSettings({ showMinimap: e.target.checked })}
                    className="w-4 h-4 accent-[#2680eb]"
                  />
                  <span>نمایش نقشه کوچک گراف (Minimap)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showOutliner}
                    onChange={(e) => onUpdateSettings({ showOutliner: e.target.checked })}
                    className="w-4 h-4 accent-[#2680eb]"
                  />
                  <span>نمایش پنل فهرست و بازرس</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showLegend}
                    onChange={(e) => onUpdateSettings({ showLegend: e.target.checked })}
                    className="w-4 h-4 accent-[#2680eb]"
                  />
                  <span>نمایش نوار راهنمای پایین</span>
                </label>
              </div>
            </div>
          </section>

          {/* 3. Backup & Reset */}
          <section className="space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-white text-xs">
              پشتیبان‌گیری و مدیریت فایل پروژه
            </h3>
            <div className="bg-slate-50 dark:bg-[#1e1e20] p-3.5 rounded-lg border border-slate-200 dark:border-[#343438] flex items-center justify-between flex-wrap gap-3">
              <button
                type="button"
                onClick={onExportBundle}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-200 dark:bg-[#323236] hover:bg-slate-300 dark:hover:bg-[#3e3e42] text-slate-800 dark:text-white rounded-md font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#2680eb]" />
                <span>دانلود بسته کامل پروژه (با چیدمان نودها)</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex items-center gap-1.5 px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md font-medium transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازنشانی به نمونه پیش‌فرض</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 rounded-md">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                  <span className="text-rose-700 dark:text-rose-300 font-medium">مطمئن هستید؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaultProject();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="px-2 py-0.5 bg-rose-600 text-white rounded font-semibold"
                  >
                    بله، بازنشانی
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-0.5 bg-slate-200 dark:bg-[#323236] text-slate-700 dark:text-[#d4d4d8] rounded"
                  >
                    لغو
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white dark:bg-[#2d2d30] hover:bg-slate-100 dark:hover:bg-[#38383c] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] rounded-md text-xs font-medium transition-colors"
          >
            بستن
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-5 py-2 bg-[#2680eb] hover:bg-blue-600 text-white font-semibold rounded-md text-xs transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>ذخیره تنظیمات</span>
          </button>
        </div>
      </div>
    </div>
  );
};
