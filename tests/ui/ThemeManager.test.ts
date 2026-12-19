import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeManager, ThemeMode } from '../../app/lib/core/engine/theme/ThemeManager';

describe('ThemeManager', () => {
    afterEach(() => {
        ThemeManager.setThemeMode(ThemeMode.LIGHT);
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('switches between LIGHT and DARK and updates document dataset', () => {
        const listener = vi.fn();
        const unsubscribe = ThemeManager.subscribe(listener);

        ThemeManager.setThemeMode(ThemeMode.DARK);
        expect(ThemeManager.getThemeType()).toBe('dark');
        expect(document.documentElement.dataset.theme).toBe('dark');
        expect(listener).toHaveBeenCalledTimes(1);

        ThemeManager.setThemeMode(ThemeMode.LIGHT);
        expect(ThemeManager.getThemeType()).toBe('light');
        expect(document.documentElement.dataset.theme).toBe('light');
        expect(listener).toHaveBeenCalledTimes(2);

        unsubscribe();
        ThemeManager.setThemeMode(ThemeMode.DARK);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('detaches old matchMedia listeners when leaving AUTO mode', () => {
        const addEventListener = vi.fn();
        const removeEventListener = vi.fn();
        let changeHandler: ((event: MediaQueryListEvent) => void) | null = null;

        vi.stubGlobal('matchMedia', vi.fn(() => ({
            matches: false,
            addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
                changeHandler = cb;
                addEventListener(_type, cb);
            },
            removeEventListener,
        })));

        ThemeManager.setThemeMode(ThemeMode.AUTO);
        expect(ThemeManager.getThemeType()).toBe('light');
        expect(addEventListener).toHaveBeenCalledTimes(1);

        ThemeManager.setThemeMode(ThemeMode.DARK);
        expect(removeEventListener).toHaveBeenCalledTimes(1);

        // Stale listener must not override manual DARK selection.
        changeHandler?.({ matches: false } as MediaQueryListEvent);
        expect(ThemeManager.getThemeType()).toBe('dark');
    });
});
