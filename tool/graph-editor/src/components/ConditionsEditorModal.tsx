import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Sliders, ArrowRight, AlertCircle } from 'lucide-react';
import { ComparisonOp, ConditionOp, ConditionRule, GameCard, GameCondition } from '../types';
import { GAME_STATS, STAT_LABELS } from '../constants/gameStats';

interface ConditionsEditorModalProps {
  isOpen: boolean;
  characterName: string;
  conditions: GameCondition[];
  cards: Record<string, GameCard>;
  onClose: () => void;
  onSaveConditions: (newConditions: GameCondition[]) => void;
}

export const ConditionsEditorModal: React.FC<ConditionsEditorModalProps> = ({
  isOpen,
  characterName,
  conditions: initialConditions,
  cards,
  onClose,
  onSaveConditions,
}) => {
  const [conditions, setConditions] = useState<GameCondition[]>(
    JSON.parse(JSON.stringify(initialConditions || []))
  );

  const allCardIds = Object.keys(cards);

  const stats = GAME_STATS.map((s) => ({ key: s.key as string, name: s.name }));

  const comparisons: Array<{ value: ComparisonOp; label: string }> = [
    { value: '<=', label: '<=' },
    { value: '>=', label: '>=' },
    { value: '<', label: '<' },
    { value: '>', label: '>' },
    { value: '==', label: '==' },
    { value: '!=', label: '!=' },
  ];

  const handleAddCondition = () => {
    const newCond: GameCondition = {
      when: {
        op: 'and',
        rules: [{ stat: 'popularity', cmp: '<=', value: 0 }],
      },
      goto: allCardIds[0] || '',
    };
    setConditions([...conditions, newCond]);
  };

  const handleDeleteCondition = (index: number) => {
    setConditions(conditions.filter((_, i) => i !== index));
  };

  const handleOpChange = (condIdx: number, op: ConditionOp) => {
    const updated = [...conditions];
    updated[condIdx].when.op = op;
    setConditions(updated);
  };

  const handleAddRule = (condIdx: number) => {
    const updated = [...conditions];
    updated[condIdx].when.rules.push({
      stat: 'wealth',
      cmp: '<=',
      value: 0,
    });
    setConditions(updated);
  };

  const handleDeleteRule = (condIdx: number, ruleIdx: number) => {
    const updated = [...conditions];
    updated[condIdx].when.rules = updated[condIdx].when.rules.filter((_, i) => i !== ruleIdx);
    setConditions(updated);
  };

  const handleRuleChange = (
    condIdx: number,
    ruleIdx: number,
    field: keyof ConditionRule,
    value: string | number
  ) => {
    const updated = [...conditions];
    const rule = { ...updated[condIdx].when.rules[ruleIdx] };

    if (field === 'value') {
      rule.value = parseInt(String(value), 10) || 0;
    } else if (field === 'stat') {
      rule.stat = String(value);
    } else if (field === 'cmp') {
      rule.cmp = value as ComparisonOp;
    }

    updated[condIdx].when.rules[ruleIdx] = rule;
    setConditions(updated);
  };

  const handleGotoChange = (condIdx: number, goto: string) => {
    const updated = [...conditions];
    updated[condIdx].goto = goto;
    setConditions(updated);
  };

  const handleSave = () => {
    onSaveConditions(conditions);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 select-none">
      <div className="bg-white dark:bg-[#252526] border border-slate-300 dark:border-[#3e3e42] w-full max-w-4xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#3a3a3e] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-[#241d31] border border-violet-200 dark:border-violet-800/50 flex items-center justify-center text-violet-600 dark:text-violet-400">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base">
                شرط‌های پایان بازی — {characterName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9ca3af]">
                قوانینی که پس از هر انتخاب برای انتقال به کارت پایانی این شخصیت بررسی می‌شوند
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

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-slate-800 dark:text-[#e5e7eb] text-xs flex-1">
          {conditions.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-[#1e1e20] rounded-lg border border-slate-200 dark:border-[#343438]">
              <AlertCircle className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-slate-500 dark:text-[#9ca3af]">هیچ شرطی تعریف نشده است.</p>
            </div>
          ) : (
            conditions.map((cond, condIdx) => (
              <div
                key={condIdx}
                className="bg-slate-50 dark:bg-[#1e1e20] p-4 rounded-lg border border-slate-200 dark:border-[#343438] space-y-3"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded bg-blue-100 dark:bg-[#1e2d40] text-[#2680eb] font-mono tabular-nums flex items-center justify-center font-bold">
                      {condIdx + 1}
                    </span>
                    <select
                      value={cond.when.op}
                      onChange={(e) => handleOpChange(condIdx, e.target.value as ConditionOp)}
                      className="bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1 text-xs text-[#2680eb] dark:text-sky-400 font-semibold focus:outline-none focus:border-[#2680eb] cursor-pointer"
                    >
                      <option value="and">تمام بندها برقرار باشند (AND)</option>
                      <option value="or">حداقل یک بند برقرار باشد (OR)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteCondition(condIdx)}
                    className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors"
                    title="حذف شرط"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Rules */}
                <div className="space-y-2 pr-3 border-r-2 border-[#2680eb]/50">
                  {cond.when.rules.map((rule, ruleIdx) => (
                    <div
                      key={ruleIdx}
                      className="flex items-center gap-2 flex-wrap bg-white dark:bg-[#252526] p-2 rounded border border-slate-200 dark:border-[#38383c]"
                    >
                      <select
                        value={rule.stat}
                        onChange={(e) => handleRuleChange(condIdx, ruleIdx, 'stat', e.target.value)}
                        className="bg-slate-50 dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-[#2680eb] cursor-pointer"
                      >
                        {stats.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.name}
                          </option>
                        ))}
                        {!stats.some((s) => s.key === rule.stat) && (
                          <option value={rule.stat}>{STAT_LABELS[rule.stat] || rule.stat}</option>
                        )}
                      </select>

                      <select
                        dir="ltr"
                        value={rule.cmp}
                        onChange={(e) => handleRuleChange(condIdx, ruleIdx, 'cmp', e.target.value)}
                        className="bg-slate-50 dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded px-2.5 py-1 text-xs text-amber-600 dark:text-amber-400 font-mono font-semibold focus:outline-none focus:border-[#2680eb] cursor-pointer"
                      >
                        {comparisons.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        dir="ltr"
                        value={rule.value}
                        onChange={(e) => handleRuleChange(condIdx, ruleIdx, 'value', e.target.value)}
                        className="w-20 bg-slate-50 dark:bg-[#1b1b1d] border border-slate-300 dark:border-[#45454a] rounded px-2 py-1 text-xs text-slate-900 dark:text-white font-mono text-center font-bold focus:outline-none focus:border-[#2680eb]"
                      />

                      {cond.when.rules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(condIdx, ruleIdx)}
                          className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                          title="حذف بند"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleAddRule(condIdx)}
                    className="flex items-center gap-1 text-[11px] text-[#2680eb] dark:text-sky-400 hover:underline font-semibold pt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن بند جدید</span>
                  </button>
                </div>

                {/* Goto */}
                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-200 dark:border-[#343438]">
                  <span className="font-semibold text-slate-700 dark:text-[#cbd5e1] flex items-center gap-1">
                    <ArrowRight className="w-3.5 h-3.5 text-[#2680eb]" />
                    <span>انتقال به کارت:</span>
                  </span>
                  <select
                    dir="ltr"
                    value={cond.goto}
                    onChange={(e) => handleGotoChange(condIdx, e.target.value)}
                    className="flex-1 min-w-[200px] bg-white dark:bg-[#2a2a2d] border border-slate-300 dark:border-[#45454a] rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#2680eb] cursor-pointer"
                  >
                    {allCardIds.map((id) => (
                      <option key={id} value={id}>
                        {id} ({cards[id]?.title || ''})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}

          <button
            type="button"
            onClick={handleAddCondition}
            className="w-full py-2.5 border border-dashed border-slate-300 dark:border-[#45454a] hover:border-[#2680eb] rounded-lg text-slate-700 dark:text-[#d4d4d8] font-semibold flex items-center justify-center gap-2 transition-colors bg-slate-50 dark:bg-[#1e1e20] hover:bg-slate-100 dark:hover:bg-[#2a2a2d]"
          >
            <Plus className="w-4 h-4" />
            <span>افزودن شرط جدید</span>
          </button>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#3a3a3e] bg-slate-50 dark:bg-[#202022] flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-[#9ca3af] tabular-nums">
            {conditions.length} شرط ثبت شده
          </span>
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
              <span>ذخیره شرط‌ها</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
