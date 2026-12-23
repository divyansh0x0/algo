<script lang="ts" setup>
import { ref, useId } from 'vue';

const props = defineProps({
    text: { type: String, required: false, default: '' },
    position: { type: String as PropType<'top' | 'bottom'>, default: 'bottom' },
    disabled: { type: Boolean, default: false },
});

const visible = ref(false);
const tooltipId = useId();

function show() {
    if (!props.disabled && props.text.trim() !== '') {
        visible.value = true;
    }
}

function hide() {
    visible.value = false;
}
</script>

<template>
    <span
        v-if="text"
        class="flat-tooltip-anchor"
        @mouseenter="show"
        @mouseleave="hide"
        @focusin="show"
        @focusout="hide"
        @keydown.escape="hide"
    >
        <slot :tooltip-id="tooltipId" />
        <span
            v-if="visible"
            :id="tooltipId"
            role="tooltip"
            :class="['flat-tooltip-bubble', `flat-tooltip-${position}`]"
        >
            {{ text }}
        </span>
    </span>
    <slot v-else />
</template>

<style scoped>
.flat-tooltip-anchor {
    position: relative;
    display: inline-flex;
    align-items: center;
}

.flat-tooltip-bubble {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    z-index: 300;
    padding: 4px 8px;
    border-radius: 4px;
    background-color: var(--color-on-background);
    color: var(--color-background);
    font-family: var(--font-sans);
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
    transition: opacity var(--transition-speed) var(--transition-ease);
}

.flat-tooltip-bottom {
    top: calc(100% + 6px);
}

.flat-tooltip-top {
    bottom: calc(100% + 6px);
}

@media (prefers-reduced-motion: reduce) {
    .flat-tooltip-bubble {
        transition: none;
    }
}
</style>
