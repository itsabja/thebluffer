import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Users, Copy, Edit3, Flag } from 'lucide-react';
import { GameCharacter, GameData } from '../types';

interface CharacterManagerModalProps {
  isOpen: boolean;
  gameData: GameData;
  activeCharacterId: string;
  onClose: () => void;
  onSelectCharacter: (charId: string) => void;
  onAddCharacter: (charId: string, name: string) => void;
  onUpdateCharacter: (oldId: string, newId: string, name: string, start: string) => void;
  onDuplicateCharacter: (charId: string) => void;
  onDeleteCharacter: (charId: string) => void;
}

export const CharacterManagerModal: React.FC<CharacterManagerModalProps> = ({
  isOpen,
  gameData,
  activeCharacterId,
  onClose,
  onSelectCharacter,
  onAddCharacter,
  onUpdateCharacter,
  onDuplicateCharacter,
  onDeleteCharacter,
}) => {
  const [newCharId, setNewCharId] = useState('');
  const [newCharName, setNewCharName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSlug, setEditSlug] = useState('');
  const [editName, setEditName] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  if (!isOpen) return null;

  const charEntries = Object.entries(gameData.characters) as Array<[string, GameCharacter]>;

  const handleAdd = () => {
    const slug = newCharId.trim().replace(/\s+/g, '_').toLowerCase();
    const display = newCharName.trim();
    if (!slug || !display) {
      setAddError('شناسه انگلیسی و نام فارسی هر دو الزامی هستند.');
      return;
    }
    if (gameData.characters[slug]) {
      setAddError('این شناسه شخصیت قبلاً وجود دارد.');
      return;
    }
    setAddError(null);
    onAddCharacter(slug, display);
    setNewCharId('');
    setNewCharName('');
  };

  const startEdit = (charId: string, char: GameCharacter) => {
    setEditingId(charId);
    setEditSlug(charId);
    setEditName(char.name);
    setEditStart(char.start);
    setEditError(null);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const cleanSlug = editSlug.trim().replace(/\s+/g, '_');
    const cleanName = editName.trim();
    if (!cleanSlug || !cleanName) {
      setEditError('شناسه و نام شخصیت نمی‌توانند خالی باشند.');
      return;
    }
    if (cleanSlug !== editingId && gameData.characters[cleanSlug]) {
      setEditError('این شناسه قبلاً استفاده شده است.');
      return;
    }
    onUpdateCharacter(editingId, cleanSlug, cleanName, editStart);
    setEditingId(null);
    setEditError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-3xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-[#2c2416] border border-amber-200 dark:border-amber-800/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                مدیریت شخصیت‌های بازی ({charEntries.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                افزودن، ویرایش مشخصات یا تغییر شخصیت فعال در ویرایشگر گراف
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
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800 dark:text-[#e5e7eb] flex-1">
          {/* Add New Character */}
          <div className="bg-slate-50 dark:bg-[#1e1e20] p-3.5 rounded-lg border border-slate-200 dark:border-[#343438] space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-white">افزودن شخصیت جدید</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={newCharId}
                onChange={(e) => setNewCharId(e.target.value)}
                placeholder="شناسه انگلیسی (مثلاً: pompeo)"
                className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
              />
              <input
                type="text"
                value={newCharName}
                onChange={(e) => setNewCharName(e.target.value)}
                placeholder="نام فارسی شخصیت (مثلاً: پمپئو)"
                className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="px-4 py-1.5 bg-[#2680eb] hover:bg-blue-600 text-white rounded font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>ساخت شخصیت</span>
              </button>
            </div>
            {addError && <p className="text-rose-500 text-[11px] font-medium">{addError}</p>}
          </div>

          {/* Characters List */}
          <div className="space-y-2.5">
            {charEntries.map(([charId, char]) => {
              const isActive = charId === activeCharacterId;
              const isEditing = editingId === charId;
              const cardsCount = Object.keys(char.cards || {}).length;
              const condsCount = (char.conditions || []).length;

              return (
                <div
                  key={charId}
                  className={`p-3.5 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-blue-50/60 dark:bg-[#192534] border-[#2680eb]/70'
                      : 'bg-slate-50 dark:bg-[#1e1e20] border-slate-200 dark:border-[#343438]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-[#cbd5e1]">
                            شناسه (Key)
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={editSlug}
                            onChange={(e) => setEditSlug(e.target.value)}
                            className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-[#cbd5e1]">
                            نام نمایشی (name)
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-[#cbd5e1]">
                            کارت شروع (start)
                          </label>
                          <select
                            dir="ltr"
                            value={editStart}
                            onChange={(e) => setEditStart(e.target.value)}
                            className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1.5 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                          >
                            {Object.keys(char.cards || {}).map((cid) => (
                              <option key={cid} value={cid}>
                                {cid}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {editError && <p className="text-rose-500 text-[11px]">{editError}</p>}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1 bg-white dark:bg-[#2d2d30] border border-slate-300 dark:border-[#45454a] rounded text-slate-700 dark:text-[#e5e7eb]"
                        >
                          انصراف
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="flex items-center gap-1 px-3 py-1 bg-[#2680eb] text-white rounded font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>ذخیره</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCharacter(charId);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors ${
                            isActive
                              ? 'bg-[#2680eb] text-white'
                              : 'bg-white dark:bg-[#2a2a2d] text-slate-800 dark:text-white border border-slate-300 dark:border-[#45454a] hover:border-[#2680eb]'
                          }`}
                        >
                          {char.name}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-700 dark:text-[#e5e7eb]">
                              {charId}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#2680eb]/15 text-[#2680eb] dark:text-sky-400">
                                فعال در صفحه
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#9ca3af] flex items-center gap-2 mt-0.5 tabular-nums">
                            <span>{cardsCount} کارت</span>
                            <span>·</span>
                            <span>{condsCount} شرط</span>
                            <span>·</span>
                            <span className="flex items-center gap-1 font-mono">
                              <Flag className="w-3 h-3 text-amber-500" />
                              {char.start || '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(charId, char)}
                          className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-[#323236] text-slate-500 hover:text-[#2680eb] transition-colors"
                          title="ویرایش مشخصات شخصیت"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateCharacter(charId)}
                          className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-[#323236] text-slate-500 hover:text-emerald-500 transition-colors"
                          title="کپی کردن شخصیت"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        {charEntries.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteCharacter(charId)}
                            className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 transition-colors"
                            title="حذف شخصیت"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#2680eb] hover:bg-blue-600 text-white font-semibold rounded-md text-xs transition-colors"
          >
            تایید و بستن
          </button>
        </div>
      </div>
    </div>
  );
};
