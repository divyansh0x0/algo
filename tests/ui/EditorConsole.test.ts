import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import EditorConsole from '../../app/components/feature/editor/EditorConsole.vue';

describe('EditorConsole', () => {
    it('renders HTML tags printed via logs as plain escaped text', () => {
        const wrapper = mount(EditorConsole, {
            props: {
                logs: [
                    { text: '<img src=x onerror="alert(1)">', level: 'info', time: '00:00:01' },
                    { text: '<script>window.pwned = true</script>', level: 'error', time: '00:00:02' },
                ],
            },
        });

        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.find('script').exists()).toBe(false);

        const lines = wrapper.findAll('.console-text');
        expect(lines[0]?.text()).toBe('<img src=x onerror="alert(1)">');
        expect(lines[1]?.text()).toBe('<script>window.pwned = true</script>');
        expect(wrapper.find('.console-line-error').exists()).toBe(true);
    });

    it('shows an empty hint and emits clear when Clear is clicked', async () => {
        const emptyWrapper = mount(EditorConsole, { props: { logs: [] } });
        expect(emptyWrapper.text()).toContain('Run code to see output.');

        const filledWrapper = mount(EditorConsole, {
            props: { logs: [{ text: 'hi', level: 'info', time: '00:00:00' }] },
        });
        await filledWrapper.find('button').trigger('click');
        expect(filledWrapper.emitted('clear')).toHaveLength(1);
    });
});
