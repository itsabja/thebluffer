import React, { useState } from 'react';
import { X, Copy, Download, Check } from 'lucide-react';
import { EditorSettings, GameData, NodePosition, ProjectBundle } from '../types';
import {
  copyToClipboard,
  downloadJsonFile,
  formatMinifiedJson,
  formatPrettyJson,
} from '../utils/jsonFormat';

interface ExportModalProps {
  isOpen: boolean;
  gameData: GameData;
  activeCharacterId: string;
  characterPositions: Record<string, Record<string, NodePosition>>;
  viewport: { pan: { x: number; y: number }; zoom: number };
  settings: EditorSettings;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  gameData,
  activeCharacterId,
  characterPositions,
  viewport,
  settings,
  onClose,
}) => {
  const [exportMode, setExportMode] = useState<'engine' | 'bundle'>('engine');
  const [isMinified, setIsMinified] = useState(false);
  const [copied, setCopied] = useState(false);

  const bundlePayload: ProjectBundle = {
    tgsge_bundle: true,
    saved_at: new Date().toISOString(),
    gameData,
    activeCharacterId,
    characterPositions,
    viewport,
    settings,
  };

  const charCount = Object.keys(gameData.characters || {}).length;
  const totalCardsCount = Object.values(gameData.characters || {}).reduce(
    (sum, ch) => sum + Object.keys(ch.cards || {}).length,
    0
  );

  const prettyText =
    exportMode === 'engine' ? formatPrettyJson(gameData) : JSON.stringify(bundlePayload, null, 2);
  const minifiedText =
    exportMode === 'engine' ? formatMinifiedJson(gameData) : JSON.stringify(bundlePayload);

  const activeJson = isMinified ? minifiedText : prettyText;

  const prettySize = new Blob([prettyText]).size;
  const minifiedSize = new Blob([minifiedText]).size;
  const savings = prettySize > 0 ? Math.round(((prettySize - minifiedSize) / prettySize) * 100) : 0;

  const handleCopy = async () => {
    const success = await copyToClipboard(activeJson);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    const filename =
      exportMode === 'bundle'
        ? `TGSGE_project_v${gameData.game_version}.tgsge.json`
        : isMinified
        ? `bluffzan_story_v${gameData.game_version}.min.json`
        : `bluffzan_story_v${gameData.game_version}.json`;
    downloadJsonFile(activeJson, filename);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-4xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#1e2d40] border border-blue-200 dark:border-[#2e4c73] flex items-center justify-center text-[#2680eb]">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                خروجی و برون‌بری TGSGE
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                دریافت خروجی استاندارد موتور بازی یا بسته کامل پروژه با مختصات نودها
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

        {/* Options */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#202022] border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between flex-wrap gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-200 dark:bg-[#1b1b1d] p-1 rounded-md">
              <button
                type="button"
                onClick={() => setExportMode('engine')}
                className={`px-3 py-1 rounded font-medium transition-colors ${
                  exportMode === 'engine'
                    ? 'bg-[#2680eb] text-white'
                    : 'text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                خروجی موتور بازی (.json)
              </button>
              <button
                type="button"
                onClick={() => setExportMode('bundle')}
                className={`px-3 py-1 rounded font-medium transition-colors ${
                  exportMode === 'bundle'
                    ? 'bg-[#2680eb] text-white'
                    : 'text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                بسته کامل TGSGE (با چیدمان)
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-200 dark:bg-[#1b1b1d] p-1 rounded-md">
              <button
                type="button"
                onClick={() => setIsMinified(false)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  !isMinified
                    ? 'bg-white dark:bg-[#323236] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-[#a1a1aa]'
                }`}
              >
                خوانا
              </button>
              <button
                type="button"
                onClick={() => setIsMinified(true)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  isMinified
                    ? 'bg-white dark:bg-[#323236] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-[#a1a1aa]'
                }`}
              >
                فشرده
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-slate-500 dark:text-[#9ca3af] font-mono text-[11px] tabular-nums">
            <span>{(activeJson.length / 1024).toFixed(1)} KB</span>
            {isMinified && savings > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                ({savings}% فشرده‌تر)
              </span>
            )}
          </div>
        </div>

        {/* Code Preview */}
        <div className="p-5 overflow-hidden flex-1 flex flex-col">
          <div className="relative flex-1 bg-slate-50 dark:bg-[#1b1b1d] border border-slate-200 dark:border-[#3e3e42] rounded-lg overflow-hidden">
            <textarea
              readOnly
              dir="ltr"
              value={activeJson}
              className="w-full h-full min-h-[260px] p-4 bg-transparent text-slate-800 dark:text-[#d4d4d8] font-mono text-xs leading-relaxed resize-none focus:outline-none overflow-y-auto"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs text-slate-500 dark:text-[#9ca3af] font-mono tabular-nums">
            {gameData.menu?.title || 'بلوف زن'} · v{gameData.game_version} · JSON v{gameData.json_version} · {charCount} شخصیت · {totalCardsCount} کارت
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold transition-colors border ${
                copied
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-[#2d2d30] hover:bg-slate-100 dark:hover:bg-[#38383c] text-slate-700 dark:text-[#e5e7eb] border-slate-300 dark:border-[#45454a]'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'کپی شد' : 'کپی'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-5 py-2 bg-[#2680eb] hover:bg-blue-600 text-white font-semibold rounded-md text-xs transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>دانلود فایل</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
