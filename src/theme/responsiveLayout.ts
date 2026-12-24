/**
 * Pure layout geometry calculator for Suited Poker table views.
 * Zero React Native imports — plain TypeScript types and deterministic math.
 */

export type LayoutMaxSeats = 2 | 3 | 4 | 5 | 6;

export type ViewportClass =
  'compactPortrait' | 'regularPortrait' | 'tabletPortrait' | 'compactLandscape' | 'wideLandscape';

export interface TableLayoutInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TableLayoutInput {
  width: number;
  height: number;
  insets: TableLayoutInsets;
  maxSeats: LayoutMaxSeats;
}

export interface CardSize {
  width: number;
  height: number;
}

export interface OpponentSeatPosition {
  seatIndex: number;
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
}

export interface TableLayoutMetrics {
  isLandscape: boolean;
  viewportClass: ViewportClass;
  tableWidth: number;
  tableHeight: number;
  topHudHeight: number;
  actionPanelWidth: number;
  actionPanelHeight: number;
  heroCardSize: CardSize;
  boardCardSize: CardSize;
  miniCardSize: CardSize;
  opponentSeatPositions: OpponentSeatPosition[];
}

interface NormalizedSeatAnchor {
  nx: number;
  ny: number;
  align: 'left' | 'center' | 'right';
}

const TOP_HUD_BASE_HEIGHT = 56;
const CARD_ASPECT_HEIGHT_OVER_WIDTH = 7 / 5;
const MINI_CARD_SIZE: CardSize = { width: 28, height: 39 };

/**
 * Clockwise opponent seat anchors around the felt for seats 1..maxSeats-1
 * (Hero always occupies seat 0 at bottom center).
 */
const PORTRAIT_ARC_ANCHORS: Readonly<Record<LayoutMaxSeats, readonly NormalizedSeatAnchor[]>> = {
  2: [{ nx: 0.5, ny: 0.16, align: 'center' }],
  3: [
    { nx: 0.2, ny: 0.24, align: 'left' },
    { nx: 0.8, ny: 0.24, align: 'right' },
  ],
  4: [
    { nx: 0.18, ny: 0.36, align: 'left' },
    { nx: 0.5, ny: 0.14, align: 'center' },
    { nx: 0.82, ny: 0.36, align: 'right' },
  ],
  5: [
    { nx: 0.18, ny: 0.42, align: 'left' },
    { nx: 0.27, ny: 0.16, align: 'left' },
    { nx: 0.73, ny: 0.16, align: 'right' },
    { nx: 0.82, ny: 0.42, align: 'right' },
  ],
  6: [
    { nx: 0.16, ny: 0.44, align: 'left' },
    { nx: 0.19, ny: 0.2, align: 'left' },
    { nx: 0.5, ny: 0.11, align: 'center' },
    { nx: 0.81, ny: 0.2, align: 'right' },
    { nx: 0.84, ny: 0.44, align: 'right' },
  ],
};

const LANDSCAPE_ARC_ANCHORS: Readonly<Record<LayoutMaxSeats, readonly NormalizedSeatAnchor[]>> = {
  2: [{ nx: 0.5, ny: 0.16, align: 'center' }],
  3: [
    { nx: 0.22, ny: 0.2, align: 'left' },
    { nx: 0.78, ny: 0.2, align: 'right' },
  ],
  4: [
    { nx: 0.14, ny: 0.34, align: 'left' },
    { nx: 0.5, ny: 0.14, align: 'center' },
    { nx: 0.86, ny: 0.34, align: 'right' },
  ],
  5: [
    { nx: 0.12, ny: 0.42, align: 'left' },
    { nx: 0.3, ny: 0.15, align: 'left' },
    { nx: 0.7, ny: 0.15, align: 'right' },
    { nx: 0.88, ny: 0.42, align: 'right' },
  ],
  6: [
    { nx: 0.12, ny: 0.44, align: 'left' },
    { nx: 0.22, ny: 0.18, align: 'left' },
    { nx: 0.5, ny: 0.12, align: 'center' },
    { nx: 0.78, ny: 0.18, align: 'right' },
    { nx: 0.88, ny: 0.44, align: 'right' },
  ],
};

function makeCardSize(width: number): CardSize {
  const roundedWidth = Math.max(20, Math.round(width));
  return {
    width: roundedWidth,
    height: Math.round(roundedWidth * CARD_ASPECT_HEIGHT_OVER_WIDTH),
  };
}

function classifyViewport(width: number, height: number, isLandscape: boolean): ViewportClass {
  if (isLandscape) {
    return width >= 900 || height >= 520 ? 'wideLandscape' : 'compactLandscape';
  }
  if (width >= 600) {
    return 'tabletPortrait';
  }
  if (width < 375 || height < 700) {
    return 'compactPortrait';
  }
  return 'regularPortrait';
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function computeTableLayout(input: TableLayoutInput): TableLayoutMetrics {
  const safeWidth = Math.max(240, input.width);
  const safeHeight = Math.max(320, input.height);
  const insets: TableLayoutInsets = {
    top: Math.max(0, input.insets.top),
    right: Math.max(0, input.insets.right),
    bottom: Math.max(0, input.insets.bottom),
    left: Math.max(0, input.insets.left),
  };

  const isLandscape = safeWidth > safeHeight;
  const viewportClass = classifyViewport(safeWidth, safeHeight, isLandscape);
  const topHudHeight = TOP_HUD_BASE_HEIGHT + insets.top;

  let actionPanelWidth: number;
  let actionPanelHeight: number;
  let tableWidth: number;
  let tableHeight: number;

  if (isLandscape) {
    actionPanelWidth = Math.max(240, Math.round(safeWidth * 0.32));
    actionPanelHeight = Math.max(120, safeHeight - topHudHeight - insets.bottom);
    tableWidth = Math.max(200, safeWidth - insets.left - insets.right - actionPanelWidth);
    tableHeight = Math.max(180, safeHeight - topHudHeight - insets.bottom);
  } else {
    const baseDockHeight =
      viewportClass === 'compactPortrait' ? 152 : viewportClass === 'tabletPortrait' ? 184 : 172;
    actionPanelWidth = Math.max(200, safeWidth - insets.left - insets.right);
    actionPanelHeight = baseDockHeight + insets.bottom;
    tableWidth = actionPanelWidth;
    tableHeight = Math.max(200, safeHeight - topHudHeight - actionPanelHeight);
  }

  // Hero card size: target 88×123, scaled down slightly on very compact viewports (strict 5:7 ratio).
  let targetHeroWidth = 88;
  if (viewportClass === 'compactPortrait') {
    targetHeroWidth = 76;
  } else if (viewportClass === 'compactLandscape') {
    targetHeroWidth = 68;
  } else if (viewportClass === 'wideLandscape') {
    targetHeroWidth = 82;
  }
  const maxHeroWidthByHeight = Math.floor((tableHeight * 0.34) / CARD_ASPECT_HEIGHT_OVER_WIDTH);
  const maxHeroWidthByWidth = Math.floor((tableWidth - 48) / 3.2);
  const heroCardSize = makeCardSize(
    Math.min(targetHeroWidth, Math.max(48, Math.min(maxHeroWidthByHeight, maxHeroWidthByWidth))),
  );

  // Board card size: target 72×101, scaled down gracefully so 5 cards + gaps fit tableWidth.
  const boardGap = tableWidth < 360 ? 5 : 8;
  const boardPaddingX = tableWidth < 360 ? 16 : 28;
  const targetBoardWidth =
    viewportClass === 'compactLandscape' ? 56 : viewportClass === 'wideLandscape' ? 68 : 72;
  const maxBoardWidthByTableWidth = Math.floor((tableWidth - boardPaddingX - boardGap * 4) / 5);
  const maxBoardWidthByTableHeight = Math.floor(
    (tableHeight * 0.28) / CARD_ASPECT_HEIGHT_OVER_WIDTH,
  );
  const boardCardSize = makeCardSize(
    Math.min(
      targetBoardWidth,
      Math.max(32, Math.min(maxBoardWidthByTableWidth, maxBoardWidthByTableHeight)),
    ),
  );

  const anchors = isLandscape
    ? LANDSCAPE_ARC_ANCHORS[input.maxSeats]
    : PORTRAIT_ARC_ANCHORS[input.maxSeats];

  const tableOriginX = insets.left;
  const tableOriginY = topHudHeight;
  const padX = Math.min(48, Math.round(tableWidth * 0.1));
  const padTop = Math.min(34, Math.round(tableHeight * 0.08));
  const padBottom = Math.min(36, Math.round(tableHeight * 0.1));

  const minX = tableOriginX + padX;
  const maxX = tableOriginX + tableWidth - padX;
  const minY = tableOriginY + padTop;
  const maxY = tableOriginY + tableHeight - padBottom;

  const opponentSeatPositions: OpponentSeatPosition[] = anchors.map((anchor, idx) => ({
    seatIndex: idx + 1,
    x: Math.round(clamp(tableOriginX + anchor.nx * tableWidth, minX, maxX)),
    y: Math.round(clamp(tableOriginY + anchor.ny * tableHeight, minY, maxY)),
    align: anchor.align,
  }));

  return {
    isLandscape,
    viewportClass,
    tableWidth,
    tableHeight,
    topHudHeight,
    actionPanelWidth,
    actionPanelHeight,
    heroCardSize,
    boardCardSize,
    miniCardSize: { ...MINI_CARD_SIZE },
    opponentSeatPositions,
  };
}
