import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import EditorToolbar from '../../app/components/feature/editor/EditorToolbar.vue';

describe('EditorToolbar playback controls', () => {
    it('emits run when Run button is clicked and renders playback slots', async () => {
        const wrapper = mount(EditorToolbar, {
            slots: {
                playback: '<button class="step-btn">Step</button>',
                speed: '<span class="speed-label">1x</span>',
            },
        });

        expect(wrapper.find('.step-btn').exists()).toBe(true);
        expect(wrapper.find('.speed-label').text()).toBe('1x');

        await wrapper.find('button').trigger('click');
        expect(wrapper.emitted('run')).toHaveLength(1);
    });
});
