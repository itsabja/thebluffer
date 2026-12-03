import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { CardType, EditorSettings, GameCard, GraphEdge, NodePosition } from '../types';
import { CardNode } from './CardNode';
import {
  calculateCurvedWire,
  computeGraphBounds,
  getNodePortY,
  GRID_SIZE,
  INPUT_PORT_Y,
  NODE_BASE_HEIGHT,
  NODE_WIDTH,
  snapToGridValue,
} from '../utils/graphLayout';
import {
  Navigation,
  Maximize2,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
  Plus,
  Edit3,
  Copy,
  Trash2,
  Flag,
  Play,
  Crosshair,
  Grid,
  Layers,
  Map as MapIcon,
} from 'lucide-react';

interface GraphCanvasProps {
  cards: Record<string, GameCard>;
  startCardId: string;
  positions: Record<string, NodePosition>;
  edges: GraphEdge[];
  settings: EditorSettings;
  selectedCardId: string | null;
  matchedCardIds: Set<string>;
  isFilterActive: boolean;
  onSelectCard: (cardId: string | null) => void;
  onCommitPosition: (cardId: string, pos: NodePosition) => void;
  onEditCard: (cardId: string) => void;
  onDuplicateCard: (cardId: string) => void;
  onDeleteCard: (cardId: string) => void;
  onSetAsStart: (cardId: string) => void;
  onTestFromCard: (cardId: string) => void;
  onAddCardAt: (type: CardType, pos: NodePosition) => void;
  onConnectCards: (
    sourceCardId: string,
    slot: 'auto' | 'single' | 'left' | 'right',
    targetCardId: string
  ) => void;
  onDisconnectEdge: (edgeId: string) => void;
  onDisconnectAllFromCard: (cardId: string) => void;
  onAutoLayout: () => void;
  onToggleSetting: (key: keyof EditorSettings) => void;
  zoom: number;
  pan: { x: number; y: number };
  onPanChange: (pan: { x: number; y: number }) => void;
  onZoomChange: (zoom: number) => void;
}

type ContextMenuState =
  | { type: 'canvas'; x: number; y: number; canvasPos: NodePosition }
  | { type: 'node'; x: number; y: number; cardId: string }
  | null;

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
  cards,
  startCardId,
  positions,
  edges,
  settings,
  selectedCardId,
  matchedCardIds,
  isFilterActive,
  onSelectCard,
  onCommitPosition,
  onEditCard,
  onDuplicateCard,
  onDeleteCard,
  onSetAsStart,
  onTestFromCard,
  onAddCardAt,
  onConnectCards,
  onDisconnectEdge,
  onDisconnectAllFromCard,
  onAutoLayout,
  onToggleSetting,
  zoom,
  pan,
  onPanChange,
  onZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const zoomLabelRef = useRef<HTMLSpanElement>(null);
  const minimapViewportRef = useRef<HTMLDivElement>(null);

  // Direct DOM refs for zero-React-rerender dragging & wiring
  const nodeDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const edgeHitPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const edgeVisiblePathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const tempWirePathRef = useRef<SVGPathElement | null>(null);
  const tempWireDotRef = useRef<SVGCircleElement | null>(null);

  // Authoritative live mutable refs to avoid React state thrashing on 120fps motion
  const livePanRef = useRef(pan);
  const liveZoomRef = useRef(zoom);
  const livePosRef = useRef(positions);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Sync live refs whenever React props settle
  useEffect(() => {
    livePanRef.current = pan;
    liveZoomRef.current = zoom;
    if (worldRef.current) {
      worldRef.current.style.transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`;
    }
    if (containerRef.current) {
      containerRef.current.style.backgroundPosition = `${pan.x}px ${pan.y}px`;
    }
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(zoom * 100)}%`;
    }
  }, [pan, zoom]);

  useEffect(() => {
    livePosRef.current = positions;
  }, [positions]);

  // Interactive states (only updated on start/end, never on mousemove!)
  const [isPanning, setIsPanning] = useState(false);
  const panDragRef = useRef<{ startX: number; startY: number; basePanX: number; basePanY: number } | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const nodeDragRef = useRef<{
    cardId: string;
    offsetX: number;
    offsetY: number;
    latestPos: NodePosition;
  } | null>(null);

  const [connectingPin, setConnectingPin] = useState<{
    sourceCardId: string;
    slot: 'auto' | 'single' | 'left' | 'right';
  } | null>(null);

  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);

  const allCardIds = useMemo(() => new Set(Object.keys(cards)), [cards]);

  // Pre-index edges by cardId so dragging a node updates ONLY its connected wires in O(deg)
  const edgesByCard = useMemo(() => {
    const map: Record<string, GraphEdge[]> = {};
    for (const edge of edges) {
      if (!map[edge.sourceCardId]) map[edge.sourceCardId] = [];
      map[edge.sourceCardId].push(edge);
      if (edge.targetCardId !== edge.sourceCardId) {
        if (!map[edge.targetCardId]) map[edge.targetCardId] = [];
        map[edge.targetCardId].push(edge);
      }
    }
    return map;
  }, [edges]);

  const screenToCanvas = useCallback((screenX: number, screenY: number) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    return {
      x: (screenX - rect.left - livePanRef.current.x) / liveZoomRef.current,
      y: (screenY - rect.top - livePanRef.current.y) / liveZoomRef.current,
    };
  }, []);

  const getPinCoordinateFromPos = useCallback(
    (
      cardId: string,
      slot: 'in' | 'auto' | 'single' | 'left' | 'right',
      overridePos?: Record<string, NodePosition>
    ): { x: number; y: number } => {
      const sourceMap = overridePos || livePosRef.current;
      const pos = sourceMap[cardId] || { x: 0, y: 0 };
      if (slot === 'in') {
        return { x: pos.x, y: pos.y + INPUT_PORT_Y };
      }
      const card = cards[cardId];
      const portY = getNodePortY(card, slot);
      return { x: pos.x + NODE_WIDTH, y: pos.y + portY };
    },
    [cards]
  );

  // Center camera on any card
  const focusCard = useCallback(
    (cardId: string) => {
      const pos = livePosRef.current[cardId];
      if (!pos || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const targetZoom = Math.max(liveZoomRef.current, 0.72);
      const nextPan = {
        x: Math.round(rect.width / 2 - (pos.x + NODE_WIDTH / 2) * targetZoom),
        y: Math.round(rect.height / 2 - (pos.y + NODE_BASE_HEIGHT / 2) * targetZoom),
      };
      onZoomChange(targetZoom);
      onPanChange(nextPan);
      onSelectCard(cardId);
      setSelectedEdgeId(null);
    },
    [onPanChange, onZoomChange, onSelectCard]
  );

  // Fit all nodes into viewport
  const handleFitAllNodes = useCallback(() => {
    if (!containerRef.current) return;
    const bounds = computeGraphBounds(livePosRef.current);
    const rect = containerRef.current.getBoundingClientRect();
    const pad = 80;
    const scaleX = (rect.width - pad * 2) / bounds.width;
    const scaleY = (rect.height - pad * 2) / bounds.height;
    const nextZoom = Math.min(Math.max(Math.min(scaleX, scaleY), 0.18), 1.1);
    const nextPan = {
      x: Math.round((rect.width - bounds.width * nextZoom) / 2 - bounds.minX * nextZoom),
      y: Math.round((rect.height - bounds.height * nextZoom) / 2 - bounds.minY * nextZoom),
    };
    onZoomChange(nextZoom);
    onPanChange(nextPan);
  }, [onPanChange, onZoomChange]);

  // Keyboard shortcuts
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

      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(true);
      } else if (e.key === 'Escape') {
        setConnectingPin(null);
        setSelectedEdgeId(null);
        setContextMenu(null);
        onSelectCard(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          onDisconnectEdge(selectedEdgeId);
          setSelectedEdgeId(null);
        } else if (selectedCardId && selectedCardId !== startCardId) {
          onDeleteCard(selectedCardId);
        }
      } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        focusCard(selectedCardId || startCardId);
      } else if (e.key === '0' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleFitAllNodes();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    selectedCardId,
    selectedEdgeId,
    startCardId,
    onDeleteCard,
    onDisconnectEdge,
    onSelectCard,
    focusCard,
    handleFitAllNodes,
  ]);

  // Global mouse/pointer release guarantees zero stuck drag states
  const finishInteractions = useCallback(() => {
    if (nodeDragRef.current) {
      const { cardId, latestPos } = nodeDragRef.current;
      livePosRef.current = { ...livePosRef.current, [cardId]: latestPos };
      onCommitPosition(cardId, latestPos);
      nodeDragRef.current = null;
      setDraggingCardId(null);
    }
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
      onPanChange({ ...livePanRef.current });
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, [onCommitPosition, onPanChange]);

  useEffect(() => {
    if (isPanning || draggingCardId) {
      window.addEventListener('mouseup', finishInteractions);
      window.addEventListener('touchend', finishInteractions);
      return () => {
        window.removeEventListener('mouseup', finishInteractions);
        window.removeEventListener('touchend', finishInteractions);
      };
    }
  }, [isPanning, draggingCardId, finishInteractions]);

  // Apply live world transform directly to DOM
  const applyLiveViewportDom = useCallback((nextPan: { x: number; y: number }, nextZoom: number) => {
    livePanRef.current = nextPan;
    liveZoomRef.current = nextZoom;
    if (worldRef.current) {
      worldRef.current.style.transform = `translate3d(${nextPan.x}px, ${nextPan.y}px, 0) scale(${nextZoom})`;
    }
    if (containerRef.current) {
      containerRef.current.style.backgroundPosition = `${nextPan.x}px ${nextPan.y}px`;
    }
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(nextZoom * 100)}%`;
    }
  }, []);

  // Mouse Down on Canvas
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    setContextMenu(null);
    if (
      e.button === 1 ||
      isSpacePressed ||
      (e.button === 0 &&
        (e.target === containerRef.current || (e.target as HTMLElement).dataset.canvasBg === 'true'))
    ) {
      if (e.button === 1) e.preventDefault();
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        basePanX: livePanRef.current.x,
        basePanY: livePanRef.current.y,
      };
      setIsPanning(true);
      setSelectedEdgeId(null);
      if (!isSpacePressed && e.button === 0) {
        onSelectCard(null);
      }
    }
  };

  // Touch Start on Canvas (Mobile/Tablet Pan)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && (e.target === containerRef.current || (e.target as HTMLElement).dataset.canvasBg === 'true')) {
      const touch = e.touches[0];
      panDragRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        basePanX: livePanRef.current.x,
        basePanY: livePanRef.current.y,
      };
      setIsPanning(true);
    }
  };

  // Start Node Drag
  const handleNodeMouseDown = (e: React.MouseEvent, cardId: string) => {
    if (e.button !== 0 || isSpacePressed) return;
    setContextMenu(null);
    const nodePos = livePosRef.current[cardId] || { x: 0, y: 0 };
    const mouseCanvas = screenToCanvas(e.clientX, e.clientY);
    nodeDragRef.current = {
      cardId,
      offsetX: mouseCanvas.x - nodePos.x,
      offsetY: mouseCanvas.y - nodePos.y,
      latestPos: nodePos,
    };
    setDraggingCardId(cardId);
    onSelectCard(cardId);
    setSelectedEdgeId(null);
  };

  // Start Wire Drag from Output Pin
  const handlePinMouseDown = useCallback(
    (e: React.MouseEvent, cardId: string, slot: 'auto' | 'single' | 'left' | 'right') => {
      e.stopPropagation();
      setContextMenu(null);
      setConnectingPin({ sourceCardId: cardId, slot });
      const mouseCanvas = screenToCanvas(e.clientX, e.clientY);
      const p1 = getPinCoordinateFromPos(cardId, slot);
      requestAnimationFrame(() => {
        if (tempWirePathRef.current) {
          tempWirePathRef.current.setAttribute(
            'd',
            calculateCurvedWire(p1.x, p1.y, mouseCanvas.x, mouseCanvas.y)
          );
        }
        if (tempWireDotRef.current) {
          tempWireDotRef.current.setAttribute('cx', String(mouseCanvas.x));
          tempWireDotRef.current.setAttribute('cy', String(mouseCanvas.y));
        }
      });
    },
    [screenToCanvas, getPinCoordinateFromPos]
  );

  // Zero-re-render RAF Mouse Move
  const handleMouseMove = (e: React.MouseEvent) => {
    const clientX = e.clientX;
    const clientY = e.clientY;

    if (connectingPin) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const mc = screenToCanvas(clientX, clientY);
        const p1 = getPinCoordinateFromPos(connectingPin.sourceCardId, connectingPin.slot);
        if (tempWirePathRef.current) {
          tempWirePathRef.current.setAttribute('d', calculateCurvedWire(p1.x, p1.y, mc.x, mc.y));
        }
        if (tempWireDotRef.current) {
          tempWireDotRef.current.setAttribute('cx', String(mc.x));
          tempWireDotRef.current.setAttribute('cy', String(mc.y));
        }
      });
      return;
    }

    if (panDragRef.current) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (!panDragRef.current) return;
        const nx = Math.round(panDragRef.current.basePanX + (clientX - panDragRef.current.startX));
        const ny = Math.round(panDragRef.current.basePanY + (clientY - panDragRef.current.startY));
        applyLiveViewportDom({ x: nx, y: ny }, liveZoomRef.current);
      });
      return;
    }

    if (nodeDragRef.current) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (!nodeDragRef.current) return;
        const { cardId, offsetX, offsetY } = nodeDragRef.current;
        const mc = screenToCanvas(clientX, clientY);
        let nx = Math.round(mc.x - offsetX);
        let ny = Math.round(mc.y - offsetY);
        if (settings.snapToGrid) {
          nx = snapToGridValue(nx, GRID_SIZE);
          ny = snapToGridValue(ny, GRID_SIZE);
        }
        const nextPos = { x: nx, y: ny };
        nodeDragRef.current.latestPos = nextPos;
        livePosRef.current = { ...livePosRef.current, [cardId]: nextPos };

        // 1. Move only this node DOM element on GPU
        const nodeEl = nodeDomRefs.current[cardId];
        if (nodeEl) {
          nodeEl.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
        }

        // 2. Update only edges attached to this node
        const attached = edgesByCard[cardId];
        if (attached) {
          for (const edge of attached) {
            const p1 = getPinCoordinateFromPos(edge.sourceCardId, edge.sourceSlot, livePosRef.current);
            const p2 = getPinCoordinateFromPos(edge.targetCardId, 'in', livePosRef.current);
            const d = calculateCurvedWire(p1.x, p1.y, p2.x, p2.y);
            edgeHitPathRefs.current[edge.id]?.setAttribute('d', d);
            edgeVisiblePathRefs.current[edge.id]?.setAttribute('d', d);
          }
        }
      });
    }
  };

  // Touch Move on Canvas
  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && panDragRef.current) {
      const touch = e.touches[0];
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (!panDragRef.current) return;
        const nx = Math.round(panDragRef.current.basePanX + (touch.clientX - panDragRef.current.startX));
        const ny = Math.round(panDragRef.current.basePanY + (touch.clientY - panDragRef.current.startY));
        applyLiveViewportDom({ x: nx, y: ny }, liveZoomRef.current);
      });
    }
  };

  // High-speed Wheel Zoom (debounced React state commit)
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;

    const currentZoom = liveZoomRef.current;
    const currentPan = livePanRef.current;
    const zoomFactor = e.deltaY < 0 ? 1.09 : 0.91;
    const newZoom = Math.min(Math.max(currentZoom * zoomFactor, 0.18), 2.0);

    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const newPan = {
      x: Math.round(mouseX - (mouseX - currentPan.x) * (newZoom / currentZoom)),
      y: Math.round(mouseY - (mouseY - currentPan.y) * (newZoom / currentZoom)),
    };

    applyLiveViewportDom(newPan, newZoom);

    if (wheelCommitTimerRef.current) {
      window.clearTimeout(wheelCommitTimerRef.current);
    }
    wheelCommitTimerRef.current = window.setTimeout(() => {
      onZoomChange(liveZoomRef.current);
      onPanChange({ ...livePanRef.current });
    }, 120);
  };

  const handleCanvasContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setContextMenu({
      type: 'canvas',
      x: Math.min(e.clientX - rect.left, rect.width - 220),
      y: Math.min(e.clientY - rect.top, rect.height - 240),
      canvasPos: {
        x: settings.snapToGrid ? snapToGridValue(canvasPos.x) : Math.round(canvasPos.x),
        y: settings.snapToGrid ? snapToGridValue(canvasPos.y) : Math.round(canvasPos.y),
      },
    });
  };

  const handleNodeContextMenu = useCallback((e: React.MouseEvent, cardId: string) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setContextMenu({
      type: 'node',
      x: Math.min(e.clientX - rect.left, rect.width - 210),
      y: Math.min(e.clientY - rect.top, rect.height - 250),
      cardId,
    });
  }, []);

  const handleConnectToNode = useCallback(
    (targetCardId: string) => {
      if (connectingPin && connectingPin.sourceCardId !== targetCardId) {
        onConnectCards(connectingPin.sourceCardId, connectingPin.slot, targetCardId);
      }
      setConnectingPin(null);
    },
    [connectingPin, onConnectCards]
  );

  // Subtle Grid CSS (Photoshop Dark / Clean Light)
  const gridStyle = useMemo(() => {
    if (!settings.showGrid) return {};
    const isDark = settings.theme === 'dark';
    const isSubtle = settings.gridOpacity === 'subtle';

    const minor = isDark
      ? isSubtle
        ? 'rgba(255, 255, 255, 0.022)'
        : 'rgba(255, 255, 255, 0.042)'
      : isSubtle
      ? 'rgba(15, 23, 42, 0.025)'
      : 'rgba(15, 23, 42, 0.05)';

    const major = isDark
      ? isSubtle
        ? 'rgba(255, 255, 255, 0.05)'
        : 'rgba(255, 255, 255, 0.088)'
      : isSubtle
      ? 'rgba(15, 23, 42, 0.052)'
      : 'rgba(15, 23, 42, 0.095)';

    return {
      backgroundImage: `
        linear-gradient(to right, ${minor} 1px, transparent 1px),
        linear-gradient(to bottom, ${minor} 1px, transparent 1px),
        linear-gradient(to right, ${major} 1px, transparent 1px),
        linear-gradient(to bottom, ${major} 1px, transparent 1px)
      `,
      backgroundSize: `24px 24px, 24px 24px, 120px 120px, 120px 120px`,
      backgroundPosition: `${pan.x}px ${pan.y}px`,
    };
  }, [settings.showGrid, settings.gridOpacity, settings.theme, pan.x, pan.y]);

  // Minimap Geometry
  const minimapBounds = useMemo(() => computeGraphBounds(positions), [positions]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!containerRef.current) return;
    const mmRect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - mmRect.left) / mmRect.width;
    const clickY = (e.clientY - mmRect.top) / mmRect.height;

    const pad = 200;
    const worldW = minimapBounds.width + pad * 2;
    const worldH = minimapBounds.height + pad * 2;
    const worldX = minimapBounds.minX - pad + clickX * worldW;
    const worldY = minimapBounds.minY - pad + clickY * worldH;

    const viewRect = containerRef.current.getBoundingClientRect();
    onPanChange({
      x: Math.round(viewRect.width / 2 - worldX * liveZoomRef.current),
      y: Math.round(viewRect.height / 2 - worldY * liveZoomRef.current),
    });
  };

  return (
    <div
      ref={containerRef}
      data-canvas-bg="true"
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={() => {
        if (connectingPin) setConnectingPin(null);
        finishInteractions();
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishInteractions}
      onWheel={handleWheel}
      onContextMenu={handleCanvasContextMenu}
      onClick={() => {
        setContextMenu(null);
        if (connectingPin) setConnectingPin(null);
      }}
      dir="ltr"
      className={`relative w-full h-full overflow-hidden select-none bg-[#eef2f6] dark:bg-[#1a1a1a] ${
        isSpacePressed || isPanning ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
      style={gridStyle}
    >
      {/* GPU-ACCELERATED WORLD SCENE */}
      <div
        ref={worldRef}
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: '0 0',
          willChange: isPanning || draggingCardId ? 'transform' : 'auto',
        }}
      >
        {/* SVG WIRES LAYER */}
        <svg
          className="absolute top-0 left-0 pointer-events-none z-10"
          style={{ overflow: 'visible', width: '1px', height: '1px' }}
        >
          <defs>
            <marker id="arrow-default" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#71717a" />
            </marker>
            <marker id="arrow-selected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f59e0b" />
            </marker>
            <marker id="arrow-highlighted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#38bdf8" />
            </marker>
            <marker id="arrow-sky" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#0ea5e9" />
            </marker>
            <marker id="arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#10b981" />
            </marker>
            <marker id="arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f43f5e" />
            </marker>
            <marker id="arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f59e0b" />
            </marker>
          </defs>

          {edges.map((edge) => {
            if (!positions[edge.sourceCardId] || !positions[edge.targetCardId]) return null;
            const p1 = getPinCoordinateFromPos(edge.sourceCardId, edge.sourceSlot, positions);
            const p2 = getPinCoordinateFromPos(edge.targetCardId, 'in', positions);
            const pathD = calculateCurvedWire(p1.x, p1.y, p2.x, p2.y);

            const isSelected = selectedEdgeId === edge.id;
            const isHighlighted =
              selectedCardId === edge.sourceCardId || selectedCardId === edge.targetCardId;

            let strokeColor = '#71717a';
            let markerId = 'url(#arrow-default)';

            if (isSelected) {
              strokeColor = '#f59e0b';
              markerId = 'url(#arrow-selected)';
            } else if (isHighlighted) {
              strokeColor = '#38bdf8';
              markerId = 'url(#arrow-highlighted)';
            } else if (edge.color === '#ef4444' || edge.color === '#dc2626') {
              strokeColor = '#f43f5e';
              markerId = 'url(#arrow-red)';
            } else if (edge.color === '#22c55e' || edge.color === '#059669') {
              strokeColor = '#10b981';
              markerId = 'url(#arrow-green)';
            } else if (edge.color === '#38bdf8' || edge.color === '#0284c7') {
              strokeColor = '#0ea5e9';
              markerId = 'url(#arrow-sky)';
            } else if (edge.color === '#f59e0b' || edge.color === '#d97706') {
              strokeColor = '#f59e0b';
              markerId = 'url(#arrow-amber)';
            }

            const isDimmed =
              isFilterActive &&
              !matchedCardIds.has(edge.sourceCardId) &&
              !matchedCardIds.has(edge.targetCardId);

            return (
              <g
                key={edge.id}
                className="pointer-events-auto cursor-pointer"
                opacity={isDimmed ? 0.16 : 1}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(edge.id);
                  onSelectCard(null);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  focusCard(edge.targetCardId);
                }}
              >
                <path
                  ref={(el) => {
                    edgeHitPathRefs.current[edge.id] = el;
                  }}
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="18"
                />
                <path
                  ref={(el) => {
                    edgeVisiblePathRefs.current[edge.id] = el;
                  }}
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 3.5 : isHighlighted ? 2.6 : 1.9}
                  strokeDasharray={edge.sourceSlot === 'auto' ? '6,4' : undefined}
                  markerEnd={markerId}
                />

                {isSelected && (
                  <foreignObject
                    x={(p1.x + p2.x) / 2 - 90}
                    y={(p1.y + p2.y) / 2 - 20}
                    width="180"
                    height="40"
                    className="overflow-visible pointer-events-auto"
                  >
                    <div
                      dir="rtl"
                      className="flex items-center justify-center gap-1.5 bg-white dark:bg-[#252526] border border-amber-500 px-2.5 py-1 rounded-md text-[11px] text-slate-800 dark:text-[#e5e7eb] shadow-lg"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          focusCard(edge.targetCardId);
                        }}
                        className="truncate max-w-[95px] font-medium hover:text-sky-500"
                        title="پرش به کارت مقصد"
                      >
                        {edge.label || edge.targetCardId}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDisconnectEdge(edge.id);
                          setSelectedEdgeId(null);
                        }}
                        className="flex items-center gap-0.5 bg-rose-50 dark:bg-rose-950/80 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded text-[10px]"
                        title="قطع اتصال"
                      >
                        <Unlink className="w-2.5 h-2.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}

          {/* Temporary live wire updated via direct DOM ref */}
          {connectingPin && (
            <g>
              <path
                ref={tempWirePathRef}
                d=""
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeDasharray="6,4"
                markerEnd="url(#arrow-green)"
              />
              <circle ref={tempWireDotRef} cx="0" cy="0" r="4.5" fill="#10b981" />
            </g>
          )}
        </svg>

        {/* NODES LAYER (translate3d for zero-reflow GPU positioning) */}
        <div className="absolute top-0 left-0 z-20">
          {Object.entries(cards).map(([cardId, card]) => {
            const pos = positions[cardId] || { x: 0, y: 0 };
            const isSelected = selectedCardId === cardId;
            const searchMatch = matchedCardIds.has(cardId);
            const isDimmed = isFilterActive && !searchMatch;
            const isConnectingTarget =
              connectingPin !== null && connectingPin.sourceCardId !== cardId;

            return (
              <div
                key={cardId}
                ref={(el) => {
                  nodeDomRefs.current[cardId] = el;
                }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                  opacity: isDimmed ? 0.22 : 1,
                }}
                onMouseDown={(e) => handleNodeMouseDown(e, cardId)}
                className="z-20"
              >
                <CardNode
                  cardId={cardId}
                  card={card}
                  isStart={startCardId === cardId}
                  isSelected={isSelected}
                  searchMatch={searchMatch && isFilterActive}
                  allCardIds={allCardIds}
                  onSelect={onSelectCard}
                  onEdit={onEditCard}
                  onDuplicate={onDuplicateCard}
                  onDelete={onDeleteCard}
                  onSetAsStart={onSetAsStart}
                  onFocusCard={focusCard}
                  onTestFromHere={onTestFromCard}
                  onPinMouseDown={handlePinMouseDown}
                  onConnectToThisNode={handleConnectToNode}
                  onNodeContextMenu={handleNodeContextMenu}
                  isConnectingTarget={isConnectingTarget}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Wire Connection Banner */}
      {connectingPin && (
        <div
          dir="rtl"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-xs flex items-center gap-2 shadow-lg border border-emerald-400/40"
        >
          <span>روی نود مقصد رها یا کلیک کنید</span>
          <button
            type="button"
            onClick={() => setConnectingPin(null)}
            className="p-0.5 hover:bg-emerald-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="absolute z-50 w-52 bg-white dark:bg-[#252526] border border-slate-200 dark:border-[#3e3e42] rounded-lg shadow-2xl py-1.5 text-xs text-slate-800 dark:text-[#e5e7eb] animate-modal-in"
        >
          {contextMenu.type === 'canvas' ? (
            <>
              <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 dark:text-[#8b8b90]">
                ایجاد کارت در این نقطه
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddCardAt('single_button', contextMenu.canvasPos);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-500" />
                <span>کارت تک‌انتخابی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCardAt('two_button', contextMenu.canvasPos);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Plus className="w-3.5 h-3.5 text-violet-500" />
                <span>کارت دو انتخابی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCardAt('auto', contextMenu.canvasPos);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Plus className="w-3.5 h-3.5 text-sky-500" />
                <span>کارت خودکار (Auto)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCardAt('no_button', contextMenu.canvasPos);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Plus className="w-3.5 h-3.5 text-rose-500" />
                <span>کارت پایانی</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-[#3a3a3e]" />
              <button
                type="button"
                onClick={() => {
                  onAutoLayout();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Layers className="w-3.5 h-3.5 text-blue-500" />
                <span>چیدمان خودکار نودها</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleFitAllNodes();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                <span>نمایش کل گراف در صفحه</span>
              </button>
            </>
          ) : (
            <>
              <div className="px-3 py-1 text-[10px] font-mono text-slate-400 dark:text-[#8b8b90] truncate">
                {contextMenu.cardId}
              </div>
              <button
                type="button"
                onClick={() => {
                  onEditCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-500" />
                <span>ویرایش کارت</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTestFromCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Play className="w-3.5 h-3.5 text-emerald-500" />
                <span>شبیه‌سازی از این کارت</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  focusCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Crosshair className="w-3.5 h-3.5 text-sky-500" />
                <span>تمرکز دوربین</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicateCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>تکثیر کارت</span>
              </button>
              {startCardId !== contextMenu.cardId && (
                <button
                  type="button"
                  onClick={() => {
                    onSetAsStart(contextMenu.cardId);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
                >
                  <Flag className="w-3.5 h-3.5 text-amber-500" />
                  <span>تنظیم به عنوان شروع</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onDisconnectAllFromCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#323236] text-right"
              >
                <Unlink className="w-3.5 h-3.5 text-amber-500" />
                <span>قطع تمام خروجی‌ها</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-[#3a3a3e]" />
              <button
                type="button"
                onClick={() => {
                  onDeleteCard(contextMenu.cardId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-right"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف کارت</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Bottom Right Camera & Grid Controls */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 right-3 z-30 flex items-center gap-1 bg-white/95 dark:bg-[#252526]/95 border border-slate-300 dark:border-[#3e3e42] p-1 rounded-lg text-xs text-slate-700 dark:text-[#d4d4d8] shadow-md"
      >
        <button
          type="button"
          onClick={() => focusCard(startCardId)}
          className="flex items-center gap-1 px-2 py-1 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 rounded text-[11px] font-medium transition-colors whitespace-nowrap"
          title="پرش به کارت شروع (F)"
        >
          <Navigation className="w-3 h-3 fill-current" />
          <span className="hidden sm:inline">شروع</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSetting('snapToGrid')}
          className={`p-1.5 rounded transition-colors ${
            settings.snapToGrid
              ? 'bg-[#2680eb] text-white'
              : 'text-slate-600 dark:text-[#a1a1aa] hover:bg-slate-100 dark:hover:bg-[#323236]'
          }`}
          title={settings.snapToGrid ? 'چسبیدن به شبکه: فعال' : 'چسبیدن به شبکه: غیرفعال'}
        >
          <Grid className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onToggleSetting('showMinimap')}
          className={`hidden sm:block p-1.5 rounded transition-colors ${
            settings.showMinimap
              ? 'bg-[#2680eb] text-white'
              : 'text-slate-600 dark:text-[#a1a1aa] hover:bg-slate-100 dark:hover:bg-[#323236]'
          }`}
          title="نمایش / مخفی‌سازی نقشه گراف"
        >
          <MapIcon className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-3.5 bg-slate-200 dark:bg-[#3e3e42]" />

        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.18, +(zoom - 0.1).toFixed(2)))}
          className="p-1 text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#323236] rounded transition-colors"
          title="کوچک‌نمایی"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <span
          ref={zoomLabelRef}
          className="text-[10px] font-mono tabular-nums font-medium px-1 text-slate-600 dark:text-[#cbd5e1] select-none min-w-[36px] text-center"
        >
          {Math.round(zoom * 100)}%
        </span>

        <button
          type="button"
          onClick={() => onZoomChange(Math.min(2.0, +(zoom + 0.1).toFixed(2)))}
          className="p-1 text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#323236] rounded transition-colors"
          title="بزرگ‌نمایی"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleFitAllNodes}
          className="p-1 text-slate-600 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#323236] rounded transition-colors"
          title="نمایش تمام نودها (کلید 0)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Left Interactive Unreal Minimap + Legend */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-3 z-30 flex flex-col items-start gap-2"
      >
        {settings.showMinimap && (
          <div
            onClick={handleMinimapClick}
            className="hidden sm:block relative w-48 h-28 bg-white/90 dark:bg-[#222224]/95 border border-slate-300 dark:border-[#3e3e42] rounded-lg shadow-lg overflow-hidden cursor-crosshair"
            title="کلیک برای پرش دوربین به هر نقطه گراف"
          >
            {(() => {
              const pad = 200;
              const worldW = minimapBounds.width + pad * 2;
              const worldH = minimapBounds.height + pad * 2;
              return Object.entries(positions).map(([id, pos]) => {
                const card = cards[id];
                if (!card) return null;
                const leftPct = ((pos.x - (minimapBounds.minX - pad)) / worldW) * 100;
                const topPct = ((pos.y - (minimapBounds.minY - pad)) / worldH) * 100;
                const wPct = Math.max(2.5, (NODE_WIDTH / worldW) * 100);
                const hPct = Math.max(3, (NODE_BASE_HEIGHT / worldH) * 100);
                const isSel = selectedCardId === id;
                const isSt = startCardId === id;
                let colorCls = 'bg-emerald-500';
                if (id.startsWith('ending_') || card.type === 'no_button') colorCls = 'bg-rose-500';
                else if (card.type === 'auto') colorCls = 'bg-sky-500';
                else if (card.type === 'two_button') colorCls = 'bg-violet-500';

                return (
                  <div
                    key={id}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${wPct}%`,
                      height: `${hPct}%`,
                    }}
                    className={`absolute rounded-[1px] ${colorCls} ${
                      isSel
                        ? 'ring-2 ring-white z-10'
                        : isSt
                        ? 'ring-1 ring-amber-400 z-10'
                        : 'opacity-75'
                    }`}
                  />
                );
              });
            })()}
            {/* Viewport Frame Indicator */}
            {containerRef.current && (() => {
              const pad = 200;
              const worldW = minimapBounds.width + pad * 2;
              const worldH = minimapBounds.height + pad * 2;
              const rect = containerRef.current.getBoundingClientRect();
              const viewX = -pan.x / zoom;
              const viewY = -pan.y / zoom;
              const viewW = rect.width / zoom;
              const viewH = rect.height / zoom;
              const leftPct = ((viewX - (minimapBounds.minX - pad)) / worldW) * 100;
              const topPct = ((viewY - (minimapBounds.minY - pad)) / worldH) * 100;
              const wPct = (viewW / worldW) * 100;
              const hPct = (viewH / worldH) * 100;
              return (
                <div
                  ref={minimapViewportRef}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${wPct}%`,
                    height: `${hPct}%`,
                  }}
                  className="absolute border border-sky-400 bg-sky-400/10 pointer-events-none"
                />
              );
            })()}
          </div>
        )}

        {settings.showLegend && (
          <div
            dir="rtl"
            className="hidden lg:flex items-center gap-3 bg-white/95 dark:bg-[#252526]/95 border border-slate-300 dark:border-[#3e3e42] px-3 py-1.5 rounded-lg text-[11px] text-slate-600 dark:text-[#a1a1aa] shadow-sm"
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              <span>خودکار</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>تک‌انتخابی</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-violet-500" />
              <span>دوانتخابی</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>پایان</span>
            </span>
            <span className="text-slate-300 dark:text-[#3e3e42]">|</span>
            <span className="text-slate-500 dark:text-[#8b8b90]">
              کلیک راست: منو · Space+درگ: جابجایی · F: تمرکز · 0: نمایش کل
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
