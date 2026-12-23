<script lang="ts" setup>
</script>

<template>
    <header class="app-header">
        <div class="header-brand">
            <h1 class="header-title">Algo</h1>
        </div>

        <div class="header-controls">
            <slot name="controls" />
            <slot name="settings" />
        </div>
    </header>
</template>

<style scoped>
.app-header {
    height: 44px;
    background-color: var(--color-surface);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 var(--spacing-md);
    flex-shrink: 0;
    z-index: 100;
}

.header-brand {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
}

.header-title {
    font-family: var(--font-sans);
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
    margin: 0;
}

.header-controls {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
}
</style>
