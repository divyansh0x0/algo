<script lang="ts" setup>
import BaseButton from '../base/BaseButton.vue';
import BaseIcon from '../base/BaseIcon.vue';
import FlatTooltip from './FlatTooltip.vue';

defineOptions({
    inheritAttrs: false,
});

defineProps({
    icon: { type: String, required: false, default: '' },
    variant: { type: String as PropType<'primary' | 'secondary' | 'ghost'>, default: 'secondary' },
    disabled: { type: Boolean, default: false },
    tooltip: { type: String, required: false, default: '' },
    tooltipPosition: { type: String as PropType<'top' | 'bottom'>, default: 'bottom' },
});
</script>

<template>
    <FlatTooltip v-if="tooltip" :text="tooltip" :position="tooltipPosition">
        <template #default="{ tooltipId }">
            <BaseButton
                :class="['flat-button', `flat-button-${variant}`]"
                :disabled="disabled"
                :aria-describedby="tooltipId"
                v-bind="$attrs"
            >
                <BaseIcon v-if="icon" :name="icon" class="flat-button-icon" />
                <slot />
            </BaseButton>
        </template>
    </FlatTooltip>
    <BaseButton
        v-else
        :class="['flat-button', `flat-button-${variant}`]"
        :disabled="disabled"
        v-bind="$attrs"
    >
        <BaseIcon v-if="icon" :name="icon" class="flat-button-icon" />
        <slot />
    </BaseButton>
</template>

<style scoped>
.flat-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px 12px;
    border: none;
    border-radius: 6px;
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
    font-weight: 500;
    background-color: transparent;
    color: var(--color-on-surface);
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease),
        opacity var(--transition-speed) var(--transition-ease);
}

.flat-button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.flat-button-primary {
    background-color: var(--accent);
    color: var(--on-accent);
}

.flat-button-primary:hover:not(:disabled) {
    background-color: var(--accent-hover);
}

.flat-button-primary:active:not(:disabled) {
    background-color: var(--accent-active);
}

.flat-button-secondary {
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
}

.flat-button-secondary:hover:not(:disabled) {
    background-color: var(--color-surface-active);
}

.flat-button-secondary:active:not(:disabled) {
    background-color: var(--color-border);
}

.flat-button-ghost {
    background-color: transparent;
    color: var(--color-on-surface-variant);
    padding: 6px 8px;
}

.flat-button-ghost:hover:not(:disabled) {
    background-color: var(--color-surface-hover);
    color: var(--color-on-surface);
}

.flat-button-ghost:active:not(:disabled) {
    background-color: var(--color-surface-active);
}

.flat-button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.flat-button-icon {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
}
</style>
