import { describe, expect, it } from 'vitest';
import { EnvironmentReturnCode, YEnvironment } from '../../app/lib/core/yasl/environment/environment';
import { YNativeValueWrapper } from '../../app/lib/core/yasl/natives/YNativeValueWrapper';

describe('YEnvironment', () => {
    it('defines and retrieves variables in the current scope', () => {
        const env = new YEnvironment();
        expect(env.define('x', new YNativeValueWrapper(5))).toBe(EnvironmentReturnCode.Success);
        expect(env.get('x')?.get().value).toBe(5);
        expect(env.get('missing')).toBeUndefined();
    });

    it('prevents duplicate definitions in the same scope', () => {
        const env = new YEnvironment();
        env.define('x', new YNativeValueWrapper(1));
        expect(env.define('x', new YNativeValueWrapper(2))).toBe(EnvironmentReturnCode.AlreadyDefined);
        expect(env.get('x')?.get().value).toBe(1);
    });

    it('walks parent scopes during get and mutate', () => {
        const parent = new YEnvironment();
        parent.define('outer', new YNativeValueWrapper(10));

        const child = new YEnvironment();
        child.parent = parent;

        expect(child.get('outer')?.get().value).toBe(10);
        expect(child.mutate('outer', new YNativeValueWrapper(25))).toBe(EnvironmentReturnCode.Success);
        expect(parent.get('outer')?.get().value).toBe(25);
        expect(child.mutate('unknown', new YNativeValueWrapper(1))).toBe(EnvironmentReturnCode.NotDefined);
    });

    it('supports shadowing parent variables without modifying the parent binding', () => {
        const parent = new YEnvironment();
        parent.define('x', new YNativeValueWrapper('outer'));

        const child = new YEnvironment();
        child.parent = parent;
        expect(child.define('x', new YNativeValueWrapper('inner'))).toBe(EnvironmentReturnCode.Success);

        expect(child.get('x')?.get().value).toBe('inner');
        expect(parent.get('x')?.get().value).toBe('outer');

        child.mutate('x', new YNativeValueWrapper('inner-updated'));
        expect(child.get('x')?.get().value).toBe('inner-updated');
        expect(parent.get('x')?.get().value).toBe('outer');
    });
});
