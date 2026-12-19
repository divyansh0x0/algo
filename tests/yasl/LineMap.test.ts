import { describe, expect, it } from 'vitest';
import { LineMap } from '../../app/lib/core/LineMap';

describe('LineMap', () => {
    it('starts line 0 at offset 0 for an empty map', () => {
        const map = new LineMap();
        expect(map.getLine(0)).toBe(0);
        expect(map.indexToLineCol(0)).toEqual([0, 0]);
    });

    it('maps offsets across multiple lines accurately', () => {
        const map = new LineMap();
        // "abc\ndef\ng" -> line 0: 0..3, line 1: 4..7, line 2: 8
        map.push(4);
        map.push(8);

        expect(map.getLine(0)).toBe(0);
        expect(map.getLine(2)).toBe(0);
        expect(map.getLine(3)).toBe(0);
        expect(map.getLine(4)).toBe(1);
        expect(map.getLine(7)).toBe(1);
        expect(map.getLine(8)).toBe(2);
        expect(map.getLine(50)).toBe(2);

        expect(map.indexToLineCol(0)).toEqual([0, 0]);
        expect(map.indexToLineCol(2)).toEqual([0, 2]);
        expect(map.indexToLineCol(4)).toEqual([1, 0]);
        expect(map.indexToLineCol(6)).toEqual([1, 2]);
        expect(map.indexToLineCol(8)).toEqual([2, 0]);
        expect(map.indexToLineCol(12)).toEqual([2, 4]);
    });

    it('clamps negative offsets to line 0 and column 0', () => {
        const map = new LineMap();
        map.push(5);
        expect(map.getLine(-10)).toBe(0);
        expect(map.indexToLineCol(-5)).toEqual([0, 0]);
    });

    it('handles CRLF line boundaries pushed after \\r\\n', () => {
        const map = new LineMap();
        // "a\r\nb" -> line 0 starts at 0, line 1 starts at 3
        map.push(3);
        expect(map.getLine(0)).toBe(0);
        expect(map.getLine(2)).toBe(0);
        expect(map.getLine(3)).toBe(1);
        expect(map.indexToLineCol(3)).toEqual([1, 0]);
    });
});
