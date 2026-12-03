import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Image as ImageIcon, Music, FolderKanban } from 'lucide-react';
import { GameAssets, GameData, GameMenu } from '../types';

interface AssetsManagerModalProps {
  isOpen: boolean;
  gameData: GameData;
  onClose: () => void;
  onSaveAssetsAndMenu: (assets: GameAssets, menu: GameMenu) => void;
}

export const AssetsManagerModal: React.FC<AssetsManagerModalProps> = ({
  isOpen,
  gameData,
  onClose,
  onSaveAssetsAndMenu,
}) => {
  const [activeTab, setActiveTab] = useState<'images' | 'music' | 'menu'>('images');

  const [images, setImages] = useState<Record<string, string>>({
    ...(gameData.assets?.images || {}),
  });

  const [music, setMusic] = useState<Record<string, string>>({
    ...(gameData.assets?.music || {}),
  });

  const [menu, setMenu] = useState<GameMenu>({
    title: gameData.menu?.title ?? 'بلوف زن',
    start: gameData.menu?.start ?? true,
    music: gameData.menu?.music ?? 'menu',
    text: gameData.menu?.text ?? '',
  });

  const [newImageKey, setNewImageKey] = useState('');
  const [newImagePath, setNewImagePath] = useState('');
  const [newMusicKey, setNewMusicKey] = useState('');
  const [newMusicPath, setNewMusicPath] = useState('');

  const handleAddImage = () => {
    if (!newImageKey.trim() || !newImagePath.trim()) return;
    setImages({
      ...images,
      [newImageKey.trim()]: newImagePath.trim(),
    });
    setNewImageKey('');
    setNewImagePath('');
  };

  const handleDeleteImage = (k: string) => {
    const updated = { ...images };
    delete updated[k];
    setImages(updated);
  };

  const handleAddMusic = () => {
    if (!newMusicKey.trim() || !newMusicPath.trim()) return;
    setMusic({
      ...music,
      [newMusicKey.trim()]: newMusicPath.trim(),
    });
    setNewMusicKey('');
    setNewMusicPath('');
  };

  const handleDeleteMusic = (k: string) => {
    const updated = { ...music };
    delete updated[k];
    setMusic(updated);
  };

  const handleSave = () => {
    onSaveAssetsAndMenu({ images, music }, menu);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-3xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-[#192833] border border-sky-200 dark:border-sky-800/50 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                مدیریت فایل‌ها و منوی آغازین
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                مسیر تصاویر، فایل‌های صوتی و متن صفحه شروع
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

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] px-5 gap-4 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('images')}
            className={`py-3 flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'images'
                ? 'border-[#2680eb] text-[#2680eb] dark:text-sky-400'
                : 'border-transparent text-slate-600 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span className="tabular-nums">تصاویر ({Object.keys(images).length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className={`py-3 flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'music'
                ? 'border-violet-500 text-violet-600 dark:text-violet-400'
                : 'border-transparent text-slate-600 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
            <span className="tabular-nums">صداها ({Object.keys(music).length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`py-3 flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'menu'
                ? 'border-amber-500 text-amber-700 dark:text-amber-400'
                : 'border-transparent text-slate-600 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>منوی اصلی</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-slate-800 dark:text-[#e5e7eb] text-xs flex-1">
          {activeTab === 'images' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 dark:bg-[#1e1e20] p-3 rounded-lg border border-slate-200 dark:border-[#343438]">
                <input
                  type="text"
                  dir="ltr"
                  placeholder="کلید تصویر (مثلاً: intro)"
                  value={newImageKey}
                  onChange={(e) => setNewImageKey(e.target.value)}
                  className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
                />
                <input
                  type="text"
                  dir="ltr"
                  placeholder="مسیر فایل (images/intro.png)"
                  value={newImagePath}
                  onChange={(e) => setNewImagePath(e.target.value)}
                  className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
                />
                <button
                  type="button"
                  onClick={handleAddImage}
                  className="px-4 py-1.5 bg-[#2680eb] hover:bg-blue-600 text-white rounded font-semibold flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>افزودن</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
                {Object.entries(images).map(([k, path]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between bg-slate-50 dark:bg-[#1e1e20] px-3 py-2 rounded-md border border-slate-200 dark:border-[#343438]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ImageIcon className="w-4 h-4 text-[#2680eb] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white truncate">{k}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-[#9ca3af] truncate">
                          {path}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(k)}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors shrink-0"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'music' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 dark:bg-[#1e1e20] p-3 rounded-lg border border-slate-200 dark:border-[#343438]">
                <input
                  type="text"
                  dir="ltr"
                  placeholder="کلید صدا (مثلاً: tension)"
                  value={newMusicKey}
                  onChange={(e) => setNewMusicKey(e.target.value)}
                  className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-violet-500"
                />
                <input
                  type="text"
                  dir="ltr"
                  placeholder="مسیر فایل (sounds/tension.ogg)"
                  value={newMusicPath}
                  onChange={(e) => setNewMusicPath(e.target.value)}
                  className="flex-1 bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={handleAddMusic}
                  className="px-4 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded font-semibold flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>افزودن</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
                {Object.entries(music).map(([k, path]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between bg-slate-50 dark:bg-[#1e1e20] px-3 py-2 rounded-md border border-slate-200 dark:border-[#343438]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Music className="w-4 h-4 text-violet-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white truncate">{k}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-[#9ca3af] truncate">
                          {path}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteMusic(k)}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors shrink-0"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'menu' && (
            <div className="space-y-4 bg-slate-50 dark:bg-[#1e1e20] p-4 rounded-lg border border-slate-200 dark:border-[#343438]">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  عنوان بازی در منو (menu.title)
                </label>
                <input
                  type="text"
                  value={menu.title}
                  onChange={(e) => setMenu({ ...menu, title: e.target.value })}
                  placeholder="مثلاً: بلوف زن"
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-[#d4d4d8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={menu.start}
                  onChange={(e) => setMenu({ ...menu, start: e.target.checked })}
                  className="w-4 h-4 accent-[#2680eb]"
                />
                <span>نمایش منوی اصلی هنگام شروع (menu.start)</span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  موسیقی منو (menu.music)
                </label>
                <select
                  dir="ltr"
                  value={menu.music}
                  onChange={(e) => setMenu({ ...menu, music: e.target.value })}
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
                >
                  {Object.keys(music).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  متن معرفی منو (menu.text)
                </label>
                <textarea
                  rows={4}
                  value={menu.text}
                  onChange={(e) => setMenu({ ...menu, text: e.target.value })}
                  className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md p-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb] leading-relaxed"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white dark:bg-[#2d2d30] hover:bg-slate-100 dark:hover:bg-[#38383c] text-slate-700 dark:text-[#e5e7eb] border border-slate-300 dark:border-[#45454a] rounded-md text-xs font-medium transition-colors"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-5 py-2 bg-[#2680eb] hover:bg-blue-600 text-white font-semibold rounded-md text-xs transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>ذخیره</span>
          </button>
        </div>
      </div>
    </div>
  );
};
