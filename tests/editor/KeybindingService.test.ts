import { describe, expect, it } from 'vitest';
import {
    CaretMovementDirection,
    KeybindingService,
    Keymap,
    TextUnit,
} from '../../app/lib/core/editor/services/events/keys/KeybindingService';

describe('Keymap and KeybindingService', () => {
    const service = new KeybindingService();

    it('resolves printable characters and AltGr symbols', () => {
        expect(service.resolve(false, false, false, false, 'KeyA', 'a')).toEqual({
            type: 'insertChar',
            text: 'a',
        });
        expect(service.resolve(false, false, true, false, 'KeyA', 'A')).toEqual({
            type: 'insertChar',
            text: 'A',
        });
        // AltGr arrives as ctrlKey + altKey without metaKey.
        expect(service.resolve(true, true, false, false, 'KeyQ', '@')).toEqual({
            type: 'insertChar',
            text: '@',
        });
    });

    it('ignores standalone modifier and lock keys', () => {
        for (const key of ['Shift', 'Control', 'Meta', 'Alt', 'AltGraph', 'CapsLock', 'Escape']) {
            expect(service.resolve(false, false, false, false, key, key)).toBeUndefined();
        }
    });

    it('resolves Ctrl, Meta, and Shift shortcuts including undo, redo, and navigation', () => {
        expect(service.resolve(true, false, false, false, 'KeyZ', 'z')).toEqual({ type: 'undo' });
        expect(service.resolve(false, false, false, true, 'KeyZ', 'z')).toEqual({ type: 'undo' });
        expect(service.resolve(true, false, true, false, 'KeyZ', 'Z')).toEqual({ type: 'redo' });
        expect(service.resolve(false, false, true, true, 'KeyZ', 'Z')).toEqual({ type: 'redo' });
        expect(service.resolve(true, false, false, false, 'KeyA', 'a')).toEqual({ type: 'selectAll' });
        expect(service.resolve(false, false, false, false, 'Home', 'Home')).toEqual({
            type: 'move',
            direction: CaretMovementDirection.LINE_START,
        });
        expect(service.resolve(false, false, true, false, 'End', 'End')).toEqual({
            type: 'move',
            direction: CaretMovementDirection.LINE_END,
            extendsSelection: true,
        });
        expect(service.resolve(false, false, false, false, 'PageDown', 'PageDown')).toEqual({
            type: 'move',
            direction: CaretMovementDirection.PAGE_DOWN,
        });
        expect(service.resolve(true, false, false, false, 'Backspace', 'Backspace')).toEqual({
            type: 'deleteLeft',
            unit: TextUnit.WORD,
        });
        expect(service.resolve(true, false, false, false, 'Slash', '/')).toEqual({
            type: 'toggleComment',
        });
        expect(service.resolve(true, false, false, false, 'KeyF', 'f')).toEqual({
            type: 'find',
        });
        expect(service.resolve(true, false, false, false, 'KeyH', 'h')).toEqual({
            type: 'replace',
        });
    });

    it('returns unknown intent for unbound modifier combinations', () => {
        expect(service.resolve(true, false, false, false, 'KeyP', 'p')).toEqual({
            type: 'unknown',
            command: 'Ctrl+KeyP',
        });
        expect(new Keymap().resolve('Missing')).toBeUndefined();
    });
});
