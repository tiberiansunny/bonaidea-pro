import { describe, expect, it } from 'vitest';
import { Btn, decodeInputPacket, encodeInputPacket, matchMotion, relativeDir } from '../src/input.js';
import { INPUT_BUFFER_FRAMES } from '../src/constants.js';

describe('input', () => {
  it('converts absolute directions to numpad relative to facing', () => {
    expect(relativeDir(0, 1)).toBe(5);
    expect(relativeDir(Btn.RIGHT, 1)).toBe(6);
    expect(relativeDir(Btn.RIGHT, -1)).toBe(4);
    expect(relativeDir(Btn.DOWN | Btn.RIGHT, 1)).toBe(3);
    expect(relativeDir(Btn.DOWN | Btn.LEFT, 1)).toBe(1);
    expect(relativeDir(Btn.UP | Btn.LEFT, -1)).toBe(9);
    expect(relativeDir(Btn.LEFT | Btn.RIGHT, 1)).toBe(5); // SOCD → neutral
  });

  it('matches D,F through the diagonal and with noise', () => {
    expect(matchMotion([5, 5, 2, 2, 3, 6, 6], ['D', 'F'])).toBe(true);
    expect(matchMotion([5, 2, 5, 6], ['D', 'F'])).toBe(true);
    expect(matchMotion([6, 6, 2, 2], ['D', 'F'])).toBe(false);
  });

  it('B,B requires a release in between', () => {
    expect(matchMotion([4, 4, 4, 4], ['B', 'N', 'B'])).toBe(false);
    expect(matchMotion([4, 4, 5, 4], ['B', 'N', 'B'])).toBe(true);
  });

  it('only looks at the last INPUT_BUFFER_FRAMES frames', () => {
    const old = [2, 2, ...new Array(INPUT_BUFFER_FRAMES).fill(5), 6];
    expect(matchMotion(old, ['D', 'F'])).toBe(false);
  });

  it('round-trips a 6-byte packet', () => {
    const bits = Btn.LEFT | Btn.HP | Btn.SP;
    const pkt = encodeInputPacket(123456, bits);
    expect(pkt.byteLength).toBe(6);
    expect(decodeInputPacket(pkt)).toEqual({ frame: 123456, bits });
  });
});
