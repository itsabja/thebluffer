import React, { useState } from 'react';
import { X, Check, Trash2, ArrowRight, Image as ImageIcon, Music, Clock, Layers } from 'lucide-react';
import { CardType, GameAssets, GameCard } from '../types';
import { GAME_STATS, STAT_LABELS } from '../constants/gameStats';

interface CardEditorModalProps {
  cardId: string;
  characterName: string;
  isOpen: boolean;
  cards: Record<string, GameCard>;
  assets: GameAssets;
  onClose: () => void;
  onSave: (oldId: string, newId: string, updatedCard: GameCard) => void;
  onDelete: (id: string) => void;
}

function serializeEffects(raw: Record<string, string>): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const trimmed = String(v ?? '').trim();
    if (!trimmed) {
      result[k] = '+0';
    } else if (/^\d+$/.test(trimmed)) {
      // Bare unsigned integer like 5 (used for stat reset on ending cards)
      result[k] = Number(trimmed);
    } else {
      result[k] = trimmed;
    }
  }
  return result;
}

export const CardEditorModal: React.FC<CardEditorModalProps> = ({
  cardId,
  characterName,
  isOpen,
  cards,
  assets,
  onClose,
  onSave,
  onDelete,
}) => {
  const originalCard = cards[cardId] || {
    type: 'single_button',
    title: '',
    text: '',
  };

  const [currentId, setCurrentId] = useState(cardId);
  const [type, setType] = useState<CardType>(originalCard.type || 'single_button');
  const [title, setTitle] = useState(originalCard.title || '');
  const [text, setText] = useState(originalCard.text || '');
  const [image, setImage] = useState(originalCard.image || '');
  const [music, setMusic] = useState(originalCard.music || '');
  const [delay, setDelay] = useState<number>(originalCard.delay ?? 2.0);
  const [autoGoto, setAutoGoto] = useState(originalCard.goto || '');
  const [buttonBoxTitle, setButtonBoxTitle] = useState(originalCard.button_box_title || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Single button state
  const [singleLabel, setSingleLabel] = useState(originalCard.button?.label || '');
  const [singleColor, setSingleColor] = useState(originalCard.button?.color || 'green');
  const [singleGoto, setSingleGoto] = useState(originalCard.button?.goto || '');
  const [singleEffects, setSingleEffects] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(originalCard.button?.effects || {}).map(([k, v]) => [k, String(v)])
    )
  );

  // Two button state - Left
  const [leftLabel, setLeftLabel] = useState(originalCard.buttons?.left?.label || '');
  const [leftColor, setLeftColor] = useState(originalCard.buttons?.left?.color || 'red');
  const [leftGoto, setLeftGoto] = useState(originalCard.buttons?.left?.goto || '');
  const [leftEffects, setLeftEffects] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(originalCard.buttons?.left?.effects || {}).map(([k, v]) => [k, String(v)])
    )
  );

  // Two button state - Right
  const [rightLabel, setRightLabel] = useState(originalCard.buttons?.right?.label || '');
  const [rightColor, setRightColor] = useState(originalCard.buttons?.right?.color || 'green');
  const [rightGoto, setRightGoto] = useState(originalCard.buttons?.right?.goto || '');
  const [rightEffects, setRightEffects] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(originalCard.buttons?.right?.effects || {}).map(([k, v]) => [k, String(v)])
    )
  );

  const [idError, setIdError] = useState<string | null>(null);

  const availableImages = Object.keys(assets?.images || {});
  const availableMusic = Object.keys(assets?.music || {});
  const allCardIds = Object.keys(cards);

  const handleIdChange = (newVal: string) => {
    const slug = newVal.replace(/\s+/g, '_');
    setCurrentId(slug);
    if (slug !== cardId && cards[slug]) {
      setIdError('این شناسه قبلاً ثبت شده است.');
    } else {
      setIdError(null);
    }
  };

  const handleEffectChange = (
    setter: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    stat: string,
    value: string
  ) => {
    setter((prev) => ({
      ...prev,
      [stat]: value,
    }));
  };

  const handleSave = () => {
    if (!currentId.trim() || idError) return;

    const newCard: GameCard = {
      type,
      title: title.trim(),
      text: text.trim(),
      image: image || undefined,
      music: music || undefined,
    };

    if (type === 'auto') {
      newCard.delay = Number(delay) || 2;
      newCard.goto = autoGoto;
    } else if (type === 'single_button') {
      if (buttonBoxTitle.trim()) newCard.button_box_title = buttonBoxTitle.trim();
      newCard.button = {
        label: singleLabel.trim() || 'ادامه',
        color: singleColor,
        goto: singleGoto,
        effects: serializeEffects(singleEffects),
      };
    } else if (type === 'two_button') {
      if (buttonBoxTitle.trim()) newCard.button_box_title = buttonBoxTitle.trim();
      newCard.buttons = {
        left: {
          label: leftLabel.trim() || 'انتخاب ۱',
          color: leftColor,
          goto: leftGoto,
          effects: serializeEffects(leftEffects),
        },
        right: {
          label: rightLabel.trim() || 'انتخاب ۲',
          color: rightColor,
          goto: rightGoto,
          effects: serializeEffects(rightEffects),
        },
      };
    }

    onSave(cardId, currentId, newCard);
    onClose();
  };

  const renderEffectInputs = (
    effects: Record<string, string>,
    setter: React.Dispatch<React.SetStateAction<Record<string, string>>>
  ) => {
    const extraKeys = Object.keys(effects).filter(
      (k) => !GAME_STATS.some((s) => s.key === k)
    );
    const allStats = [
      ...GAME_STATS.map((s) => ({ key: s.key as string, name: s.name })),
      ...extraKeys.map((k) => ({ key: k, name: STAT_LABELS[k] || k })),
    ];

    return (
      <div className="space-y-1.5 mt-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white dark:bg-[#1e1e20] p-2.5 rounded-md border border-slate-200 dark:border-[#343438]">
          {allStats.map((s) => (
            <div key={s.key} className="flex items-center justify-between text-xs">
              <span className="text-slate-700 dark:text-[#cbd5e1] text-[11px] font-medium">{s.name}:</span>
              <input
                type="text"
                dir="ltr"
                value={effects[s.key] ?? '+0'}
                onChange={(e) => handleEffectChange(setter, s.key, e.target.value)}
                className="w-16 bg-slate-50 dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-1.5 py-0.5 text-center font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb] font-semibold"
                placeholder="+0"
              />
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-400 dark:text-[#71717a]">
          تغییر نسبی با علامت (+/- مثلاً +2 یا -1) و تنظیم مستقیم با عدد (مثلاً 5)
        </p>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-3xl rounded-xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#1e2d40] border border-blue-200 dark:border-[#2e4c73] flex items-center justify-center text-[#2680eb]">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                ویرایش نود داستانی ({characterName})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#9ca3af] font-mono">{cardId}</p>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                شناسه یکتا (ID)
              </label>
              <input
                type="text"
                dir="ltr"
                value={currentId}
                onChange={(e) => handleIdChange(e.target.value)}
                className="w-full bg-white dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
              />
              {idError && <p className="text-rose-500 mt-1 font-medium">{idError}</p>}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                نوع نود
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CardType)}
                className="w-full bg-white dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb] font-medium cursor-pointer"
              >
                <option value="auto">خودکار (Auto)</option>
                <option value="single_button">تک انتخابی (Single Button)</option>
                <option value="two_button">دو انتخابی (Two Buttons)</option>
                <option value="no_button">پایانی / بدون دکمه</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
              عنوان کارت
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان صحنه یا رویداد..."
              className="w-full bg-white dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
              متن داستان
            </label>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="متن روایت برای نمایش به بازیکن..."
              className="w-full bg-white dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded-md p-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb] leading-relaxed"
            />
          </div>

          {/* Media Assets */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-[#1e1e20] p-3 rounded-lg border border-slate-200 dark:border-[#343438]">
            <div>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                <ImageIcon className="w-3.5 h-3.5 text-amber-500" />
                <span>تصویر</span>
              </label>
              <select
                dir="ltr"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md px-2.5 py-1.5 text-slate-800 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
              >
                <option value="">بدون تصویر</option>
                {availableImages.map((img) => (
                  <option key={img} value={img}>
                    {img}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                <Music className="w-3.5 h-3.5 text-violet-500" />
                <span>موسیقی / صدا</span>
              </label>
              <select
                dir="ltr"
                value={music}
                onChange={(e) => setMusic(e.target.value)}
                className="w-full bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md px-2.5 py-1.5 text-slate-800 dark:text-white font-mono focus:outline-none focus:border-[#2680eb]"
              >
                <option value="">بدون صدا</option>
                {availableMusic.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* AUTO */}
          {type === 'auto' && (
            <div className="bg-sky-50/70 dark:bg-[#192833] p-4 rounded-lg border border-sky-200 dark:border-sky-800/50 space-y-3">
              <h4 className="text-sky-900 dark:text-sky-300 font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                <span>انتقال خودکار</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    تاخیر (ثانیه)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    dir="ltr"
                    value={delay}
                    onChange={(e) => setDelay(parseFloat(e.target.value) || 2)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-sky-300 dark:border-sky-700/60 rounded-md px-3 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    مقصد (goto)
                  </label>
                  <select
                    dir="ltr"
                    value={autoGoto}
                    onChange={(e) => setAutoGoto(e.target.value)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-sky-300 dark:border-sky-700/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-sky-500"
                  >
                    <option value="">-- انتخاب مقصد --</option>
                    {allCardIds.map((id) => (
                      <option key={id} value={id}>
                        {id} ({cards[id]?.title || ''})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* SINGLE BUTTON */}
          {type === 'single_button' && (
            <div className="bg-emerald-50/70 dark:bg-[#1a2c24] p-4 rounded-lg border border-emerald-200 dark:border-emerald-800/50 space-y-3">
              <h4 className="text-emerald-900 dark:text-emerald-300 font-bold flex items-center gap-1.5">
                <ArrowRight className="w-4 h-4" />
                <span>تنظیمات دکمه</span>
              </h4>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  عنوان بخش انتخاب (اختیاری)
                </label>
                <input
                  type="text"
                  value={buttonBoxTitle}
                  onChange={(e) => setButtonBoxTitle(e.target.value)}
                  className="w-full bg-white dark:bg-[#1b1b1d] border border-emerald-300 dark:border-emerald-800/60 rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    متن دکمه
                  </label>
                  <input
                    type="text"
                    value={singleLabel}
                    onChange={(e) => setSingleLabel(e.target.value)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-emerald-300 dark:border-emerald-800/60 rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    رنگ
                  </label>
                  <select
                    value={singleColor}
                    onChange={(e) => setSingleColor(e.target.value)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-emerald-300 dark:border-emerald-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="green">سبز</option>
                    <option value="red">قرمز</option>
                    <option value="brown">کهربایی</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  مقصد (goto)
                </label>
                <select
                  dir="ltr"
                  value={singleGoto}
                  onChange={(e) => setSingleGoto(e.target.value)}
                  className="w-full bg-white dark:bg-[#1b1b1d] border border-emerald-300 dark:border-emerald-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- انتخاب مقصد --</option>
                  {allCardIds.map((id) => (
                    <option key={id} value={id}>
                      {id} ({cards[id]?.title || ''})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  تاثیرات
                </label>
                {renderEffectInputs(singleEffects, setSingleEffects)}
              </div>
            </div>
          )}

          {/* TWO BUTTONS */}
          {type === 'two_button' && (
            <div className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                  عنوان بخش انتخاب (اختیاری)
                </label>
                <input
                  type="text"
                  value={buttonBoxTitle}
                  onChange={(e) => setButtonBoxTitle(e.target.value)}
                  className="w-full bg-white dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#2680eb]"
                />
              </div>

              {/* Left */}
              <div className="bg-violet-50/70 dark:bg-[#241d31] p-4 rounded-lg border border-violet-200 dark:border-violet-800/50 space-y-3">
                <h4 className="text-violet-900 dark:text-violet-300 font-bold">انتخاب اول (Left)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                      متن دکمه
                    </label>
                    <input
                      type="text"
                      value={leftLabel}
                      onChange={(e) => setLeftLabel(e.target.value)}
                      className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                      رنگ
                    </label>
                    <select
                      value={leftColor}
                      onChange={(e) => setLeftColor(e.target.value)}
                      className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                    >
                      <option value="red">قرمز</option>
                      <option value="green">سبز</option>
                      <option value="brown">کهربایی</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    مقصد (goto)
                  </label>
                  <select
                    dir="ltr"
                    value={leftGoto}
                    onChange={(e) => setLeftGoto(e.target.value)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-violet-500"
                  >
                    <option value="">-- انتخاب مقصد --</option>
                    {allCardIds.map((id) => (
                      <option key={id} value={id}>
                        {id} ({cards[id]?.title || ''})
                      </option>
                    ))}
                  </select>
                </div>
                {renderEffectInputs(leftEffects, setLeftEffects)}
              </div>

              {/* Right */}
              <div className="bg-violet-50/70 dark:bg-[#241d31] p-4 rounded-lg border border-violet-200 dark:border-violet-800/50 space-y-3">
                <h4 className="text-violet-900 dark:text-violet-300 font-bold">انتخاب دوم (Right)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                      متن دکمه
                    </label>
                    <input
                      type="text"
                      value={rightLabel}
                      onChange={(e) => setRightLabel(e.target.value)}
                      className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                      رنگ
                    </label>
                    <select
                      value={rightColor}
                      onChange={(e) => setRightColor(e.target.value)}
                      className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                    >
                      <option value="green">سبز</option>
                      <option value="red">قرمز</option>
                      <option value="brown">کهربایی</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-[#cbd5e1] mb-1">
                    مقصد (goto)
                  </label>
                  <select
                    dir="ltr"
                    value={rightGoto}
                    onChange={(e) => setRightGoto(e.target.value)}
                    className="w-full bg-white dark:bg-[#1b1b1d] border border-violet-300 dark:border-violet-800/60 rounded-md px-2.5 py-1.5 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-violet-500"
                  >
                    <option value="">-- انتخاب مقصد --</option>
                    {allCardIds.map((id) => (
                      <option key={id} value={id}>
                        {id} ({cards[id]?.title || ''})
                      </option>
                    ))}
                  </select>
                </div>
                {renderEffectInputs(rightEffects, setRightEffects)}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-between gap-2 flex-wrap">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف کارت</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-rose-600 dark:text-rose-400 font-semibold">حذف شود؟</span>
              <button
                type="button"
                onClick={() => {
                  onDelete(cardId);
                  onClose();
                }}
                className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold"
              >
                بله
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1 bg-slate-200 dark:bg-[#323236] text-slate-700 dark:text-[#e5e7eb] rounded"
              >
                خیر
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5">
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
    </div>
  );
};
