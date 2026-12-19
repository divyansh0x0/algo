<script lang="ts" setup>
defineProps({
    loading: Boolean,
    hint: {
        type: String,
        default: 'Loading...',
    },
});
</script>

<template>
    <div class="loading-wrapper">
        <div v-if="loading" class="loading-overlay" role="status" aria-live="polite">
            <span class="loading-text">{{ hint }}</span>
        </div>
        <slot v-else />
    </div>
</template>

<style scoped>
.loading-wrapper {
    position: relative;
    height: 100%;
    width: 100%;
    flex: 1;
    overflow: hidden;
}

.loading-overlay {
    position: absolute;
    inset: 0;
    background-color: var(--color-background);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 20;
}

.loading-text {
    font-family: var(--font-sans);
    font-size: 13px;
    color: var(--color-on-surface-variant);
}
</style>
