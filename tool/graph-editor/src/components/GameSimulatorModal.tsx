import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  RotateCcw,
  Play,
  ArrowRight,
  Clock,
  Award,
  Star,
  Coins,
  ShieldCheck,
  Zap,
  Sliders,
  Terminal,
  FastForward,
  CornerDownLeft,
  Crosshair,
  Plus,
  Minus,
  Home,
  Users,
} from 'lucide-react';
import { CardButton, GameCard, GameData } from '../types';

interface GameSimulatorModalProps {
  isOpen: boolean;
  gameData: GameData;
  activeCharacterId: string;
  initialCardId?: string;
  onClose: () => void;
  onJumpToGraphNode?: (charId: string, cardId: string) => void;
}

interface HistoryStep {
  cardId: string;
  title: string;
  choiceLabel?: string;
  statsBefore: Record<string, number>;
  effectsApplied?: Record<string, string | number>;
}

const DEFAULT_STATS: Record<string, number> = {
  popularity: 5,
  power: 5,
  security: 5,
  wealth: 5,
};

export const GameSimulatorModal: React.FC<GameSimulatorModalProps> = ({
  isOpen,
  gameData,
  activeCharacterId,
  initialCardId,
  onClose,
  onJumpToGraphNode,
}) => {
  const charKeys = useMemo(() => Object.keys(gameData.characters || {}), [gameData.characters]);

  const [simCharacterId, setSimCharacterId] = useState<string>(() => {
    if (gameData.characters[activeCharacterId]) return activeCharacterId;
    return charKeys[0] || '';
  });

  const [showStartMenu, setShowStartMenu] = useState<boolean>(() => {
    return !initialCardId && Boolean(gameData.menu?.start);
  });

  const activeChar = gameData.characters[simCharacterId] || gameData.characters[charKeys[0]];
  const cards = activeChar?.cards || {};
  const conditions = activeChar?.conditions || [];
  const startCardId = activeChar?.start || Object.keys(cards)[0] || '';

  const [stats, setStats] = useState<Record<string, number>>({ ...DEFAULT_STATS });

  const [currentCardId, setCurrentCardId] = useState<string>(() => {
    if (initialCardId && cards[initialCardId]) return initialCardId;
    return startCardId;
  });

  const [history, setHistory] = useState<HistoryStep[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [lastEffects, setLastEffects] = useState<Record<string, string | number> | null>(null);

  const currentCard: GameCard | undefined = cards[currentCardId];

  const startCharacterRun = useCallback(
    (charId: string, customCardId?: string) => {
      const targetChar = gameData.characters[charId];
      if (!targetChar) return;
      const firstId =
        customCardId && targetChar.cards[customCardId]
          ? customCardId
          : targetChar.start || Object.keys(targetChar.cards)[0] || '';
      setSimCharacterId(charId);
      setStats({ ...DEFAULT_STATS });
      setHistory([]);
      setLastEffects(null);
      setCurrentCardId(firstId);
      setShowStartMenu(false);
    },
    [gameData.characters]
  );

  const evaluateRule = (statVal: number, cmp: string, targetVal: number): boolean => {
    switch (cmp) {
      case '<=':
        return statVal <= targetVal;
      case '>=':
        return statVal >= targetVal;
      case '<':
        return statVal < targetVal;
      case '>':
        return statVal > targetVal;
      case '==':
        return statVal === targetVal;
      case '!=':
        return statVal !== targetVal;
      default:
        return false;
    }
  };

  const checkConditions = useCallback(
    (currentStats: Record<string, number>): string | null => {
      if (!conditions || !Array.isArray(conditions)) return null;

      for (const cond of conditions) {
        if (!cond.when || !Array.isArray(cond.when.rules)) continue;
        const op = cond.when.op || 'and';

        let conditionMet = op === 'and';

        for (const rule of cond.when.rules) {
          const val = currentStats[rule.stat] ?? 5;
          const rulePass = evaluateRule(val, rule.cmp, rule.value);

          if (op === 'and') {
            conditionMet = conditionMet && rulePass;
          } else if (rulePass) {
            conditionMet = true;
            break;
          }
        }

        if (conditionMet && cond.goto && cards[cond.goto]) {
          return cond.goto;
        }
      }

      return null;
    },
    [conditions, cards]
  );

  const handleMakeChoice = useCallback(
    (button: CardButton) => {
      const statsBefore = { ...stats };
      const updatedStats = { ...stats };
      const effects = button.effects || {};

      setLastEffects(effects);

      Object.entries(effects).forEach(([statKey, change]) => {
        if (typeof change === 'number') {
          // Bare numeric values in v2.0.0 reset/set the stat (e.g. ending restart sets 5)
          updatedStats[statKey] = Math.max(0, Math.min(10, change));
        } else {
          const delta = parseInt(String(change), 10) || 0;
          const current = updatedStats[statKey] ?? 5;
          updatedStats[statKey] = Math.max(0, Math.min(10, current + delta));
        }
      });

      setStats(updatedStats);

      const step: HistoryStep = {
        cardId: currentCardId,
        title: currentCard?.title || currentCardId,
        choiceLabel: button.label,
        statsBefore,
        effectsApplied: effects,
      };

      setHistory((prev) => [...prev, step]);

      const triggeredEnding = checkConditions(updatedStats);
      if (triggeredEnding) {
        setCurrentCardId(triggeredEnding);
        return;
      }

      if (button.goto && cards[button.goto]) {
        setCurrentCardId(button.goto);
      }
    },
    [stats, currentCardId, currentCard, checkConditions, cards]
  );

  const handleStepBack = useCallback(() => {
    if (history.length === 0) return;
    const lastStep = history[history.length - 1];
    setStats(lastStep.statsBefore);
    setCurrentCardId(lastStep.cardId);
    setHistory((prev) => prev.slice(0, prev.length - 1));
    setLastEffects(null);
  }, [history]);

  const handleRestart = useCallback(() => {
    setStats({ ...DEFAULT_STATS });
    setHistory([]);
    setLastEffects(null);
    setShowStartMenu(false);
    setCurrentCardId(
      initialCardId && simCharacterId === activeCharacterId && cards[initialCardId]
        ? initialCardId
        : startCardId
    );
  }, [startCardId, cards, initialCardId, simCharacterId, activeCharacterId]);

  const handleAdjustStat = (key: string, delta: number) => {
    setStats((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(10, (prev[key] ?? 5) + delta)),
    }));
  };

  // Auto Card Countdown
  useEffect(() => {
    if (!isOpen || showStartMenu || !currentCard || currentCard.type !== 'auto' || !currentCard.goto) {
      setCountdown(null);
      return;
    }

    const duration = currentCard.delay || 2.0;
    setCountdown(duration);

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 0.1) {
          clearInterval(interval);
          if (currentCard.goto && cards[currentCard.goto]) {
            setHistory((h) => [
              ...h,
              {
                cardId: currentCardId,
                title: currentCard.title || currentCardId,
                choiceLabel: `انتقال خودکار (${duration}s)`,
                statsBefore: stats,
              },
            ]);
            setCurrentCardId(currentCard.goto);
          }
          return null;
        }
        return Math.max(0, +(prev - 0.1).toFixed(1));
      });
    }, 100);

    return () => clearInterval(interval);
  }, [isOpen, showStartMenu, currentCardId, currentCard, cards, stats]);

  // Keyboard Shortcuts
  useEffect(() => {
    if (!isOpen || showStartMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (!currentCard) return;

      if (e.key === 'Backspace' && history.length > 0) {
        e.preventDefault();
        handleStepBack();
        return;
      }

      if (currentCard.type === 'single_button' && currentCard.button) {
        if (e.key === 'Enter' || e.key === '1') {
          e.preventDefault();
          handleMakeChoice(currentCard.button);
        }
      } else if (currentCard.type === 'two_button' && currentCard.buttons) {
        if (e.key === '1' && currentCard.buttons.left) {
          e.preventDefault();
          handleMakeChoice(currentCard.buttons.left);
        } else if (e.key === '2' && currentCard.buttons.right) {
          e.preventDefault();
          handleMakeChoice(currentCard.buttons.right);
        }
      } else if (currentCard.type === 'auto' && currentCard.goto) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (cards[currentCard.goto]) {
            setCurrentCardId(currentCard.goto);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showStartMenu, currentCard, history.length, handleStepBack, handleMakeChoice, cards, onClose]);

  const statConfig = [
    { key: 'popularity', name: 'محبوبیت', color: 'bg-sky-500', icon: <Star className="w-3.5 h-3.5 text-sky-500" /> },
    { key: 'power', name: 'قدرت', color: 'bg-violet-500', icon: <Zap className="w-3.5 h-3.5 text-violet-500" /> },
    { key: 'security', name: 'امنیت', color: 'bg-amber-500', icon: <ShieldCheck className="w-3.5 h-3.5 text-amber-500" /> },
    { key: 'wealth', name: 'ثروت', color: 'bg-emerald-500', icon: <Coins className="w-3.5 h-3.5 text-emerald-500" /> },
  ];

  const isEndingCard = currentCardId.startsWith('ending_') || currentCard?.type === 'no_button';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-5 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-5xl rounded-xl shadow-2xl flex flex-col h-[92vh] max-h-[860px] overflow-hidden animate-modal-in">
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-emerald-600 flex items-center justify-center text-white shrink-0">
              <Play className="w-3.5 h-3.5 fill-current" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 dark:text-white text-sm truncate">
                  شبیه‌ساز {gameData.menu?.title || 'بلوف زن'}
                </span>
                <span className="text-[11px] font-mono text-slate-400 dark:text-[#8b8b90] hidden sm:inline">
                  v{gameData.game_version}
                </span>
              </div>
            </div>
          </div>

          {/* Character Switcher inside Simulator */}
          <div className="flex items-center gap-1 overflow-x-auto">
            {charKeys.map((cid) => {
              const ch = gameData.characters[cid];
              const isSelectedChar = !showStartMenu && simCharacterId === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => startCharacterRun(cid)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap border ${
                    isSelectedChar
                      ? 'bg-[#2680eb] text-white border-[#2680eb]'
                      : 'bg-slate-100 dark:bg-[#1e1e20] text-slate-700 dark:text-[#d4d4d8] border-slate-300 dark:border-[#3e3e42] hover:bg-slate-200 dark:hover:bg-[#323236]'
                  }`}
                >
                  {ch.name || cid}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowStartMenu(true)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                showStartMenu
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-800 dark:text-[#e5e7eb] border-slate-300 dark:border-[#45454a]'
              }`}
              title="منوی انتخاب شخصیت"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">منو</span>
            </button>

            <button
              type="button"
              onClick={handleStepBack}
              disabled={showStartMenu || history.length === 0}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                !showStartMenu && history.length > 0
                  ? 'bg-white dark:bg-[#2d2d30] hover:bg-slate-100 dark:hover:bg-[#38383c] text-slate-700 dark:text-[#e5e7eb] border-slate-300 dark:border-[#45454a]'
                  : 'bg-slate-100 dark:bg-[#1e1e20] text-slate-400 dark:text-[#6b7280] border-slate-200 dark:border-[#343438] cursor-not-allowed'
              }`}
              title="گام قبل (Backspace)"
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">گام قبل</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-slate-100 dark:bg-[#323236] hover:bg-slate-200 dark:hover:bg-[#3e3e42] text-slate-800 dark:text-[#e5e7eb] text-xs font-medium rounded-md transition-colors border border-slate-300 dark:border-[#45454a]"
              title="شروع مجدد"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">شروع مجدد</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#323236] transition-colors"
              title="بستن (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stat Meters Bar (Interactive Debugging) */}
        <div className="bg-slate-50 dark:bg-[#1e1e20] border-b border-slate-200 dark:border-[#3a3a3e] px-4 sm:px-5 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
          {statConfig.map((s) => {
            const val = stats[s.key] ?? 5;
            const rawDelta = lastEffects?.[s.key];
            const isResetNumeric = typeof rawDelta === 'number';
            const deltaNum =
              rawDelta !== undefined
                ? typeof rawDelta === 'number'
                  ? rawDelta
                  : parseInt(String(rawDelta), 10) || 0
                : 0;

            return (
              <div
                key={s.key}
                className="bg-white dark:bg-[#252526] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#343438] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-xs gap-1">
                  <span className="text-slate-700 dark:text-[#e5e7eb] font-medium flex items-center gap-1.5 truncate">
                    {s.icon}
                    <span className="text-[11px] truncate">{s.name}</span>
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    {rawDelta !== undefined && (isResetNumeric || deltaNum !== 0) && (
                      <span
                        className={`text-[10px] font-mono font-bold tabular-nums ${
                          isResetNumeric
                            ? 'text-sky-600 dark:text-sky-400'
                            : deltaNum > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isResetNumeric ? `=${deltaNum}` : deltaNum > 0 ? `+${deltaNum}` : deltaNum}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAdjustStat(s.key, -1)}
                      className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      title="کاهش دستی"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-[11px] tabular-nums min-w-[28px] text-center">
                      {val}/10
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustStat(s.key, 1)}
                      className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#323236] text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      title="افزایش دستی"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-slate-100 dark:bg-[#161618] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${s.color} transition-all duration-200 rounded-full`}
                    style={{ width: `${Math.min(100, Math.max(0, val * 10))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Split View */}
        <div className="flex-1 flex overflow-hidden">
          {/* Side Debugger: Conditions & History */}
          <div className="w-72 border-l border-slate-200 dark:border-[#3a3a3e] bg-slate-50/70 dark:bg-[#202022] p-4 overflow-y-auto hidden md:flex flex-col gap-4 shrink-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 dark:text-[#e5e7eb] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-violet-500" />
                  <span>شرط‌های «{activeChar?.name}»</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                  {conditions.length}
                </span>
              </div>

              <div className="space-y-1.5">
                {conditions.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-[#71717a] p-2 text-center bg-white dark:bg-[#252526] rounded border border-slate-200 dark:border-[#343438]">
                    شرطی تعریف نشده
                  </p>
                ) : (
                  conditions.map((cond, idx) => {
                    const rules = cond.when?.rules || [];
                    const op = cond.when?.op || 'and';
                    const isMet =
                      op === 'and'
                        ? rules.every((r) => evaluateRule(stats[r.stat] ?? 5, r.cmp, r.value))
                        : rules.some((r) => evaluateRule(stats[r.stat] ?? 5, r.cmp, r.value));

                    return (
                      <div
                        key={idx}
                        className={`p-2 rounded-md border text-[11px] transition-colors ${
                          isMet
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 font-semibold'
                            : 'bg-white dark:bg-[#252526] border-slate-200 dark:border-[#343438] text-slate-600 dark:text-[#a1a1aa]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[10px] tabular-nums">#{idx + 1}</span>
                          <span className="text-[10px]">{isMet ? 'فعال شد' : 'غیرفعال'}</span>
                        </div>
                        <div className="text-[10px] font-mono opacity-80">
                          {rules.map((r, i) => (
                            <span key={i} className="block" dir="ltr">
                              {r.stat} {r.cmp} {r.value}
                            </span>
                          ))}
                        </div>
                        <div className="text-[10px] text-[#2680eb] dark:text-sky-400 mt-1 truncate font-mono">
                          → {cond.goto}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0">
              <span className="text-xs font-bold text-slate-700 dark:text-[#e5e7eb] flex items-center gap-1.5 mb-2">
                <Terminal className="w-3.5 h-3.5 text-[#2680eb]" />
                <span className="tabular-nums">مسیر طی شده ({history.length})</span>
              </span>

              <div className="space-y-1.5 flex-1 overflow-y-auto pr-1">
                {history.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-[#71717a] p-2 text-center bg-white dark:bg-[#252526] rounded border border-slate-200 dark:border-[#343438]">
                    ابتدای اجرا
                  </p>
                ) : (
                  history.map((h, idx) => (
                    <div
                      key={idx}
                      className="bg-white dark:bg-[#252526] p-2 rounded-md border border-slate-200 dark:border-[#343438] text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-slate-400 text-[10px] tabular-nums">#{idx + 1}</span>
                        <span className="font-mono font-semibold text-slate-600 dark:text-[#a1a1aa] text-[10px] truncate max-w-[120px]">
                          {h.cardId}
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-[#e5e7eb] font-medium truncate">{h.title}</div>
                      {h.choiceLabel && (
                        <div className="text-[#2680eb] dark:text-sky-400 text-[10px] truncate">
                          {h.choiceLabel}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Viewport */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto flex flex-col justify-between bg-slate-50/40 dark:bg-[#1a1a1a]">
            {showStartMenu ? (
              <div className="space-y-6 max-w-2xl mx-auto w-full my-auto py-4">
                <div className="bg-white dark:bg-[#252526] p-6 rounded-xl border border-slate-300 dark:border-[#3e3e42] text-center space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-[#2680eb]/15 text-[#2680eb] flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {gameData.menu?.title || 'بلوف زن'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-[#cbd5e1] leading-relaxed">
                    {gameData.menu?.text || 'شخصیت مورد نظر خود را برای شروع بازی انتخاب کنید.'}
                  </p>
                  {gameData.menu?.music && (
                    <div className="text-[11px] font-mono text-slate-400">
                      موسیقی منو: {gameData.menu.music}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {charKeys.map((cid) => {
                    const ch = gameData.characters[cid];
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => startCharacterRun(cid)}
                        className="p-4 rounded-xl bg-white dark:bg-[#252526] hover:border-[#2680eb] border border-slate-300 dark:border-[#3e3e42] text-right transition-colors group space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-[#2680eb]">
                            {ch.name || cid}
                          </span>
                          <Play className="w-3.5 h-3.5 text-emerald-500 fill-current" />
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {Object.keys(ch.cards || {}).length} کارت · شروع: {ch.start}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : currentCard ? (
              <div className="space-y-4 max-w-2xl mx-auto w-full">
                {/* Ribbon */}
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1 rounded">
                      {activeChar?.name}
                    </span>
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-[#e5e7eb] bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] px-2.5 py-1 rounded">
                      {currentCardId}
                    </span>
                    {onJumpToGraphNode && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToGraphNode(simCharacterId, currentCardId);
                          onClose();
                        }}
                        className="flex items-center gap-1 text-[11px] text-[#2680eb] dark:text-sky-400 hover:underline px-2 py-1"
                        title="پرش به این نود در گراف"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>نمایش در گراف</span>
                      </button>
                    )}
                  </div>

                  {isEndingCard ? (
                    <span className="text-xs bg-rose-600 text-white font-semibold px-3 py-1 rounded flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> پایان سناریو
                    </span>
                  ) : currentCard.type === 'auto' && countdown !== null ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-sky-700 dark:text-sky-300 font-medium flex items-center gap-1.5 bg-sky-100 dark:bg-[#192833] border border-sky-300 dark:border-sky-800 px-2.5 py-1 rounded tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>انتقال: {countdown}s</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (currentCard.goto && cards[currentCard.goto]) {
                            setCurrentCardId(currentCard.goto);
                          }
                        }}
                        className="text-xs text-[#2680eb] dark:text-sky-400 font-semibold flex items-center gap-1 bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] px-2.5 py-1 rounded hover:bg-slate-50 dark:hover:bg-[#323236]"
                      >
                        <FastForward className="w-3 h-3" />
                        <span>ادامه فوری</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Stage Card */}
                <div className="bg-white dark:bg-[#252526] p-5 sm:p-6 rounded-xl border border-slate-300 dark:border-[#3e3e42] space-y-4">
                  <h3 className="text-slate-900 dark:text-white font-bold text-base sm:text-lg leading-snug">
                    {currentCard.title}
                  </h3>

                  {currentCard.image && (
                    <div className="text-slate-500 dark:text-[#9ca3af] font-mono text-xs flex items-center gap-2">
                      <span>تصویر:</span>
                      <span className="text-[#2680eb] dark:text-sky-400 font-semibold">
                        {currentCard.image}
                      </span>
                    </div>
                  )}

                  <div className="text-slate-800 dark:text-[#e5e7eb] text-sm leading-relaxed whitespace-pre-line bg-slate-50 dark:bg-[#1b1b1d] p-4 rounded-lg border border-slate-200 dark:border-[#343438]">
                    {currentCard.text}
                  </div>
                </div>

                {/* Choices */}
                <div className="space-y-2">
                  {currentCard.button_box_title && (
                    <div className="text-xs text-slate-500 dark:text-[#9ca3af] font-semibold px-1">
                      {currentCard.button_box_title}
                    </div>
                  )}

                  {currentCard.type === 'single_button' && currentCard.button && (
                    <button
                      type="button"
                      onClick={() => handleMakeChoice(currentCard.button!)}
                      className={`w-full py-3.5 px-4 rounded-lg font-semibold text-sm transition-colors flex items-center justify-between ${
                        currentCard.button.color === 'red'
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : currentCard.button.color === 'green'
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-amber-600 hover:bg-amber-700 text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] bg-black/20 px-1.5 py-0.5 rounded font-mono">1</span>
                        <span>{currentCard.button.label}</span>
                      </div>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  {currentCard.type === 'two_button' && currentCard.buttons && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {currentCard.buttons.left && (
                        <button
                          type="button"
                          onClick={() => handleMakeChoice(currentCard.buttons!.left!)}
                          className={`py-3.5 px-4 rounded-lg font-semibold text-xs sm:text-sm transition-colors flex items-center justify-between ${
                            currentCard.buttons.left.color === 'red'
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : currentCard.buttons.left.color === 'green'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-amber-600 hover:bg-amber-700 text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-[10px] bg-black/20 px-1.5 py-0.5 rounded font-mono shrink-0">
                              1
                            </span>
                            <span className="truncate">{currentCard.buttons.left.label}</span>
                          </div>
                          <ArrowRight className="w-4 h-4 shrink-0 mr-1" />
                        </button>
                      )}

                      {currentCard.buttons.right && (
                        <button
                          type="button"
                          onClick={() => handleMakeChoice(currentCard.buttons!.right!)}
                          className={`py-3.5 px-4 rounded-lg font-semibold text-xs sm:text-sm transition-colors flex items-center justify-between ${
                            currentCard.buttons.right.color === 'red'
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : currentCard.buttons.right.color === 'green'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-amber-600 hover:bg-amber-700 text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-[10px] bg-black/20 px-1.5 py-0.5 rounded font-mono shrink-0">
                              2
                            </span>
                            <span className="truncate">{currentCard.buttons.right.label}</span>
                          </div>
                          <ArrowRight className="w-4 h-4 shrink-0 mr-1" />
                        </button>
                      )}
                    </div>
                  )}

                  {isEndingCard && !currentCard.button && (
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="w-full py-3.5 px-5 rounded-lg font-semibold text-sm bg-[#2680eb] hover:bg-blue-600 text-white transition-colors flex items-center justify-center gap-2 mt-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>شروع مجدد</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-16 text-slate-500 dark:text-[#9ca3af]">
                کارت <span className="font-mono text-slate-900 dark:text-white">{currentCardId}</span> یافت نشد.
              </div>
            )}

            {/* Footer Hints */}
            <div className="border-t border-slate-200 dark:border-[#343438] pt-3 mt-4 text-[11px] text-slate-500 dark:text-[#8b8b90] flex items-center justify-between flex-wrap gap-2">
              <span>کلیدهای 1 و 2: انتخاب · Backspace: گام قبل · Esc: بستن</span>
              <span className="font-mono tabular-nums">گام: {history.length}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
