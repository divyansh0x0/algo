<script lang="ts" setup>
const props = defineProps({
    modelValue: { type: Boolean, required: true },
    disabled: { type: Boolean, default: false },
    ariaLabel: { type: String, required: false, default: '' },
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void;
}>();

function toggle() {
    if (props.disabled) return;
    emit('update:modelValue', !props.modelValue);
}
</script>

<template>
    <button
        type="button"
        role="switch"
        class="flat-toggle"
        :class="{ checked: modelValue }"
        :aria-checked="modelValue"
        :aria-label="ariaLabel || undefined"
        :disabled="disabled"
        @click="toggle"
    >
        <span class="toggle-track">
            <span class="toggle-thumb" />
        </span>
    </button>
</template>

<style scoped>
.flat-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 36px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    flex-shrink: 0;
}

.flat-toggle:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    border-radius: 999px;
}

.flat-toggle:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.toggle-track {
    position: relative;
    display: inline-flex;
    align-items: center;
    width: 44px;
    height: 24px;
    border-radius: 999px;
    background-color: var(--color-surface-container-highest);
    transition: background-color var(--transition-speed) var(--transition-ease);
}

.flat-toggle.checked .toggle-track {
    background-color: var(--accent);
}

.toggle-thumb {
    position: absolute;
    left: 4px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background-color: var(--color-on-surface-variant);
    transform: translateX(0);
    transition: transform var(--spring-duration) var(--spring-ease),
        width var(--spring-exit-duration) var(--spring-ease),
        height var(--spring-exit-duration) var(--spring-ease),
        background-color var(--transition-speed) var(--transition-ease);
}

.flat-toggle.checked .toggle-thumb {
    width: 18px;
    height: 18px;
    background-color: var(--on-accent);
    transform: translateX(18px);
}

@media (max-width: 640px) {
    .flat-toggle {
        min-width: 52px;
        min-height: 44px;
    }

    .toggle-track {
        width: 52px;
        height: 32px;
    }

    .toggle-thumb {
        left: 6px;
        width: 18px;
        height: 18px;
    }

    .flat-toggle.checked .toggle-thumb {
        width: 24px;
        height: 24px;
        transform: translateX(18px);
    }
}
</style>
