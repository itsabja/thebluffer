export type CardType = 'auto' | 'single_button' | 'two_button' | 'no_button';
export type ButtonColor = 'red' | 'green' | 'brown' | string;
export type StatKey = 'popularity' | 'power' | 'security' | 'wealth' | string;
export type ComparisonOp = '<=' | '>=' | '<' | '>' | '==' | '!=';
export type ConditionOp = 'and' | 'or';
export type ThemeMode = 'dark' | 'light';

export interface EditorSettings {
  theme: ThemeMode;
  showGrid: boolean;
  snapToGrid: boolean;
  gridOpacity: 'subtle' | 'normal';
  showMinimap: boolean;
  showOutliner: boolean;
  showLegend: boolean;
  autoSaveIntervalMs: number;
}

export interface CardButton {
  label: string;
  color: ButtonColor;
  effects: Record<string, string | number>;
  goto: string;
}

export interface TwoButtons {
  left?: CardButton;
  right?: CardButton;
}

export interface GameCard {
  type: CardType;
  title: string;
  text: string;
  image?: string;
  music?: string;
  delay?: number;
  goto?: string;
  button_box_title?: string;
  button?: CardButton;
  buttons?: TwoButtons;
}

export interface ConditionRule {
  stat: StatKey;
  cmp: ComparisonOp;
  value: number;
}

export interface GameCondition {
  when: {
    op: ConditionOp;
    rules: ConditionRule[];
  };
  goto: string;
}

export interface GameMenu {
  title: string;
  start: boolean;
  music: string;
  text: string;
}

export interface GameAssets {
  images: Record<string, string>;
  music: Record<string, string>;
}

export interface GameCharacter {
  name: string;
  start: string;
  cards: Record<string, GameCard>;
  conditions: GameCondition[];
}

export interface GameData {
  json_version: string;
  game_version: string;
  menu: GameMenu;
  assets: GameAssets;
  characters: Record<string, GameCharacter>;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface ProjectBundle {
  tgsge_bundle: true;
  saved_at: string;
  gameData: GameData;
  activeCharacterId?: string;
  characterPositions?: Record<string, Record<string, NodePosition>>;
  positions?: Record<string, NodePosition>;
  viewport?: {
    pan: { x: number; y: number };
    zoom: number;
  };
  settings?: Partial<EditorSettings>;
}

export interface GraphEdge {
  id: string;
  sourceCardId: string;
  sourceSlot: 'auto' | 'single' | 'left' | 'right';
  targetCardId: string;
  label?: string;
  color?: string;
  buttonColor?: string;
}

export interface ValidationIssue {
  id: string;
  type: 'error' | 'warning' | 'info';
  category: 'schema' | 'cards' | 'goto' | 'assets' | 'conditions';
  characterId?: string;
  cardId?: string;
  title: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errorsCount: number;
  warningsCount: number;
  issues: ValidationIssue[];
}
