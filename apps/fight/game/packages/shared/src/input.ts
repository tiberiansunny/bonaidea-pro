import { INPUT_BUFFER_FRAMES } from './constants.js';

/**
 * Input bitmask (uint16). Directions are ABSOLUTE screen directions;
 * the engine converts them to forward/back using the fighter's facing.
 */
export const Btn = {
  UP: 1 << 0,
  DOWN: 1 << 1,
  LEFT: 1 << 2,
  RIGHT: 1 << 3,
  HP: 1 << 4,
  LP: 1 << 5,
  HK: 1 << 6,
  LK: 1 << 7,
  BLK: 1 << 8,
  SP: 1 << 9,
} as const;

export type InputBits = number;
export const NEUTRAL: InputBits = 0;

/** Attack buttons that use press-edge buffering (BLK is a hold button). */
export const PRESS_BUTTONS = [Btn.HP, Btn.LP, Btn.HK, Btn.LK, Btn.SP] as const;
export type PressButton = (typeof PRESS_BUTTONS)[number];

/**
 * Numpad notation relative to facing:
 * 7 8 9      7=up-back 8=up 9=up-forward
 * 4 5 6      4=back 5=neutral 6=forward
 * 1 2 3      1=down-back 2=down 3=down-forward
 */
export function relativeDir(bits: InputBits, facing: 1 | -1): number {
  const up = (bits & Btn.UP) !== 0;
  const down = (bits & Btn.DOWN) !== 0;
  let fwd = facing === 1 ? (bits & Btn.RIGHT) !== 0 : (bits & Btn.LEFT) !== 0;
  let back = facing === 1 ? (bits & Btn.LEFT) !== 0 : (bits & Btn.RIGHT) !== 0;
  if (fwd && back) fwd = back = false;
  const v = up && !down ? 1 : down && !up ? -1 : 0;
  const h = fwd ? 1 : back ? -1 : 0;
  return 5 + h + v * 3;
}

export const isDown = (d: number) => d === 1 || d === 2 || d === 3;
export const isUp = (d: number) => d === 7 || d === 8 || d === 9;
export const isFwd = (d: number) => d === 3 || d === 6 || d === 9;
export const isBack = (d: number) => d === 1 || d === 4 || d === 7;

/** Motion tokens: D=any down, F=forward, B=back, N=neutral, U=any up. */
export type MotionToken = 'D' | 'F' | 'B' | 'N' | 'U' | 'DF';

const TOKEN_MATCH: Record<MotionToken, (d: number) => boolean> = {
  D: isDown,
  F: (d) => d === 6,
  B: (d) => d === 4,
  N: (d) => d === 5,
  U: isUp,
  DF: (d) => d === 3,
};

/**
 * Checks whether `history` (oldest → newest numpad dirs, last INPUT_BUFFER_FRAMES frames)
 * contains `seq` as an ordered subsequence of direction changes.
 * Repeated frames are collapsed, so "B, B" must be written as ['B','N','B'].
 */
export function matchMotion(history: readonly number[], seq: readonly MotionToken[]): boolean {
  if (seq.length === 0) return true;
  const collapsed: number[] = [];
  const start = Math.max(0, history.length - INPUT_BUFFER_FRAMES);
  for (let i = start; i < history.length; i++) {
    const d = history[i]!;
    if (collapsed.length === 0 || collapsed[collapsed.length - 1] !== d) collapsed.push(d);
  }
  let k = 0;
  for (const d of collapsed) {
    if (TOKEN_MATCH[seq[k]!](d)) {
      k++;
      if (k === seq.length) return true;
    }
  }
  return false;
}

/** Compact network packet: uint32 frame + uint16 bits = 6 bytes, little endian. */
export function encodeInputPacket(frame: number, bits: InputBits): Uint8Array {
  const buf = new Uint8Array(6);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, frame >>> 0, true);
  dv.setUint16(4, bits & 0xffff, true);
  return buf;
}

export function decodeInputPacket(buf: Uint8Array): { frame: number; bits: InputBits } {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { frame: dv.getUint32(0, true), bits: dv.getUint16(4, true) };
}

/**
 * How many leading tokens of `seq` the recent history already satisfies (0..seq.length).
 * Drives the HUD "input fill" hint; uses the same collapsing rules as matchMotion.
 */
export function motionProgress(history: readonly number[], seq: readonly MotionToken[], window = INPUT_BUFFER_FRAMES): number {
  if (seq.length === 0) return 0;
  const collapsed: number[] = [];
  const start = Math.max(0, history.length - window);
  for (let i = start; i < history.length; i++) {
    const d = history[i]!;
    if (collapsed.length === 0 || collapsed[collapsed.length - 1] !== d) collapsed.push(d);
  }
  // try every start point, keep the best prefix that is still "alive" (ends at the latest direction)
  let best = 0;
  for (let s0 = 0; s0 < collapsed.length; s0++) {
    let k = 0;
    let lastIdx = -1;
    for (let i = s0; i < collapsed.length && k < seq.length; i++) {
      if (TOKEN_MATCH[seq[k]!](collapsed[i]!)) { k++; lastIdx = i; }
    }
    // a partial prefix only counts if nothing unrelated came after its last token
    if (k > best && (k === seq.length || lastIdx >= collapsed.length - 2)) best = k;
  }
  return best;
}
