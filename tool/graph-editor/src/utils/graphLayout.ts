import { GameCard, GraphEdge, NodePosition } from '../types';

export const NODE_WIDTH = 340;
export const NODE_BASE_HEIGHT = 280;
export const INPUT_PORT_Y = 38;
export const GRID_SIZE = 24;

export function snapToGridValue(val: number, gridSize: number = GRID_SIZE): number {
  return Math.round(val / gridSize) * gridSize;
}

export function computeGraphBounds(positions: Record<string, NodePosition>): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  const entries = Object.values(positions);
  if (entries.length === 0) {
    return { minX: 0, minY: 0, maxX: NODE_WIDTH, maxY: NODE_BASE_HEIGHT, width: NODE_WIDTH, height: NODE_BASE_HEIGHT };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pos of entries) {
    if (pos.x < minX) minX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.x + NODE_WIDTH > maxX) maxX = pos.x + NODE_WIDTH;
    if (pos.y + NODE_BASE_HEIGHT > maxY) maxY = pos.y + NODE_BASE_HEIGHT;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Calculates the exact pixel Y-coordinate of an output port on a CardNode
 * Ensures wire start points and socket graphics match down to the pixel.
 */
export function getNodePortY(
  card: GameCard | undefined,
  slot: 'auto' | 'single' | 'left' | 'right'
): number {
  if (!card) return 160;

  // Header height: 44px
  // Content padding: 12px
  // Story text box: fixed standard height 64px
  // Media asset chips (if present): 26px
  // Button box title (if present): 18px
  const hasMedia = Boolean(card.image || card.music);
  const hasBoxTitle = Boolean(card.button_box_title);

  const baseTop =
    44 + // Header
    12 + // Padding top
    64 + // Story text height
    (hasMedia ? 28 : 0) +
    (hasBoxTitle ? 20 : 0) +
    14; // spacing before action area

  if (slot === 'auto') {
    return baseTop + 18;
  }
  if (slot === 'single') {
    return baseTop + 24;
  }
  if (slot === 'left') {
    return baseTop + 22;
  }
  if (slot === 'right') {
    // Left button height (~48px) + gap (8px) + right button center (22px)
    return baseTop + 78;
  }

  return 160;
}

/**
 * Calculates a smooth, professional cubic bezier wire path between two points
 * Handles forward flow as well as backward/loopback routing without cutting through nodes.
 */
export function calculateCurvedWire(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;

  // 1. Normal forward flow (Target is to the right of Source)
  if (dx >= 40) {
    const curvature = Math.min(Math.max(dx * 0.45, 60), 220);
    const cx1 = x1 + curvature;
    const cy1 = y1;
    const cx2 = x2 - curvature;
    const cy2 = y2;
    return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  }

  // 2. Short forward or same column (-40 <= dx < 40)
  if (dx >= -40) {
    const loopOffset = 90;
    const cx1 = x1 + loopOffset;
    const cy1 = y1;
    const cx2 = x2 - loopOffset;
    const cy2 = y2;
    return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  }

  // 3. Backward or long return flow (dx < -40, e.g. endings or loops returning to earlier story cards)
  // Route gracefully underneath all cards so the wire NEVER cuts through cards in between!
  const dropY = Math.max(y1, y2) + 140;
  const rightOffset = 70;
  const leftOffset = 70;
  return `M ${x1} ${y1} C ${x1 + rightOffset} ${y1}, ${x1 + rightOffset} ${dropY}, ${(x1 + x2) / 2} ${dropY} S ${x2 - leftOffset} ${y2}, ${x2} ${y2}`;
}

/**
 * Automatically calculates clean, professional, separated positions for all cards
 * Uses a Topological DAG Layering algorithm so nodes flow cleanly from left to right.
 */
export function computeAutoLayout(
  cards: Record<string, GameCard>,
  startCardId: string
): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {};
  const cardIds = Object.keys(cards);
  if (cardIds.length === 0) return positions;

  const actualStart = cards[startCardId] ? startCardId : cardIds[0];

  // 1. Build forward graph adjacency and track incoming choices
  const adj: Record<string, string[]> = {};
  const incoming: Record<string, string[]> = {};
  cardIds.forEach((id) => {
    adj[id] = [];
    incoming[id] = [];
  });

  cardIds.forEach((id) => {
    const card = cards[id];
    const targets: string[] = [];

    if (card.type === 'auto' && card.goto) {
      targets.push(card.goto);
    } else if (card.type === 'single_button' && card.button?.goto) {
      targets.push(card.button.goto);
    } else if (card.type === 'two_button' && card.buttons) {
      if (card.buttons.left?.goto) targets.push(card.buttons.left.goto);
      if (card.buttons.right?.goto) targets.push(card.buttons.right.goto);
    }

    targets.forEach((t) => {
      // Exclude loopback from endings to start from forward progression
      const isEndingLoopToStart = id.startsWith('ending_') && t === actualStart;
      if (cards[t] && !isEndingLoopToStart) {
        adj[id].push(t);
        incoming[t].push(id);
      }
    });
  });

  // 2. Compute Longest Path Topological Layers from actualStart
  const layerMap: Record<string, number> = {};
  layerMap[actualStart] = 0;

  for (let iter = 0; iter < cardIds.length; iter++) {
    let changed = false;
    for (const [u, nextList] of Object.entries(adj)) {
      if (layerMap[u] !== undefined) {
        for (const v of nextList) {
          // Do not push ending cards into intermediate story layers
          if (!v.startsWith('ending_')) {
            const nextL = layerMap[u] + 1;
            if (layerMap[v] === undefined || layerMap[v] < nextL) {
              layerMap[v] = nextL;
              changed = true;
            }
          }
        }
      }
    }
    if (!changed) break;
  }

  // 3. Find max layer reached in main storyline
  let maxStoryLayer = 0;
  for (const [id, l] of Object.entries(layerMap)) {
    if (l > maxStoryLayer && !id.startsWith('ending_')) {
      maxStoryLayer = l;
    }
  }

  // 4. Place all ending cards neatly together on the rightmost column
  cardIds.forEach((id) => {
    if (id.startsWith('ending_')) {
      layerMap[id] = maxStoryLayer + 1;
    }
  });

  // 5. Detect and isolate orphan / unreached cards
  const orphanIds: string[] = [];
  cardIds.forEach((id) => {
    if (layerMap[id] === undefined) {
      orphanIds.push(id);
    }
  });

  // 6. Group reached cards by layer
  const layers: Record<number, string[]> = {};
  cardIds.forEach((id) => {
    if (layerMap[id] !== undefined) {
      const l = layerMap[id];
      if (!layers[l]) layers[l] = [];
      layers[l].push(id);
    }
  });

  const X_SPACING = 480;
  const Y_SPACING = 340;
  const BASE_Y = 160;

  const sortedLayers = Object.keys(layers)
    .map(Number)
    .sort((a, b) => a - b);

  sortedLayers.forEach((l) => {
    const ids = layers[l];

    // Sort cards in column to prevent crossing wires:
    // Left choice on top, right choice below
    ids.sort((a, b) => {
      const parentA = incoming[a]?.[0];
      const parentB = incoming[b]?.[0];
      if (parentA && parentA === parentB) {
        const pCard = cards[parentA];
        if (pCard?.buttons?.left?.goto === a) return -1;
        if (pCard?.buttons?.right?.goto === a) return 1;
      }
      return a.localeCompare(b);
    });

    const startY = BASE_Y + (ids.length === 1 ? 80 : 0);

    ids.forEach((id, rowIdx) => {
      positions[id] = {
        x: 80 + l * X_SPACING,
        y: startY + rowIdx * Y_SPACING,
      };
    });
  });

  // 7. Place orphan cards in a neat separate section below the main story
  if (orphanIds.length > 0) {
    const ORPHAN_BASE_Y = 2000;
    const ORPHAN_COLUMNS = 4;
    orphanIds.forEach((id, idx) => {
      const col = idx % ORPHAN_COLUMNS;
      const row = Math.floor(idx / ORPHAN_COLUMNS);
      positions[id] = {
        x: 80 + col * X_SPACING,
        y: ORPHAN_BASE_Y + row * Y_SPACING,
      };
    });
  }

  return positions;
}

/**
 * Extracts all connecting edges (gotos) from card data
 * Only emits edges if target exists in cards dictionary
 */
export function extractEdges(cards: Record<string, GameCard>): GraphEdge[] {
  const edges: GraphEdge[] = [];

  Object.entries(cards).forEach(([sourceId, card]) => {
    if (card.type === 'auto' && card.goto && cards[card.goto]) {
      edges.push({
        id: `${sourceId}-auto-${card.goto}`,
        sourceCardId: sourceId,
        sourceSlot: 'auto',
        targetCardId: card.goto,
        label: `انتقال خودکار (${card.delay || 2}s)`,
        color: '#38bdf8', // Sky
      });
    } else if (card.type === 'single_button' && card.button?.goto && cards[card.button.goto]) {
      const color =
        card.button.color === 'red'
          ? '#ef4444'
          : card.button.color === 'green'
          ? '#22c55e'
          : '#f59e0b';
      edges.push({
        id: `${sourceId}-single-${card.button.goto}`,
        sourceCardId: sourceId,
        sourceSlot: 'single',
        targetCardId: card.button.goto,
        label: card.button.label || 'انتخاب',
        buttonColor: card.button.color,
        color,
      });
    } else if (card.type === 'two_button' && card.buttons) {
      if (card.buttons.left?.goto && cards[card.buttons.left.goto]) {
        const color =
          card.buttons.left.color === 'red'
            ? '#ef4444'
            : card.buttons.left.color === 'green'
            ? '#22c55e'
            : '#f59e0b';
        edges.push({
          id: `${sourceId}-left-${card.buttons.left.goto}`,
          sourceCardId: sourceId,
          sourceSlot: 'left',
          targetCardId: card.buttons.left.goto,
          label: `دکمه چپ: ${card.buttons.left.label || ''}`,
          buttonColor: card.buttons.left.color,
          color,
        });
      }
      if (card.buttons.right?.goto && cards[card.buttons.right.goto]) {
        const color =
          card.buttons.right.color === 'red'
            ? '#ef4444'
            : card.buttons.right.color === 'green'
            ? '#22c55e'
            : '#f59e0b';
        edges.push({
          id: `${sourceId}-right-${card.buttons.right.goto}`,
          sourceCardId: sourceId,
          sourceSlot: 'right',
          targetCardId: card.buttons.right.goto,
          label: `دکمه راست: ${card.buttons.right.label || ''}`,
          buttonColor: card.buttons.right.color,
          color,
        });
      }
    }
  });

  return edges;
}
