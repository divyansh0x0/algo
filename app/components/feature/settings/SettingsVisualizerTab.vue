<script lang="ts" setup>
import {
    PLAYBACK_SPEED_OPTIONS,
    type VisualizerPreferences,
} from '../../../lib/core/settings';

defineProps<{
    visualizer: VisualizerPreferences;
}>();

const emit = defineEmits<{
    (e: 'update:visualizer', patch: Partial<VisualizerPreferences>): void;
}>();
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Playback</h3>

            <label class="field-row">
                <span class="field-label">Animation speed</span>
                <select
                    class="select-input mono"
                    :value="visualizer.speed"
                    @change="emit('update:visualizer', { speed: Number(($event.target as HTMLSelectElement).value) })"
                >
                    <option v-for="s in PLAYBACK_SPEED_OPTIONS" :key="s" :value="s">
                        {{ s }}x
                    </option>
                </select>
            </label>

            <label class="toggle-row">
                <span class="field-label">Reduced motion</span>
                <input
                    type="checkbox"
                    :checked="visualizer.reducedMotion"
                    @change="emit('update:visualizer', { reducedMotion: ($event.target as HTMLInputElement).checked })"
                >
            </label>
        </section>

        <section class="group">
            <h3 class="group-title">Canvas</h3>

            <label class="toggle-row">
                <span class="field-label">Show array indices</span>
                <input
                    type="checkbox"
                    :checked="visualizer.showArrayIndices"
                    @change="emit('update:visualizer', { showArrayIndices: ($event.target as HTMLInputElement).checked })"
                >
            </label>

            <label class="toggle-row">
                <span class="field-label">Show debug HUD (FPS and camera)</span>
                <input
                    type="checkbox"
                    :checked="visualizer.showDebugHud"
                    @change="emit('update:visualizer', { showDebugHud: ($event.target as HTMLInputElement).checked })"
                >
            </label>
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
    gap: var(--spacing-sm);
}

.group-title {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-on-surface-variant);
}

.field-row,
.toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    padding: 4px 0;
}

.toggle-row {
    cursor: pointer;
}

.field-label {
    font-size: 13px;
    color: var(--color-on-surface);
}

.select-input {
    padding: 5px 8px;
    border: none;
    border-radius: 4px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    font-size: 13px;
    cursor: pointer;
}

.select-input.mono {
    font-family: var(--font-mono);
}

.toggle-row input[type="checkbox"] {
    width: 16px;
    height: 16px;
    accent-color: var(--accent);
    cursor: pointer;
}
</style>
