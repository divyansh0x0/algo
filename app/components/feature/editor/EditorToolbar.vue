<script lang="ts" setup>
import FlatButton from '../../ui/FlatButton.vue';

const emit = defineEmits(['run']);

function handleRun() {
    emit('run');
}
</script>

<template>
    <div class="editor-toolbar">
        <div class="toolbar-group">
            <FlatButton variant="primary" icon="play" @click="handleRun">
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
</template>

<style scoped>
.editor-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) var(--spacing-md);
    background-color: var(--color-surface);
    flex-shrink: 0;
}

.toolbar-group {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
}
</style>
