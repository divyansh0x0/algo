<script lang="ts" setup>
import FlatButton from '../../ui/FlatButton.vue';

defineProps({
    runTooltip: {
        type: String,
        required: false,
        default: 'Run code',
    },
});

const emit = defineEmits(['run']);

function handleRun() {
    emit('run');
}
</script>

<template>
    <div class="editor-toolbar">
        <div class="toolbar-row">
            <div class="toolbar-group">
                <FlatButton
                    variant="primary"
                    icon="play"
                    :tooltip="runTooltip"
                    @click="handleRun"
                >
                    Run
                </FlatButton>
                <slot name="playback" />
            </div>

            <div class="toolbar-group">
                <slot name="speed" />
                <slot name="settings" />
                <slot name="extra" />
            </div>
        </div>

        <div v-if="$slots.seek" class="toolbar-seek">
            <slot name="seek" />
        </div>
    </div>
</template>

<style scoped>
.editor-toolbar {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
    padding: var(--spacing-sm) var(--spacing-md);
    background-color: var(--color-surface);
    flex-shrink: 0;
}

.toolbar-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--spacing-sm);
}

.toolbar-group {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
}

.toolbar-seek {
    display: flex;
    align-items: center;
    width: 100%;
}
</style>
