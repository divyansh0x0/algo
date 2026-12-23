<script lang="ts" setup>
import { computed, ref } from 'vue';
import {
    detectKeybindingConflicts,
    eventToShortcutString,
    formatShortcutLabel,
    getEffectiveBinding,
    KEYBINDING_ACTIONS,
    KEYBINDING_PRESET_OPTIONS,
    type KeybindingPresetId,
} from '../../../lib/core/settings';
import FlatButton from '../../ui/FlatButton.vue';

const props = defineProps<{
    preset: KeybindingPresetId;
    overrides: Record<string, string>;
}>();

const emit = defineEmits<{
    (e: 'update:preset', preset: KeybindingPresetId): void;
    (e: 'set-override', actionId: string, shortcut: string): void;
    (e: 'clear-override', actionId: string): void;
    (e: 'reset-keys'): void;
}>();

const recordingActionId = ref<string | null>(null);

const conflicts = computed(() => detectKeybindingConflicts(props.preset, props.overrides));
const conflictActionIds = computed(() => {
    const ids = new Set<string>();
    for (const conflict of conflicts.value) {
        for (const id of conflict.actionIds) {
            ids.add(id);
        }
    }
    return ids;
});

function startRecording(actionId: string) {
    recordingActionId.value = recordingActionId.value === actionId ? null : actionId;
}

function handleRecordKeydown(event: KeyboardEvent, actionId: string) {
    event.preventDefault();
    event.stopPropagation();

    if (event.code === 'Escape') {
        recordingActionId.value = null;
        return;
    }

    const shortcut = eventToShortcutString(event);
    if (!shortcut) return;

    emit('set-override', actionId, shortcut);
    recordingActionId.value = null;
}

function hasOverride(actionId: string): boolean {
    return typeof props.overrides[actionId] === 'string';
}
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <div class="group-header">
                <h3 class="group-title">Keybinding Preset</h3>
                <FlatButton variant="secondary" @click="emit('reset-keys')">Reset Keys</FlatButton>
            </div>
            <div class="segmented-row">
                <FlatButton
                    v-for="item in KEYBINDING_PRESET_OPTIONS"
                    :key="item.id"
                    :variant="preset === item.id ? 'primary' : 'secondary'"
                    @click="emit('update:preset', item.id)"
                >
                    {{ item.label }}
                </FlatButton>
            </div>
        </section>

        <p v-if="conflicts.length > 0" class="conflict-note" role="alert">
            Conflict detected: {{ conflicts.map((c) => formatShortcutLabel(c.shortcut)).join(', ') }}
        </p>

        <section class="group">
            <h3 class="group-title">Shortcuts</h3>
            <p class="hint">Click a shortcut and press a new key combination. Press Escape to cancel.</p>

            <div class="key-list">
                <div
                    v-for="action in KEYBINDING_ACTIONS"
                    :key="action.id"
                    class="key-row"
                    :class="{ conflict: conflictActionIds.has(action.id) }"
                >
                    <span class="action-label">{{ action.label }}</span>
                    <div class="binding-controls">
                        <button
                            type="button"
                            class="key-button"
                            :class="{ recording: recordingActionId === action.id }"
                            :aria-label="`Rebind ${action.label}`"
                            @click="startRecording(action.id)"
                            @keydown="recordingActionId === action.id ? handleRecordKeydown($event, action.id) : undefined"
                            @blur="recordingActionId === action.id ? recordingActionId = null : undefined"
                        >
                            {{ recordingActionId === action.id ? 'Press keys...' : formatShortcutLabel(getEffectiveBinding(action, preset, overrides)) }}
                        </button>
                        <FlatButton
                            v-if="hasOverride(action.id)"
                            variant="ghost"
                            icon="reset"
                            :aria-label="`Reset ${action.label}`"
                            tooltip="Reset shortcut"
                            @click="emit('clear-override', action.id)"
                        />
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped>
.settings-section {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-md);
}

.group {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
}

.group-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.group-title {
    margin: 0 0 6px;
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.segmented-row {
    display: flex;
    gap: var(--spacing-xs);
}

.hint {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
}

.conflict-note {
    margin: 0;
    padding: 8px 10px;
    border-radius: 6px;
    background-color: var(--color-surface-container-high);
    color: var(--color-error);
    font-size: var(--font-size-xs);
}

.key-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.key-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-sm);
    min-height: 48px;
    padding: 6px 10px;
    border-radius: 6px;
    background-color: var(--color-surface-container-high);
}

.key-row.conflict {
    outline: 1px solid var(--color-error);
}

.action-label {
    font-size: var(--font-size-base);
    color: var(--color-on-surface);
}

.binding-controls {
    display: flex;
    align-items: center;
    gap: 4px;
}

.key-button {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    min-height: 36px;
    padding: 4px 10px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    cursor: pointer;
}

.key-button.recording {
    background-color: var(--accent);
    color: var(--on-accent);
}
</style>
