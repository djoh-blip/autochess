/**
 * 10x10 hex board using "odd-r" offset coordinates (odd rows are shifted half a hex to the right).
 * All distance/adjacency math converts to cube coordinates, so rules are consistent across offset rows.
 *
 * Board orientation: the "home" side of a fight is rows 5..9 (row 5 is the front line), the "away"
 * side is rows 0..4. Each player always edits their board in home coordinates; the away team is
 * rotated 180 degrees ((c, r) -> (9 - c, 9 - r)), which preserves hex adjacency because the board
 * has an even number of rows.
 */

export interface Hex {
  col: number;
  row: number;
}

export const BOARD_COLS = 10;
export const BOARD_ROWS = 10;
export const DEPLOY_ROWS = 5;

export function hexKey(h: Hex): string {
  return `${h.col},${h.row}`;
}

export function hexEq(a: Hex, b: Hex): boolean {
  return a.col === b.col && a.row === b.row;
}

export function inBoard(h: Hex, cols = BOARD_COLS, rows = BOARD_ROWS): boolean {
  return h.col >= 0 && h.col < cols && h.row >= 0 && h.row < rows;
}

/** True if the tile is in the home deployment half (rows 5..9). */
export function inHomeHalf(h: Hex, rows = BOARD_ROWS, deployRows = DEPLOY_ROWS): boolean {
  return inBoard(h) && h.row >= rows - deployRows;
}

export function toCube(h: Hex): { x: number; y: number; z: number } {
  const x = h.col - (h.row - (h.row & 1)) / 2;
  const z = h.row;
  return { x, y: -x - z, z };
}

export function fromCube(x: number, _y: number, z: number): Hex {
  return { col: x + (z - (z & 1)) / 2, row: z };
}

export function hexDistance(a: Hex, b: Hex): number {
  const ac = toCube(a);
  const bc = toCube(b);
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
}

const CUBE_DIRS = [
  [1, -1, 0],
  [1, 0, -1],
  [0, 1, -1],
  [-1, 1, 0],
  [-1, 0, 1],
  [0, -1, 1],
] as const;

export function neighbors(h: Hex, cols = BOARD_COLS, rows = BOARD_ROWS): Hex[] {
  const c = toCube(h);
  const out: Hex[] = [];
  for (const [dx, dy, dz] of CUBE_DIRS) {
    const n = fromCube(c.x + dx, c.y + dy, c.z + dz);
    if (inBoard(n, cols, rows)) out.push(n);
  }
  return out;
}

export function allTiles(cols = BOARD_COLS, rows = BOARD_ROWS): Hex[] {
  const out: Hex[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) out.push({ col, row });
  return out;
}

export function homeTiles(cols = BOARD_COLS, rows = BOARD_ROWS, deployRows = DEPLOY_ROWS): Hex[] {
  return allTiles(cols, rows).filter((h) => h.row >= rows - deployRows);
}

/** Rotate a home-side hex to the away side (and back; the map is its own inverse). */
export function rotate(h: Hex, cols = BOARD_COLS, rows = BOARD_ROWS): Hex {
  return { col: cols - 1 - h.col, row: rows - 1 - h.row };
}

export function tilesWithin(center: Hex, radius: number, cols = BOARD_COLS, rows = BOARD_ROWS): Hex[] {
  return allTiles(cols, rows).filter((t) => hexDistance(center, t) <= radius);
}

/** Pixel centre for rendering (pointy-top hexes, odd-r). */
export function hexToPixel(h: Hex, size: number): { x: number; y: number } {
  const w = Math.sqrt(3) * size;
  return { x: w * (h.col + 0.5 * (h.row & 1)) + w / 2, y: size * 1.5 * h.row + size };
}
