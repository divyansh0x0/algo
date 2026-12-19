import { describe, expect, it } from 'vitest';
import { AABB, Color, Easings, lerp, lerpColor, MathUtils, Vector2D } from '../../app/lib/core/engine/utils';

describe('Vector2D', () => {
    it('supports add, subtract, dot, and length operations', () => {
        const a = new Vector2D(3, 4);
        const b = new Vector2D(1, 2);

        expect(a.length()).toBe(5);
        expect(a.add(b)).toEqual(new Vector2D(4, 6));
        expect(a.subtract(b)).toEqual(new Vector2D(2, 2));
        expect(a.dot(b)).toBe(11);
    });

    it('treats explicit scale_y of 0 properly instead of copying x scale', () => {
        const v = new Vector2D(4, 5);
        expect(v.scale(2)).toEqual(new Vector2D(8, 10));
        expect(v.scale(2, 0)).toEqual(new Vector2D(8, 0));

        v.scale_self(3, 0);
        expect(v).toEqual(new Vector2D(12, 0));
    });
});

describe('AABB', () => {
    it('checks point containment inclusively on edges', () => {
        const box = AABB.fromRect(0, 0, 10, 10);
        expect(box.containsPoint(new Vector2D(0, 0))).toBe(true);
        expect(box.containsPoint(new Vector2D(10, 10))).toBe(true);
        expect(box.containsPoint(new Vector2D(11, 5))).toBe(false);
    });

    it('detects intersections symmetrically using absolute distance', () => {
        const a = AABB.fromRect(0, 0, 10, 10);
        const farRightBelow = AABB.fromRect(20, 20, 10, 10);
        const overlapping = AABB.fromRect(5, 5, 10, 10);

        expect(a.intersectsAABB(farRightBelow)).toBe(false);
        expect(farRightBelow.intersectsAABB(a)).toBe(false);
        expect(a.intersectsAABB(overlapping)).toBe(true);
        expect(overlapping.intersectsAABB(a)).toBe(true);
    });
});

describe('Color', () => {
    it('clamps alpha to 0..1 and formats hex for opaque and transparent values', () => {
        const c = new Color(255, 0, 128, 1);
        expect(c.hex).toBe('#ff0080');

        c.a = 0;
        expect(c.a).toBe(0);
        expect(c.hex).toBe('#ff008000');

        c.a = 2;
        expect(c.a).toBe(1);
        expect(c.hex).toBe('#ff0080');

        const fromHex = new Color('#0f8');
        expect(fromHex.r).toBe(0);
        expect(fromHex.g).toBe(255);
        expect(fromHex.b).toBe(136);
    });
});

describe('Easings, Lerp, and MathUtils', () => {
    it('keeps easeInOutCubic and easeInOutQuad continuous at t = 0.5', () => {
        expect(Easings.easeInOutCubic(0)).toBe(0);
        expect(Easings.easeInOutCubic(0.5)).toBeCloseTo(0.5, 5);
        expect(Easings.easeInOutCubic(0.51)).toBeGreaterThan(0.5);
        expect(Easings.easeInOutCubic(1)).toBe(1);

        expect(Easings.easeInOutQuad(0)).toBe(0);
        expect(Easings.easeInOutQuad(0.5)).toBeCloseTo(0.5, 5);
        expect(Easings.easeInOutQuad(0.51)).toBeGreaterThan(0.5);
        expect(Easings.easeInOutQuad(1)).toBe(1);
    });

    it('interpolates numbers and colors via lerp and lerpColor', () => {
        expect(lerp(0, 100, 0.25)).toBe(25);

        const out = new Color(0, 0, 0, 0);
        lerpColor(out, new Color(0, 0, 0, 0), new Color(200, 100, 50, 1), 0.5);
        expect(out.r).toBe(100);
        expect(out.g).toBe(50);
        expect(out.b).toBe(25);
        expect(out.a).toBeCloseTo(0.5, 2);
    });

    it('clamps, rounds, and equates floats via MathUtils', () => {
        expect(MathUtils.clamp(15, 0, 10)).toBe(10);
        expect(MathUtils.roundedClamp(2.6, 0, 5)).toBe(3);
        expect(MathUtils.equateFloats(1.01, 1.02)).toBe(true);
        expect(MathUtils.round(3.14159, 2)).toBe(3.14);
    });
});
