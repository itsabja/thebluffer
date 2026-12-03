import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CardType,
  EditorSettings,
  GameAssets,
  GameCard,
  GameCharacter,
  GameCondition,
  GameData,
  GameMenu,
  NodePosition,
  ProjectBundle,
} from './types';
import { DEFAULT_GAME_DATA } from './data/defaultGameData';
import { validateGameJson } from './utils/validator';
import {
  computeAutoLayout,
  extractEdges,
  NODE_BASE_HEIGHT,
  NODE_WIDTH,
} from './utils/graphLayout';
import { downloadJsonFile } from './utils/jsonFormat';
import { Header, FilterCategory } from './components/Header';
import { GraphCanvas } from './components/GraphCanvas';
import { OutlinerSidebar } from './components/OutlinerSidebar';
import { CardEditorModal } from './components/CardEditorModal';
import { ConditionsEditorModal } from './components/ConditionsEditorModal';
import { AssetsManagerModal } from './components/AssetsManagerModal';
import { CharacterManagerModal } from './components/CharacterManagerModal';
import { ImportModal } from './components/ImportModal';
import { ExportModal } from './components/ExportModal';
import { GameSimulatorModal } from './components/GameSimulatorModal';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_DATA_KEY = 'tgsge_game_data_v4';
const STORAGE_CHAR_POS_KEY = 'tgsge_char_positions_v2';
const STORAGE_ACTIVE_CHAR_KEY = 'tgsge_active_char_v1';
const STORAGE_VIEWPORT_KEY = 'tgsge_viewport_v2';
const STORAGE_SETTINGS_KEY = 'tgsge_settings_v1';
const STORAGE_BACKUP_KEY = 'tgsge_emergency_backup_v3';

const MAX_HISTORY = 40;

const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  showGrid: true,
  snapToGrid: false,
  gridOpacity: 'subtle',
  showMinimap: true,
  showOutliner: false,
  showLegend: true,
  autoSaveIntervalMs: 250,
};

interface HistorySnapshot {
  gameData: GameData;
  positionsByCharacter: Record<string, Record<string, NodePosition>>;
  activeCharacterId: string;
}

function buildInitialCharacterPositions(
  data: GameData,
  savedMap?: Record<string, Record<string, NodePosition>> | null
): Record<string, Record<string, NodePosition>> {
  const result: Record<string, Record<string, NodePosition>> = {};
  for (const [charId, charData] of Object.entries(data.characters || {})) {
    const existing = savedMap?.[charId];
    if (existing && Object.keys(existing).length > 0) {
      // Ensure any newly added cards also receive a fallback coordinate
      const computed = computeAutoLayout(charData.cards || {}, charData.start || '');
      result[charId] = { ...computed, ...existing };
    } else {
      result[charId] = computeAutoLayout(charData.cards || {}, charData.start || '');
    }
  }
  return result;
}

export default function App() {
  // 1. Load Editor Settings (defaulting to Photoshop Dark Theme)
  const [settings, setSettings] = useState<EditorSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('Could not restore settings', e);
    }
    return DEFAULT_SETTINGS;
  });

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // 2. Load initial v2.0.0 multi-character game data
  const [gameData, setGameData] = useState<GameData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DATA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.characters && Object.keys(parsed.characters).length > 0) {
          return parsed;
        }
      }
      const backup = localStorage.getItem(STORAGE_BACKUP_KEY);
      if (backup) {
        const parsedBackup = JSON.parse(backup);
        if (
          parsedBackup?.data?.characters &&
          Object.keys(parsedBackup.data.characters).length > 0
        ) {
          return parsedBackup.data;
        }
      }
    } catch (e) {
      console.warn('Failed to load saved state, using default', e);
    }
    return DEFAULT_GAME_DATA;
  });

  // 3. Active character selection
  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_CHAR_KEY);
      if (saved && gameData.characters[saved]) return saved;
    } catch (e) {
      console.warn('Failed to restore active character', e);
    }
    return Object.keys(gameData.characters)[0] || 'trump';
  });

  // Ensure activeCharacterId stays valid if characters change
  const safeActiveCharacterId = gameData.characters[activeCharacterId]
    ? activeCharacterId
    : Object.keys(gameData.characters)[0] || '';

  const activeCharacter: GameCharacter = gameData.characters[safeActiveCharacterId] || {
    name: 'شخصیت',
    start: '',
    cards: {},
    conditions: [],
  };

  // 4. Per-character node positions
  const [positionsByCharacter, setPositionsByCharacter] = useState<
    Record<string, Record<string, NodePosition>>
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CHAR_POS_KEY);
      if (saved) {
        return buildInitialCharacterPositions(gameData, JSON.parse(saved));
      }
      const backup = localStorage.getItem(STORAGE_BACKUP_KEY);
      if (backup) {
        const parsedBackup = JSON.parse(backup);
        if (parsedBackup?.charPositions) {
          return buildInitialCharacterPositions(gameData, parsedBackup.charPositions);
        }
      }
    } catch (e) {
      console.warn('Failed to load saved character positions', e);
    }
    return buildInitialCharacterPositions(gameData, null);
  });

  const activePositions = useMemo(
    () =>
      positionsByCharacter[safeActiveCharacterId] ||
      computeAutoLayout(activeCharacter.cards || {}, activeCharacter.start || ''),
    [positionsByCharacter, safeActiveCharacterId, activeCharacter.cards, activeCharacter.start]
  );

  // 5. Undo / Redo History Stacks
  const [past, setPast] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  // 6. Viewport Pan & Zoom
  const [pan, setPan] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VIEWPORT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.pan?.x === 'number' && typeof parsed?.pan?.y === 'number') {
          return parsed.pan;
        }
      }
    } catch (e) {
      console.warn('Could not restore pan', e);
    }
    return { x: 80, y: 160 };
  });

  const [zoom, setZoom] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VIEWPORT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.zoom === 'number') {
          return parsed.zoom;
        }
      }
    } catch (e) {
      console.warn('Could not restore zoom', e);
    }
    return 0.72;
  });

  // Auto-Save Status
  const [autoSaveStatus, setAutoSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<string>('هم‌اکنون');

  // Selection & Search
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterCategory>('all');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Pending card focus across character switch
  const pendingFocusCardRef = useRef<string | null>(null);

  // Modals state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [isConditionsOpen, setIsConditionsOpen] = useState(false);
  const [isAssetsOpen, setIsAssetsOpen] = useState(false);
  const [isCharactersOpen, setIsCharactersOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [simulatorStartId, setSimulatorStartId] = useState<string | undefined>(undefined);

  // Real-time validation (whole project) & active character edges
  const validation = useMemo(() => validateGameJson(gameData), [gameData]);
  const edges = useMemo(() => extractEdges(activeCharacter.cards || {}), [activeCharacter.cards]);

  const inDegreeMap = useMemo(() => {
    const map: Record<string, number> = {};
    Object.keys(activeCharacter.cards || {}).forEach((id) => {
      map[id] = 0;
    });
    edges.forEach((edge) => {
      if (map[edge.targetCardId] !== undefined) {
        map[edge.targetCardId]++;
      }
    });
    return map;
  }, [activeCharacter.cards, edges]);

  // Search & Filter matches (within active character)
  const matchedList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cards = activeCharacter.cards || {};
    const allCardIds = new Set(Object.keys(cards));

    return Object.keys(cards).filter((id) => {
      const card = cards[id];

      if (filterType === 'auto' && card.type !== 'auto') return false;
      if (filterType === 'single_button' && card.type !== 'single_button') return false;
      if (filterType === 'two_button' && card.type !== 'two_button') return false;
      if (filterType === 'ending' && !id.startsWith('ending_') && card.type !== 'no_button')
        return false;
      if (filterType === 'orphan' && (inDegreeMap[id] > 0 || id === activeCharacter.start))
        return false;
      if (filterType === 'broken') {
        let hasBroken = false;
        if (card.type === 'auto' && card.goto && !allCardIds.has(card.goto)) hasBroken = true;
        if (card.type === 'single_button' && card.button?.goto && !allCardIds.has(card.button.goto))
          hasBroken = true;
        if (card.type === 'two_button' && card.buttons) {
          if (card.buttons.left?.goto && !allCardIds.has(card.buttons.left.goto)) hasBroken = true;
          if (card.buttons.right?.goto && !allCardIds.has(card.buttons.right.goto))
            hasBroken = true;
        }
        if (!hasBroken) return false;
      }

      if (!q) return true;
      if (id.toLowerCase().includes(q)) return true;
      if (card.title?.toLowerCase().includes(q)) return true;
      if (card.text?.toLowerCase().includes(q)) return true;
      if (card.button?.label?.toLowerCase().includes(q)) return true;
      if (card.button?.goto?.toLowerCase().includes(q)) return true;
      if (card.buttons?.left?.label?.toLowerCase().includes(q)) return true;
      if (card.buttons?.left?.goto?.toLowerCase().includes(q)) return true;
      if (card.buttons?.right?.label?.toLowerCase().includes(q)) return true;
      if (card.buttons?.right?.goto?.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [activeCharacter.cards, activeCharacter.start, searchQuery, filterType, inDegreeMap]);

  const matchedCardIds = useMemo(() => new Set(matchedList), [matchedList]);
  const isFilterActive = searchQuery.trim().length > 0 || filterType !== 'all';

  // History Snapshot Helper
  const recordHistory = useCallback(() => {
    setPast((prev) => {
      const next = [
        ...prev,
        {
          gameData,
          positionsByCharacter,
          activeCharacterId: safeActiveCharacterId,
        },
      ];
      return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
    });
    setFuture([]);
  }, [gameData, positionsByCharacter, safeActiveCharacterId]);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setFuture((prev) => [
      { gameData, positionsByCharacter, activeCharacterId: safeActiveCharacterId },
      ...prev,
    ]);
    setPast(past.slice(0, past.length - 1));
    setGameData(previous.gameData);
    setPositionsByCharacter(previous.positionsByCharacter);
    setActiveCharacterId(previous.activeCharacterId);
  }, [past, gameData, positionsByCharacter, safeActiveCharacterId]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((prev) => [
      ...prev,
      { gameData, positionsByCharacter, activeCharacterId: safeActiveCharacterId },
    ]);
    setFuture(future.slice(1));
    setGameData(next.gameData);
    setPositionsByCharacter(next.positionsByCharacter);
    setActiveCharacterId(next.activeCharacterId);
  }, [future, gameData, positionsByCharacter, safeActiveCharacterId]);

  // Global keyboard shortcuts (Undo / Redo / Search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target as HTMLElement).isContentEditable
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const searchInput = document.querySelector('header input[type="text"]') as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Auto-save gameData & character positions
  useEffect(() => {
    setAutoSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(gameData));
        localStorage.setItem(STORAGE_CHAR_POS_KEY, JSON.stringify(positionsByCharacter));
        localStorage.setItem(STORAGE_ACTIVE_CHAR_KEY, safeActiveCharacterId);
        localStorage.setItem(
          STORAGE_BACKUP_KEY,
          JSON.stringify({
            data: gameData,
            charPositions: positionsByCharacter,
            activeCharacterId: safeActiveCharacterId,
            timestamp: Date.now(),
          })
        );
        setAutoSaveStatus('saved');
        const now = new Date();
        setLastSavedTime(
          `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
        );
      } catch (e) {
        console.error('Auto-save error', e);
      }
    }, settings.autoSaveIntervalMs || 250);

    return () => window.clearTimeout(timer);
  }, [gameData, positionsByCharacter, safeActiveCharacterId, settings.autoSaveIntervalMs]);

  // Auto-save Viewport (lightweight)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_VIEWPORT_KEY, JSON.stringify({ pan, zoom }));
      } catch (e) {
        console.warn('Viewport save error', e);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [pan, zoom]);

  // Auto-save Editor Settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Settings save error', e);
    }
  }, [settings]);

  // Center camera on card
  const centerOnCard = useCallback(
    (cardId: string) => {
      const pos = activePositions[cardId];
      if (!pos) return;
      const windowW = window.innerWidth - (settings.showOutliner ? 288 : 0);
      const windowH = window.innerHeight;
      const targetZoom = Math.max(zoom, 0.72);
      const targetPanX = windowW / 2 - (pos.x + NODE_WIDTH / 2) * targetZoom;
      const targetPanY = windowH / 2 - (pos.y + NODE_BASE_HEIGHT / 2) * targetZoom;
      setZoom(targetZoom);
      setPan({ x: Math.round(targetPanX), y: Math.round(targetPanY) });
      setSelectedCardId(cardId);
    },
    [activePositions, zoom, settings.showOutliner]
  );

  // Execute deferred focus after switching character
  useEffect(() => {
    if (pendingFocusCardRef.current) {
      const target = pendingFocusCardRef.current;
      pendingFocusCardRef.current = null;
      if (activeCharacter.cards[target]) {
        centerOnCard(target);
      }
    }
  }, [safeActiveCharacterId, activeCharacter.cards, centerOnCard]);

  const handleSelectCharacter = useCallback(
    (charId: string) => {
      if (!gameData.characters[charId]) return;
      setSelectedCardId(null);
      setActiveCharacterId(charId);
      if (!positionsByCharacter[charId]) {
        const ch = gameData.characters[charId];
        setPositionsByCharacter((prev) => ({
          ...prev,
          [charId]: computeAutoLayout(ch.cards || {}, ch.start || ''),
        }));
      }
      setPan({ x: 80, y: 160 });
      setZoom(0.72);
    },
    [gameData.characters, positionsByCharacter]
  );

  const handleSelectCharacterAndCard = useCallback(
    (charId: string, cardId?: string) => {
      if (!gameData.characters[charId]) return;
      if (charId === safeActiveCharacterId) {
        if (cardId && activeCharacter.cards[cardId]) {
          centerOnCard(cardId);
        }
        return;
      }
      pendingFocusCardRef.current = cardId || gameData.characters[charId].start || null;
      setActiveCharacterId(charId);
      if (!positionsByCharacter[charId]) {
        const ch = gameData.characters[charId];
        setPositionsByCharacter((prev) => ({
          ...prev,
          [charId]: computeAutoLayout(ch.cards || {}, ch.start || ''),
        }));
      }
    },
    [gameData.characters, safeActiveCharacterId, activeCharacter.cards, positionsByCharacter, centerOnCard]
  );

  const handleNextMatch = useCallback(() => {
    if (matchedList.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % matchedList.length;
    setCurrentMatchIndex(nextIdx);
    centerOnCard(matchedList[nextIdx]);
  }, [matchedList, currentMatchIndex, centerOnCard]);

  const handlePrevMatch = useCallback(() => {
    if (matchedList.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + matchedList.length) % matchedList.length;
    setCurrentMatchIndex(prevIdx);
    centerOnCard(matchedList[prevIdx]);
  }, [matchedList, currentMatchIndex, centerOnCard]);

  useEffect(() => {
    setCurrentMatchIndex(0);
    if (matchedList.length > 0 && isFilterActive) {
      centerOnCard(matchedList[0]);
    }
  }, [searchQuery, filterType]);

  // Auto Layout (active character)
  const handleAutoLayout = useCallback(() => {
    recordHistory();
    const newPos = computeAutoLayout(activeCharacter.cards || {}, activeCharacter.start || '');
    setPositionsByCharacter((prev) => ({
      ...prev,
      [safeActiveCharacterId]: newPos,
    }));
    setPan({ x: 80, y: 160 });
    setZoom(0.72);
  }, [activeCharacter.cards, activeCharacter.start, safeActiveCharacterId, recordHistory]);

  // Commit final position after drag end
  const handleCommitPosition = useCallback(
    (cardId: string, pos: NodePosition) => {
      recordHistory();
      setPositionsByCharacter((prev) => ({
        ...prev,
        [safeActiveCharacterId]: {
          ...(prev[safeActiveCharacterId] || activePositions),
          [cardId]: pos,
        },
      }));
    },
    [safeActiveCharacterId, activePositions, recordHistory]
  );

  const handleEditCard = useCallback((cardId: string) => {
    setEditingCardId(cardId);
    setIsEditorOpen(true);
  }, []);

  const handleSaveCard = useCallback(
    (oldId: string, newId: string, updatedCard: GameCard) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const newCards = { ...ch.cards };

        if (oldId !== newId) {
          delete newCards[oldId];
          newCards[newId] = updatedCard;

          Object.keys(newCards).forEach((cid) => {
            const c = { ...newCards[cid] };
            if (c.type === 'auto' && c.goto === oldId) c.goto = newId;
            if (c.type === 'single_button' && c.button?.goto === oldId) {
              c.button = { ...c.button, goto: newId };
            }
            if (c.type === 'two_button' && c.buttons) {
              c.buttons = {
                left: c.buttons.left?.goto === oldId ? { ...c.buttons.left, goto: newId } : c.buttons.left,
                right:
                  c.buttons.right?.goto === oldId ? { ...c.buttons.right, goto: newId } : c.buttons.right,
              };
            }
            newCards[cid] = c;
          });

          const newConditions = ch.conditions.map((cond) => ({
            ...cond,
            goto: cond.goto === oldId ? newId : cond.goto,
          }));

          return {
            ...prev,
            characters: {
              ...prev.characters,
              [safeActiveCharacterId]: {
                ...ch,
                start: ch.start === oldId ? newId : ch.start,
                cards: newCards,
                conditions: newConditions,
              },
            },
          };
        }

        newCards[oldId] = updatedCard;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: newCards,
            },
          },
        };
      });

      if (oldId !== newId) {
        setPositionsByCharacter((prev) => {
          const charPos = { ...(prev[safeActiveCharacterId] || {}) };
          charPos[newId] = charPos[oldId] || { x: 100, y: 100 };
          delete charPos[oldId];
          return { ...prev, [safeActiveCharacterId]: charPos };
        });
        setSelectedCardId(newId);
      }
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleDuplicateCard = useCallback(
    (cardId: string) => {
      const original = activeCharacter.cards[cardId];
      if (!original) return;
      recordHistory();

      let copyId = `${cardId}_copy`;
      let counter = 1;
      while (activeCharacter.cards[copyId]) {
        counter++;
        copyId = `${cardId}_copy${counter}`;
      }

      const duplicatedCard: GameCard = JSON.parse(JSON.stringify(original));
      duplicatedCard.title = `${original.title} (کپی)`;
      const origPos = activePositions[cardId] || { x: 100, y: 100 };

      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [copyId]: duplicatedCard },
            },
          },
        };
      });
      setPositionsByCharacter((prev) => ({
        ...prev,
        [safeActiveCharacterId]: {
          ...(prev[safeActiveCharacterId] || activePositions),
          [copyId]: { x: origPos.x + 60, y: origPos.y + 60 },
        },
      }));
      setSelectedCardId(copyId);
    },
    [activeCharacter.cards, activePositions, safeActiveCharacterId, recordHistory]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const newCards = { ...ch.cards };
        delete newCards[cardId];
        const remainingIds = Object.keys(newCards);
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              start: ch.start === cardId ? remainingIds[0] || '' : ch.start,
              cards: newCards,
            },
          },
        };
      });
      setPositionsByCharacter((prev) => {
        const charPos = { ...(prev[safeActiveCharacterId] || {}) };
        delete charPos[cardId];
        return { ...prev, [safeActiveCharacterId]: charPos };
      });
      if (selectedCardId === cardId) setSelectedCardId(null);
    },
    [selectedCardId, safeActiveCharacterId, recordHistory]
  );

  const handleSetAsStart = useCallback(
    (cardId: string) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: { ...ch, start: cardId },
          },
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  // Add card factory using v2.0.0 stats
  const createCardObject = useCallback(
    (type: CardType, counter: number): GameCard => {
      if (type === 'auto') {
        return {
          type: 'auto',
          title: `صحنه خودکار ${counter}`,
          text: 'متن روایت خودکار...',
          delay: 3,
          goto: '',
        };
      }
      if (type === 'two_button') {
        return {
          type: 'two_button',
          title: `تصمیم‌گیری ${counter}`,
          text: 'متن رویداد و دوراهی داستان...',
          buttons: {
            left: {
              label: 'انتخاب اول',
              color: 'red',
              goto: '',
              effects: { popularity: '+1', power: '+1', security: '-1', wealth: '+0' },
            },
            right: {
              label: 'انتخاب دوم',
              color: 'green',
              goto: '',
              effects: { popularity: '+0', power: '-1', security: '+1', wealth: '+1' },
            },
          },
        };
      }
      if (type === 'no_button') {
        return {
          type: 'no_button',
          title: `پایان ${counter}`,
          text: 'متن پایان‌بندی داستان...',
        };
      }
      return {
        type: 'single_button',
        title: `کارت جدید ${counter}`,
        text: 'متن داستان و رویداد سناریو را اینجا بنویسید...',
        button: {
          label: 'ادامه',
          color: 'green',
          goto: '',
          effects: { popularity: '+1', power: '+0', security: '+0', wealth: '+0' },
        },
      };
    },
    []
  );

  const handleAddCardAt = useCallback(
    (type: CardType, pos: NodePosition) => {
      recordHistory();
      let counter = 1;
      const prefix =
        type === 'no_button' ? `ending_${safeActiveCharacterId}_` : `${safeActiveCharacterId}_card_`;
      let newId = `${prefix}${counter}`;
      while (activeCharacter.cards[newId]) {
        counter++;
        newId = `${prefix}${counter}`;
      }

      const newCard = createCardObject(type, counter);
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [newId]: newCard },
            },
          },
        };
      });
      setPositionsByCharacter((prev) => ({
        ...prev,
        [safeActiveCharacterId]: {
          ...(prev[safeActiveCharacterId] || activePositions),
          [newId]: pos,
        },
      }));
      setSelectedCardId(newId);
      setEditingCardId(newId);
      setIsEditorOpen(true);
    },
    [activeCharacter.cards, activePositions, safeActiveCharacterId, recordHistory, createCardObject]
  );

  const handleAddNewCard = useCallback(() => {
    const newX = Math.round((-pan.x + window.innerWidth / 2) / zoom - NODE_WIDTH / 2);
    const newY = Math.round((-pan.y + window.innerHeight / 2) / zoom - NODE_BASE_HEIGHT / 2);
    handleAddCardAt('single_button', { x: newX, y: newY });
  }, [pan.x, pan.y, zoom, handleAddCardAt]);

  // Connect cards
  const handleConnectCards = useCallback(
    (sourceCardId: string, slot: 'auto' | 'single' | 'left' | 'right', targetCardId: string) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const sourceCard = ch.cards[sourceCardId];
        if (!sourceCard) return prev;
        const updated = JSON.parse(JSON.stringify(sourceCard)) as GameCard;
        if (slot === 'auto') updated.goto = targetCardId;
        else if (slot === 'single' && updated.button) updated.button.goto = targetCardId;
        else if (slot === 'left' && updated.buttons?.left) updated.buttons.left.goto = targetCardId;
        else if (slot === 'right' && updated.buttons?.right)
          updated.buttons.right.goto = targetCardId;

        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [sourceCardId]: updated },
            },
          },
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleDisconnectEdge = useCallback(
    (edgeId: string) => {
      const parts = edgeId.split('-');
      if (parts.length < 3) return;
      const sourceCardId = parts[0];
      const slot = parts[1] as 'auto' | 'single' | 'left' | 'right';
      recordHistory();

      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const sourceCard = ch.cards[sourceCardId];
        if (!sourceCard) return prev;
        const updated = JSON.parse(JSON.stringify(sourceCard)) as GameCard;
        if (slot === 'auto') updated.goto = '';
        else if (slot === 'single' && updated.button) updated.button.goto = '';
        else if (slot === 'left' && updated.buttons?.left) updated.buttons.left.goto = '';
        else if (slot === 'right' && updated.buttons?.right) updated.buttons.right.goto = '';
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [sourceCardId]: updated },
            },
          },
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleDisconnectAllFromCard = useCallback(
    (cardId: string) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const card = ch.cards[cardId];
        if (!card) return prev;
        const updated = JSON.parse(JSON.stringify(card)) as GameCard;
        if (updated.type === 'auto') updated.goto = '';
        if (updated.button) updated.button.goto = '';
        if (updated.buttons?.left) updated.buttons.left.goto = '';
        if (updated.buttons?.right) updated.buttons.right.goto = '';
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [cardId]: updated },
            },
          },
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  // Create & auto-link next card from Inspector
  const handleCreateLinkedCard = useCallback(
    (sourceCardId: string, slot: 'auto' | 'single' | 'left' | 'right') => {
      recordHistory();
      let counter = 1;
      let newId = `${safeActiveCharacterId}_next_${counter}`;
      while (activeCharacter.cards[newId]) {
        counter++;
        newId = `${safeActiveCharacterId}_next_${counter}`;
      }
      const srcPos = activePositions[sourceCardId] || { x: 100, y: 100 };
      const yShift = slot === 'right' ? 180 : slot === 'left' ? -120 : 0;
      const newCard = createCardObject('single_button', counter);

      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        const src = ch.cards[sourceCardId];
        if (!src) return prev;
        const updatedSrc = JSON.parse(JSON.stringify(src)) as GameCard;
        if (slot === 'auto') updatedSrc.goto = newId;
        else if (slot === 'single' && updatedSrc.button) updatedSrc.button.goto = newId;
        else if (slot === 'left' && updatedSrc.buttons?.left) updatedSrc.buttons.left.goto = newId;
        else if (slot === 'right' && updatedSrc.buttons?.right) updatedSrc.buttons.right.goto = newId;

        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: {
                ...ch.cards,
                [sourceCardId]: updatedSrc,
                [newId]: newCard,
              },
            },
          },
        };
      });

      setPositionsByCharacter((prev) => ({
        ...prev,
        [safeActiveCharacterId]: {
          ...(prev[safeActiveCharacterId] || activePositions),
          [newId]: { x: srcPos.x + 480, y: srcPos.y + yShift },
        },
      }));
      setSelectedCardId(newId);
    },
    [activeCharacter.cards, activePositions, safeActiveCharacterId, recordHistory, createCardObject]
  );

  const handleCreateMissingCard = useCallback(
    (missingId: string) => {
      if (!missingId || activeCharacter.cards[missingId]) return;
      recordHistory();
      const newCard = createCardObject(
        missingId.startsWith('ending_') ? 'no_button' : 'single_button',
        Object.keys(activeCharacter.cards).length + 1
      );
      newCard.title = missingId;
      const newX = Math.round((-pan.x + window.innerWidth / 2) / zoom - NODE_WIDTH / 2);
      const newY = Math.round((-pan.y + window.innerHeight / 2) / zoom - NODE_BASE_HEIGHT / 2);

      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              cards: { ...ch.cards, [missingId]: newCard },
            },
          },
        };
      });
      setPositionsByCharacter((prev) => ({
        ...prev,
        [safeActiveCharacterId]: {
          ...(prev[safeActiveCharacterId] || activePositions),
          [missingId]: { x: newX, y: newY },
        },
      }));
      setSelectedCardId(missingId);
    },
    [activeCharacter.cards, activePositions, safeActiveCharacterId, pan.x, pan.y, zoom, recordHistory, createCardObject]
  );

  // Character Manager Handlers
  const handleAddCharacter = useCallback(
    (charId: string, name: string) => {
      if (gameData.characters[charId]) return;
      recordHistory();
      const starterCards: Record<string, GameCard> = {
        intro: {
          type: 'auto',
          title: `شروع بازی ${name}`,
          text: `روایت ${name} آغاز می‌شود...`,
          delay: 3,
          goto: `${charId}_card_1`,
        },
        [`${charId}_card_1`]: {
          type: 'two_button',
          title: `تصمیم اول ${name}`,
          text: 'اولین تصمیم سرنوشت‌ساز خود را بگیرید.',
          buttons: {
            left: {
              label: 'انتخاب اول',
              color: 'red',
              effects: { popularity: '+1', power: '+1', security: '-1', wealth: '+0' },
              goto: 'intro',
            },
            right: {
              label: 'انتخاب دوم',
              color: 'green',
              effects: { popularity: '+0', power: '-1', security: '+1', wealth: '+1' },
              goto: 'intro',
            },
          },
        },
      };
      const newChar: GameCharacter = {
        name,
        start: 'intro',
        cards: starterCards,
        conditions: [],
      };
      const layout = computeAutoLayout(starterCards, 'intro');
      setGameData((prev) => ({
        ...prev,
        characters: {
          ...prev.characters,
          [charId]: newChar,
        },
      }));
      setPositionsByCharacter((prev) => ({
        ...prev,
        [charId]: layout,
      }));
      setActiveCharacterId(charId);
      setSelectedCardId('intro');
      setPan({ x: 80, y: 160 });
      setZoom(0.72);
    },
    [gameData.characters, recordHistory]
  );

  const handleUpdateCharacter = useCallback(
    (oldId: string, newId: string, name: string, start: string) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[oldId];
        if (!ch) return prev;
        const updatedChar: GameCharacter = {
          ...ch,
          name,
          start,
        };
        if (oldId === newId) {
          return {
            ...prev,
            characters: { ...prev.characters, [oldId]: updatedChar },
          };
        }
        const nextChars: Record<string, GameCharacter> = {};
        for (const [k, v] of Object.entries(prev.characters)) {
          if (k === oldId) {
            nextChars[newId] = updatedChar;
          } else {
            nextChars[k] = v;
          }
        }
        return { ...prev, characters: nextChars };
      });

      if (oldId !== newId) {
        setPositionsByCharacter((prev) => {
          const next = { ...prev };
          next[newId] = prev[oldId] || {};
          delete next[oldId];
          return next;
        });
        if (safeActiveCharacterId === oldId) {
          setActiveCharacterId(newId);
        }
      }
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleDuplicateCharacter = useCallback(
    (charId: string) => {
      const source = gameData.characters[charId];
      if (!source) return;
      recordHistory();
      let copyId = `${charId}_copy`;
      let idx = 1;
      while (gameData.characters[copyId]) {
        idx++;
        copyId = `${charId}_copy${idx}`;
      }
      const cloned: GameCharacter = JSON.parse(JSON.stringify(source));
      cloned.name = `${source.name} (کپی)`;
      const clonedPos = JSON.parse(
        JSON.stringify(
          positionsByCharacter[charId] || computeAutoLayout(source.cards || {}, source.start || '')
        )
      );
      setGameData((prev) => ({
        ...prev,
        characters: { ...prev.characters, [copyId]: cloned },
      }));
      setPositionsByCharacter((prev) => ({
        ...prev,
        [copyId]: clonedPos,
      }));
      setActiveCharacterId(copyId);
    },
    [gameData.characters, positionsByCharacter, recordHistory]
  );

  const handleDeleteCharacter = useCallback(
    (charId: string) => {
      const keys = Object.keys(gameData.characters);
      if (keys.length <= 1 || !gameData.characters[charId]) return;
      recordHistory();
      const remaining = keys.filter((k) => k !== charId);
      setGameData((prev) => {
        const nextChars = { ...prev.characters };
        delete nextChars[charId];
        return { ...prev, characters: nextChars };
      });
      setPositionsByCharacter((prev) => {
        const nextPos = { ...prev };
        delete nextPos[charId];
        return nextPos;
      });
      if (safeActiveCharacterId === charId) {
        setActiveCharacterId(remaining[0]);
        setSelectedCardId(null);
      }
    },
    [gameData.characters, safeActiveCharacterId, recordHistory]
  );

  const handleSaveConditions = useCallback(
    (newConditions: GameCondition[]) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        if (!ch) return prev;
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [safeActiveCharacterId]: {
              ...ch,
              conditions: newConditions,
            },
          },
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleSaveAssetsAndMenu = useCallback(
    (assets: GameAssets, menu: GameMenu) => {
      recordHistory();
      setGameData((prev) => ({ ...prev, assets, menu }));
    },
    [recordHistory]
  );

  const handleSaveProjectMeta = useCallback(
    (meta: { game_version: string; json_version: string; menuTitle: string; start: string }) => {
      recordHistory();
      setGameData((prev) => {
        const ch = prev.characters[safeActiveCharacterId];
        return {
          ...prev,
          game_version: meta.game_version,
          json_version: meta.json_version,
          menu: {
            ...prev.menu,
            title: meta.menuTitle,
          },
          characters: ch
            ? {
                ...prev.characters,
                [safeActiveCharacterId]: {
                  ...ch,
                  start: meta.start,
                },
              }
            : prev.characters,
        };
      });
    },
    [safeActiveCharacterId, recordHistory]
  );

  const handleUpdateSettings = useCallback((partial: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleToggleSetting = useCallback((key: keyof EditorSettings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleExportBundle = useCallback(() => {
    const bundle: ProjectBundle = {
      tgsge_bundle: true,
      saved_at: new Date().toISOString(),
      gameData,
      activeCharacterId: safeActiveCharacterId,
      characterPositions: positionsByCharacter,
      viewport: { pan, zoom },
      settings,
    };
    downloadJsonFile(
      JSON.stringify(bundle, null, 2),
      `TGSGE_project_v${gameData.game_version}.tgsge.json`
    );
  }, [gameData, safeActiveCharacterId, positionsByCharacter, pan, zoom, settings]);

  const handleResetDefaultProject = useCallback(() => {
    recordHistory();
    setGameData(DEFAULT_GAME_DATA);
    const defaultPositions = buildInitialCharacterPositions(DEFAULT_GAME_DATA, null);
    setPositionsByCharacter(defaultPositions);
    const firstChar = Object.keys(DEFAULT_GAME_DATA.characters)[0] || 'trump';
    setActiveCharacterId(firstChar);
    setPan({ x: 80, y: 160 });
    setZoom(0.72);
    setSelectedCardId(DEFAULT_GAME_DATA.characters[firstChar]?.start || null);
  }, [recordHistory]);

  const handleLoadImportedData = useCallback((newData: GameData, bundle?: ProjectBundle) => {
    setPast([]);
    setFuture([]);
    setGameData(newData);
    const charKeys = Object.keys(newData.characters || {});
    const targetCharId =
      bundle?.activeCharacterId && newData.characters[bundle.activeCharacterId]
        ? bundle.activeCharacterId
        : charKeys[0] || '';

    setActiveCharacterId(targetCharId);

    if (bundle?.characterPositions) {
      setPositionsByCharacter(buildInitialCharacterPositions(newData, bundle.characterPositions));
    } else if (bundle?.positions && targetCharId) {
      setPositionsByCharacter(
        buildInitialCharacterPositions(newData, { [targetCharId]: bundle.positions })
      );
    } else {
      setPositionsByCharacter(buildInitialCharacterPositions(newData, null));
    }

    if (bundle?.viewport) {
      setPan(bundle.viewport.pan);
      setZoom(bundle.viewport.zoom);
    } else {
      setPan({ x: 80, y: 160 });
      setZoom(0.72);
    }
    if (bundle?.settings) {
      setSettings((prev) => ({ ...prev, ...bundle.settings }));
    }
    const startCard = newData.characters[targetCharId]?.start;
    setSelectedCardId(startCard || Object.keys(newData.characters[targetCharId]?.cards || {})[0] || null);
  }, []);

  const handleTestFromCard = useCallback((cardId: string) => {
    setSimulatorStartId(cardId);
    setIsSimulatorOpen(true);
  }, []);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#eef2f6] dark:bg-[#1a1a1a] text-slate-900 dark:text-[#e5e7eb] overflow-hidden select-none">
      {/* Top Header Toolbar + Character Switcher */}
      <Header
        gameData={gameData}
        activeCharacterId={safeActiveCharacterId}
        activeCharacter={activeCharacter}
        validation={validation}
        settings={settings}
        autoSaveStatus={autoSaveStatus}
        lastSavedTime={lastSavedTime}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filterType={filterType}
        onFilterChange={setFilterType}
        matchCount={matchedList.length}
        currentMatchIndex={currentMatchIndex}
        onNextMatch={handleNextMatch}
        onPrevMatch={handlePrevMatch}
        onSelectCharacter={handleSelectCharacter}
        onOpenCharacterManager={() => setIsCharactersOpen(true)}
        onOpenImport={() => setIsImportOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenSimulator={() => {
          setSimulatorStartId(undefined);
          setIsSimulatorOpen(true);
        }}
        onOpenConditions={() => setIsConditionsOpen(true)}
        onOpenAssets={() => setIsAssetsOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onToggleOutliner={() => handleToggleSetting('showOutliner')}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onAddNewCard={handleAddNewCard}
        onAutoLayout={handleAutoLayout}
      />

      {/* Main Workspace: Graph Canvas + Optional Outliner Drawer */}
      <main className="flex-1 flex relative overflow-hidden">
        <div className="flex-1 relative overflow-hidden">
          <GraphCanvas
            cards={activeCharacter.cards || {}}
            startCardId={activeCharacter.start || ''}
            positions={activePositions}
            edges={edges}
            settings={settings}
            selectedCardId={selectedCardId}
            matchedCardIds={matchedCardIds}
            isFilterActive={isFilterActive}
            onSelectCard={setSelectedCardId}
            onCommitPosition={handleCommitPosition}
            onEditCard={handleEditCard}
            onDuplicateCard={handleDuplicateCard}
            onDeleteCard={handleDeleteCard}
            onSetAsStart={handleSetAsStart}
            onTestFromCard={handleTestFromCard}
            onAddCardAt={handleAddCardAt}
            onConnectCards={handleConnectCards}
            onDisconnectEdge={handleDisconnectEdge}
            onDisconnectAllFromCard={handleDisconnectAllFromCard}
            onAutoLayout={handleAutoLayout}
            onToggleSetting={handleToggleSetting}
            zoom={zoom}
            pan={pan}
            onPanChange={setPan}
            onZoomChange={setZoom}
          />
        </div>

        <OutlinerSidebar
          isOpen={settings.showOutliner}
          cards={activeCharacter.cards || {}}
          startCardId={activeCharacter.start || ''}
          characterName={activeCharacter.name}
          characters={gameData.characters}
          activeCharacterId={safeActiveCharacterId}
          edges={edges}
          validation={validation}
          selectedCardId={selectedCardId}
          onClose={() => handleUpdateSettings({ showOutliner: false })}
          onFocusCard={centerOnCard}
          onSelectCharacterAndCard={handleSelectCharacterAndCard}
          onEditCard={handleEditCard}
          onTestFromCard={handleTestFromCard}
          onCreateLinkedCard={handleCreateLinkedCard}
          onCreateMissingCard={handleCreateMissingCard}
        />
      </main>

      {/* MODALS */}
      {isEditorOpen && editingCardId && (
        <CardEditorModal
          cardId={editingCardId}
          characterName={activeCharacter.name}
          isOpen={isEditorOpen}
          cards={activeCharacter.cards || {}}
          assets={gameData.assets}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingCardId(null);
          }}
          onSave={handleSaveCard}
          onDelete={handleDeleteCard}
        />
      )}

      {isConditionsOpen && (
        <ConditionsEditorModal
          isOpen={isConditionsOpen}
          characterName={activeCharacter.name}
          conditions={activeCharacter.conditions || []}
          cards={activeCharacter.cards || {}}
          onClose={() => setIsConditionsOpen(false)}
          onSaveConditions={handleSaveConditions}
        />
      )}

      {isAssetsOpen && (
        <AssetsManagerModal
          isOpen={isAssetsOpen}
          gameData={gameData}
          onClose={() => setIsAssetsOpen(false)}
          onSaveAssetsAndMenu={handleSaveAssetsAndMenu}
        />
      )}

      {isCharactersOpen && (
        <CharacterManagerModal
          isOpen={isCharactersOpen}
          gameData={gameData}
          activeCharacterId={safeActiveCharacterId}
          onClose={() => setIsCharactersOpen(false)}
          onSelectCharacter={handleSelectCharacter}
          onAddCharacter={handleAddCharacter}
          onUpdateCharacter={handleUpdateCharacter}
          onDuplicateCharacter={handleDuplicateCharacter}
          onDeleteCharacter={handleDeleteCharacter}
        />
      )}

      {isSettingsOpen && (
        <SettingsModal
          isOpen={isSettingsOpen}
          gameData={gameData}
          activeCharacterId={safeActiveCharacterId}
          activeCharacter={activeCharacter}
          settings={settings}
          onClose={() => setIsSettingsOpen(false)}
          onSaveProjectMeta={handleSaveProjectMeta}
          onUpdateSettings={handleUpdateSettings}
          onExportBundle={handleExportBundle}
          onResetDefaultProject={handleResetDefaultProject}
        />
      )}

      {isImportOpen && (
        <ImportModal
          isOpen={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          onLoadData={handleLoadImportedData}
        />
      )}

      {isExportOpen && (
        <ExportModal
          isOpen={isExportOpen}
          gameData={gameData}
          activeCharacterId={safeActiveCharacterId}
          characterPositions={positionsByCharacter}
          viewport={{ pan, zoom }}
          settings={settings}
          onClose={() => setIsExportOpen(false)}
        />
      )}

      {isSimulatorOpen && (
        <GameSimulatorModal
          isOpen={isSimulatorOpen}
          gameData={gameData}
          activeCharacterId={safeActiveCharacterId}
          initialCardId={simulatorStartId}
          onClose={() => setIsSimulatorOpen(false)}
          onJumpToGraphNode={handleSelectCharacterAndCard}
        />
      )}
    </div>
  );
}
