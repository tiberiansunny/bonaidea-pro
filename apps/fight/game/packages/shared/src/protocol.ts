import type { Slot } from './types.js';

/** Max people in one lobby (players + spectators). */
export const ROOM_CAPACITY = 8;
export const RECONNECT_WINDOW_MS = 15_000;
export const INPUT_BATCH = 2; // frames per network message (30 msg/s per player)
export const HASH_EVERY = 120;
export const AVATAR_MAX_CHARS = 48_000; // data URL of a ~128 px stylised face (WebP/PNG)
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type RoomMode = 'tournament' | 'koth';
export type RoomPhase = 'lobby' | 'intermission' | 'match' | 'results';

export interface MemberInfo {
  id: string;
  name: string;
  char: string;
  host: boolean;
  online: boolean;
  wins: number; // match wins in this room session
}

export interface BracketMatch {
  a: string | null; // member id, null = bye / TBD
  b: string | null;
  winner: string | null;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  mode: RoomMode;
  members: MemberInfo[];
  bracket: BracketMatch[][] | null; // rounds → matches
  queue: string[]; // koth order
  current: { p1: string; p2: string } | null;
  champion: string | null;
  matchNo: number;
}

export interface MatchStartMsg {
  t: 'matchStart';
  matchId: number;
  p1: string;
  p2: string;
  chars: [string, string];
  seed: number;
  delay: number; // input delay frames
}

export type ClientMsg =
  | { t: 'hello'; pid: string; name: string; char: string; avatar?: string }
  | { t: 'avatar'; avatar: string | null }
  | { t: 'pick'; char: string }
  | { t: 'name'; name: string }
  | { t: 'mode'; mode: RoomMode }
  | { t: 'start' }
  | { t: 'toLobby' }
  | { t: 'ping'; c: number }
  | { t: 'rtt'; ms: number }
  | { t: 'hash'; matchId: number; f: number; h: number }
  | { t: 'result'; matchId: number; winner: Slot | 'draw' }
  | { t: 'kick'; id: string };

export type ServerMsg =
  | { t: 'welcome'; you: string; room: RoomSnapshot }
  | { t: 'room'; room: RoomSnapshot }
  | MatchStartMsg
  | { t: 'matchEnd'; matchId: number; winner: string | null; forfeit: boolean }
  | { t: 'pong'; c: number }
  | { t: 'avatar'; id: string; avatar: string | null }
  | { t: 'peer'; id: string; online: boolean }
  | { t: 'desync'; matchId: number; f: number }
  | { t: 'error'; code: 'full' | 'bad' | 'kicked'; msg: string };

/** Binary input batch: u8 type(1) | u8 slot | u32 startFrame | u16 count | u16 bits × count. */
export const BIN_INPUT = 1;

export function encodeInputs(slot: Slot, startFrame: number, bits: readonly number[]): Uint8Array {
  const buf = new Uint8Array(8 + bits.length * 2);
  const dv = new DataView(buf.buffer);
  dv.setUint8(0, BIN_INPUT);
  dv.setUint8(1, slot);
  dv.setUint32(2, startFrame >>> 0, true);
  dv.setUint16(6, bits.length, true);
  bits.forEach((b, i) => dv.setUint16(8 + i * 2, b & 0xffff, true));
  return buf;
}

export function decodeInputs(data: ArrayBuffer | Uint8Array): { slot: Slot; start: number; bits: number[] } | null {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (u8.byteLength < 8) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint8(0) !== BIN_INPUT) return null;
  const slot = dv.getUint8(1);
  if (slot !== 0 && slot !== 1) return null;
  const count = dv.getUint16(6, true);
  if (u8.byteLength < 8 + count * 2) return null;
  const bits: number[] = [];
  for (let i = 0; i < count; i++) bits.push(dv.getUint16(8 + i * 2, true));
  return { slot, start: dv.getUint32(2, true), bits };
}

/** Input delay from round-trip time: one-way latency in frames + 1 safety frame, clamped 2..7. */
export function delayForRtt(rttMs: number): number {
  return Math.max(2, Math.min(7, Math.ceil(rttMs / 2 / (1000 / 60)) + 1));
}

export function randomRoomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += ROOM_CODE_ALPHABET[Math.floor(rand() * ROOM_CODE_ALPHABET.length)];
  return s;
}

export function normalizeRoomCode(s: string): string | null {
  const c = s.trim().toUpperCase();
  return /^[A-Z0-9]{4}$/.test(c) ? c : null;
}

export function validAvatar(a: unknown): string | null {
  if (typeof a !== 'string' || a.length > AVATAR_MAX_CHARS) return null;
  return /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(a) ? a : null;
}
