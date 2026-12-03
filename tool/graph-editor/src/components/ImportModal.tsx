import React, { useState } from 'react';
import {
  X,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  Info,
  Check,
  RotateCcw,
} from 'lucide-react';
import { GameData, ProjectBundle, ValidationResult } from '../types';
import { normalizeToGameDataV2, validateGameJson } from '../utils/validator';
import { DEFAULT_GAME_DATA } from '../data/defaultGameData';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadData: (newData: GameData, bundle?: ProjectBundle) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onLoadData }) => {
  const [rawText, setRawText] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validatedData, setValidatedData] = useState<GameData | null>(null);
  const [detectedBundle, setDetectedBundle] = useState<ProjectBundle | undefined>(undefined);

  const handleValidate = (textToValidate: string) => {
    if (!textToValidate.trim()) {
      setParseError(null);
      setValidationResult(null);
      setValidatedData(null);
      setDetectedBundle(undefined);
      return;
    }

    try {
      const parsed = JSON.parse(textToValidate);
      setParseError(null);

      // Support full TGSGE Project Bundle (.tgsge.json) as well as standard GameData JSON (v2 & v1)
      if (parsed && parsed.tgsge_bundle && parsed.gameData) {
        const res = validateGameJson(parsed.gameData);
        setValidationResult(res);
        setValidatedData(normalizeToGameDataV2(parsed.gameData));
        setDetectedBundle(parsed as ProjectBundle);
      } else {
        const res = validateGameJson(parsed);
        setValidationResult(res);
        setValidatedData(normalizeToGameDataV2(parsed));
        setDetectedBundle(undefined);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setParseError(`خطای ساختار JSON: ${msg}`);
      setValidationResult(null);
      setValidatedData(null);
      setDetectedBundle(undefined);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setRawText(content);
      handleValidate(content);
    };
    reader.readAsText(file);
  };

  const handleLoadSample = () => {
    const jsonStr = JSON.stringify(DEFAULT_GAME_DATA, null, 2);
    setRawText(jsonStr);
    handleValidate(jsonStr);
  };

  const handleApply = () => {
    if (validatedData) {
      onLoadData(validatedData, detectedBundle);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-4xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#1e2d40] border border-blue-200 dark:border-[#2e4c73] flex items-center justify-center text-[#2680eb]">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                درون‌ریزی و اعتبارسنجی فایل TGSGE
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                پشتیبانی از فایل جیسون خروجی و بسته کامل پروژه (.tgsge.json)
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
        <div className="p-5 overflow-y-auto space-y-4 text-slate-800 dark:text-[#e5e7eb] text-xs flex-1">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] font-semibold rounded-md border border-slate-300 dark:border-[#45454a] transition-colors cursor-pointer">
                <FileCode className="w-4 h-4 text-[#2680eb]" />
                <span>انتخاب فایل .json</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleLoadSample}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-700 dark:text-[#e5e7eb] font-semibold rounded-md border border-slate-300 dark:border-[#45454a] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>بارگذاری پروژه نمونه پیش‌فرض</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleValidate(rawText)}
              className="px-4 py-1.5 bg-[#2680eb] hover:bg-blue-600 text-white font-semibold rounded-md transition-colors"
            >
              بررسی ساختار
            </button>
          </div>

          <textarea
            rows={8}
            dir="ltr"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              handleValidate(e.target.value);
            }}
            placeholder="محتوای JSON را اینجا جای‌گذاری کنید..."
            className="w-full bg-slate-50 dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#3e3e42] rounded-lg p-3.5 text-xs font-mono text-slate-900 dark:text-[#e5e7eb] focus:outline-none focus:border-[#2680eb] leading-relaxed resize-none"
          />

          {detectedBundle && (
            <div className="bg-sky-50 dark:bg-[#192833] border border-sky-200 dark:border-sky-800/50 px-3.5 py-2.5 rounded-lg text-sky-800 dark:text-sky-300 font-medium">
              بسته کامل پروژه TGSGE شناسایی شد؛ مختصات نودها و دوربین نیز بازیابی می‌شوند.
            </div>
          )}

          {parseError && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 p-3.5 rounded-lg flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {validationResult && (
            <div className="bg-slate-50 dark:bg-[#1e1e20] border border-slate-200 dark:border-[#343438] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#343438] pb-2.5 flex-wrap gap-2">
                {validationResult.isValid ? (
                  <span className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    ساختار JSON معتبر است
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-400">
                    <AlertTriangle className="w-4 h-4" />
                    {validationResult.errorsCount} خطا در ساختار یافت شد
                  </span>
                )}

                <span className="font-mono text-[11px] text-slate-500 dark:text-[#9ca3af] tabular-nums">
                  {validatedData
                    ? `${Object.keys(validatedData.characters).length} شخصیت · ${Object.values(
                        validatedData.characters
                      ).reduce((sum, c) => sum + Object.keys(c.cards || {}).length, 0)} کارت · `
                    : ''}
                  {validationResult.errorsCount} خطا · {validationResult.warningsCount} هشدار
                </span>
              </div>

              <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
                {validationResult.issues.length === 0 ? (
                  <p className="text-slate-600 dark:text-[#9ca3af] py-2 text-center">
                    تمام کارت‌ها و اتصالات بدون خطا هستند.
                  </p>
                ) : (
                  validationResult.issues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`p-2 rounded-md flex items-start gap-2 border ${
                        issue.type === 'error'
                          ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/50 text-rose-900 dark:text-rose-200'
                          : issue.type === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
                          : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/50 text-sky-900 dark:text-sky-200'
                      }`}
                    >
                      {issue.type === 'error' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-bold">{issue.title}</span>: {issue.message}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white dark:bg-[#2d2d30] hover:bg-slate-100 dark:hover:bg-[#38383c] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] rounded-md text-xs font-medium transition-colors"
          >
            انصراف
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={!validatedData || (validationResult !== null && !validationResult.isValid)}
            className={`flex items-center gap-1.5 px-5 py-2 rounded-md text-xs font-semibold transition-colors ${
              validatedData && (validationResult === null || validationResult.isValid)
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                : 'bg-slate-200 dark:bg-[#323236] text-slate-400 dark:text-[#6b7280] cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>اعمال در ویرایشگر</span>
          </button>
        </div>
      </div>
    </div>
  );
};
