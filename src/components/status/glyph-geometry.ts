/**
 * The PNY mark, cut into parts.
 *
 * Measured on public/PNY-monogram.svg (frame 720 wide, corner radius 164,
 * stroke 32; letter strokes 64; P outer bowl radius 108; the P, N and Y fill
 * the frame from 57 units in) and redrawn on a 20 unit grid, where the frame
 * keeps its centre line on 1..19 and the letters run from 2 to 18 across and
 * 5.5 to 14.5 down.
 *
 * Every part is one box. A pose moves a box with transform and opacity only,
 * so nothing here ever triggers layout while a run is going.
 */

export const GRID = 20

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export type CornerId = 'c0' | 'c1' | 'c2' | 'c3'
export type StrokeId = 'lb' | 'lf' | 'ul' | 'ub' | 'ur'
export type GroupId = 'root' | 'F' | 'G' | 'GL' | 'GU' | 'T'
export type TokenId = `t${number}`
export type PartId = GroupId | CornerId | StrokeId | TokenId | 'gh'

/** Centres of the sixteen tokens the letters fall apart into. Each one sits on the ink of its letter. */
export const TOKEN_HOMES: ReadonlyArray<readonly [number, number]> = [
  // P: the stem, the bowl's top, right and bottom, then the lower stem
  [2.85, 6.2], [4.55, 6.2], [6.15, 8.35], [4.55, 10.2], [2.85, 10.3], [2.85, 13],
  // N: left stem, the diagonal, right stem
  [8.15, 6.1], [8.15, 8], [8.15, 10.1], [9.95, 8.65], [12.05, 7.7], [12.05, 10.2], [12.05, 12.8],
  // Y: both arms and the stem
  [14.35, 6.3], [17.35, 6.3], [15.92, 12.5],
]

export const TOKEN_COUNT = TOKEN_HOMES.length
export const TOKEN_SIZE = 2

export const tokenId = (i: number): TokenId => `t${i}`
export const TOKEN_IDS: readonly TokenId[] = TOKEN_HOMES.map((_, i) => tokenId(i))

const full: Box = { x: 0, y: 0, w: GRID, h: GRID }

/** Where each part sits when the mark is at rest, in grid units, measured from the glyph's top left. */
const FIXED_BOXES: Record<Exclude<PartId, TokenId>, Box> = {
  root: full,
  gh: full,
  F: full,
  c0: { x: 0, y: 0, w: 10, h: 10 },
  c1: { x: 10, y: 0, w: 10, h: 10 },
  c2: { x: 10, y: 10, w: 10, h: 10 },
  c3: { x: 0, y: 10, w: 10, h: 10 },
  G: full,
  GL: { x: 2, y: 5.5, w: 5, h: 9 },
  lb: { x: 2, y: 5.5, w: 1.7, h: 9 },
  lf: { x: 3.55, y: 5.5, w: 3.45, h: 5.7 },
  // The N and the Y share the right-hand group, so hiding the group drops both.
  GU: { x: 7.9, y: 5.5, w: 10.1, h: 9 },
  // The stems reach 0.15 into the diagonal so the join never shows a hairline at sizes off the grid.
  ul: { x: 7.9, y: 5.5, w: 1.7, h: 9 },
  ub: { x: 9.45, y: 5.5, w: 1.9, h: 9 },
  ur: { x: 11.2, y: 5.5, w: 1.7, h: 9 },
  T: full,
}

export function boxOf(id: PartId): Box {
  if (id in FIXED_BOXES) return FIXED_BOXES[id as Exclude<PartId, TokenId>]
  const [cx, cy] = TOKEN_HOMES[Number(id.slice(1))]
  return { x: cx - TOKEN_SIZE / 2, y: cy - TOKEN_SIZE / 2, w: TOKEN_SIZE, h: TOKEN_SIZE }
}

export function centreOf(id: PartId): { x: number; y: number } {
  const b = boxOf(id)
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}

/** The part a box is nested in. A child's transform rides on its parent's. */
export const PARENT: Partial<Record<Exclude<PartId, TokenId>, GroupId>> = {
  F: 'root', G: 'root', T: 'root',
  c0: 'F', c1: 'F', c2: 'F', c3: 'F',
  GL: 'G', GU: 'G',
  lb: 'GL', lf: 'GL',
  ul: 'GU', ub: 'GU', ur: 'GU',
}

/** Every part, parents before children. */
export const PART_IDS: readonly PartId[] = [
  'gh', 'root', 'F', 'c0', 'c1', 'c2', 'c3', 'G', 'GL', 'lb', 'lf', 'GU', 'ul', 'ub', 'ur', 'T', ...TOKEN_IDS,
]

/** Opacity of a part when no state says otherwise: the mark shows, tokens and the echo ring do not. */
export function restOpacity(id: PartId): number {
  return id === 'gh' || id.startsWith('t') ? 0 : 1
}

/**
 * The drawing of each visible part, in absolute grid units. `stroke` parts are
 * centre lines of the frame (width 1, square ends that meet on the grid),
 * `fill` parts are closed shapes.
 */
export const SHAPES: Partial<Record<PartId, { kind: 'stroke' | 'fill'; d: string; rule?: 'evenodd' }>> = {
  c0: { kind: 'stroke', d: 'M1 10V4.9A3.9 3.9 0 0 1 4.9 1H10' },
  c1: { kind: 'stroke', d: 'M10 1H15.1A3.9 3.9 0 0 1 19 4.9V10' },
  c2: { kind: 'stroke', d: 'M19 10V15.1A3.9 3.9 0 0 1 15.1 19H10' },
  c3: { kind: 'stroke', d: 'M10 19H4.9A3.9 3.9 0 0 1 1 15.1V10' },
  gh: { kind: 'stroke', d: 'M4.9 1H15.1A3.9 3.9 0 0 1 19 4.9V15.1A3.9 3.9 0 0 1 15.1 19H4.9A3.9 3.9 0 0 1 1 15.1V4.9A3.9 3.9 0 0 1 4.9 1Z' },
  lb: { kind: 'fill', d: 'M2 5.5H3.7V14.5H2Z' },
  // The bowl's counter is a rounded hole, cut out with the even-odd rule.
  lf: {
    kind: 'fill',
    rule: 'evenodd',
    d: 'M3.55 5.5H4.15A2.85 2.85 0 0 1 7 8.35A2.85 2.85 0 0 1 4.15 11.2H3.55Z M3.7 7.55H4.5A0.8 0.8 0 0 1 5.3 8.35A0.8 0.8 0 0 1 4.5 9.15H3.7Z',
  },
  ul: { kind: 'fill', d: 'M7.9 5.5H9.6V14.5H7.9Z' },
  ub: { kind: 'fill', d: 'M9.45 5.5L11.35 11.1V14.5L9.45 8.9Z' },
  ur: { kind: 'fill', d: 'M11.2 5.5H12.9V14.5H11.2Z' },
  // The Y lives on the parent group below the N stems as a single shape.
  GU: { kind: 'fill', d: 'M13.8 5.5H15.4L15.92 8.6L16.43 5.5H18L16.76 11V14.5H15.07V11Z' },
}

/** Corner radius of a token, as a share of its side. The frame's own ratio, so a token reads as a small frame. */
export const TOKEN_RADIUS = 0.5
