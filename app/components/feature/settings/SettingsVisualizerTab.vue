<script lang="ts" setup>
import { computed } from 'vue';
import {
    PLAYBACK_SPEED_OPTIONS,
    type VisualizerPreferences,
} from '../../../lib/core/settings';
import FlatSelect from '../../ui/FlatSelect.vue';
import FlatToggle from '../../ui/FlatToggle.vue';

defineProps<{
    visualizer: VisualizerPreferences;
}>();

const emit = defineEmits<{
    (e: 'update:visualizer', patch: Partial<VisualizerPreferences>): void;
}>();

const speedOptions = computed(() => PLAYBACK_SPEED_OPTIONS.map((s) => ({ value: s, label: `${s}x` })));
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Playback</h3>

            <div class="field-row">
                <span class="field-label">Animation speed</span>
                <FlatSelect
                    :model-value="visualizer.speed"
                    :options="speedOptions"
                    label="Animation speed"
                    mono
                    @update:model-value="emit('update:visualizer', { speed: Number($event) })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:visualizer', { reducedMotion: !visualizer.reducedMotion })">
                <span class="field-label">Reduced motion</span>
                <FlatToggle
                    :model-value="visualizer.reducedMotion"
                    aria-label="Reduced motion"
                    @click.stop
                    @update:model-value="emit('update:visualizer', { reducedMotion: $event })"
                />
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Canvas</h3>

            <div class="toggle-row" @click="emit('update:visualizer', { showArrayIndices: !visualizer.showArrayIndices })">
                <span class="field-label">Show array indices</span>
                <FlatToggle
                    :model-value="visualizer.showArrayIndices"
                    aria-label="Show array indices"
                    @click.stop
                    @update:model-value="emit('update:visualizer', { showArrayIndices: $event })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:visualizer', { showDebugHud: !visualizer.showDebugHud })">
                <span class="field-label">Show debug HUD (FPS and camera)</span>
                <FlatToggle
                    :model-value="visualizer.showDebugHud"
                    aria-label="Show debug HUD"
                    @click.stop
                    @update:model-value="emit('update:visualizer', { showDebugHud: $event })"
                />
            </div>
        </section>
    </div>
</template>

<style scoped>
.settings-section {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-lg);
}

.group {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.group-title {
    margin: 0 0 6px;
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.field-row,
.toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    min-height: 48px;
    padding: 4px 0;
}

.toggle-row {
    cursor: pointer;
}

.field-label {
    font-size: var(--font-size-base);
    color: var(--color-on-surface);
}
</style>
