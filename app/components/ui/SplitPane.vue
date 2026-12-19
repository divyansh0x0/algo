<script lang="ts" setup>
import { computed, onUnmounted, ref } from 'vue';

const props = defineProps({
    orientation: {
        type: String as PropType<'horizontal' | 'vertical'>,
        default: 'horizontal',
    },
    initialPercent: {
        type: Number,
        default: 50,
    },
    minPercent: {
        type: Number,
        default: 20,
    },
    maxPercent: {
        type: Number,
        default: 80,
    },
});

const container = ref<HTMLDivElement | null>(null);
const splitPercent = ref(clampPercent(props.initialPercent));
const isDragging = ref(false);

const isVertical = computed(() => props.orientation === 'vertical');

const firstPaneStyle = computed(() => ({
    flexBasis: `${splitPercent.value}%`,
}));

const secondPaneStyle = computed(() => ({
    flexBasis: `${100 - splitPercent.value}%`,
}));

function clampPercent(value: number): number {
    return Math.max(props.minPercent, Math.min(props.maxPercent, value));
}

function updateFromPointer(clientX: number, clientY: number): void {
    if (!container.value) return;
    const rect = container.value.getBoundingClientRect();

    if (isVertical.value) {
        if (rect.height <= 0) return;
        const clamped = Math.max(rect.top, Math.min(clientY, rect.top + rect.height));
        splitPercent.value = clampPercent(((clamped - rect.top) / rect.height) * 100);
        return;
    }

    if (rect.width <= 0) return;
    const clamped = Math.max(rect.left, Math.min(clientX, rect.left + rect.width));
    splitPercent.value = clampPercent(((clamped - rect.left) / rect.width) * 100);
}

function onMouseMove(event: MouseEvent): void {
    if (!isDragging.value) return;
    updateFromPointer(event.clientX, event.clientY);
}

function onTouchMove(event: TouchEvent): void {
    if (!isDragging.value) return;
    const touch = event.touches[0];
    if (!touch) return;
    event.preventDefault();
    updateFromPointer(touch.clientX, touch.clientY);
}

function stopDragging(): void {
    if (!isDragging.value) return;
    isDragging.value = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', stopDragging);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', stopDragging);
    window.removeEventListener('touchcancel', stopDragging);
}

function startDragging(): void {
    if (typeof window === 'undefined') return;
    isDragging.value = true;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', stopDragging);
    window.addEventListener('touchcancel', stopDragging);
}

function onKeyDown(event: KeyboardEvent): void {
    const step = event.shiftKey ? 5 : 2;
    const decreaseKey = isVertical.value ? 'ArrowUp' : 'ArrowLeft';
    const increaseKey = isVertical.value ? 'ArrowDown' : 'ArrowRight';

    if (event.key === decreaseKey) {
        event.preventDefault();
        splitPercent.value = clampPercent(splitPercent.value - step);
    } else if (event.key === increaseKey) {
        event.preventDefault();
        splitPercent.value = clampPercent(splitPercent.value + step);
    } else if (event.key === 'Home') {
        event.preventDefault();
        splitPercent.value = props.minPercent;
    } else if (event.key === 'End') {
        event.preventDefault();
        splitPercent.value = props.maxPercent;
    }
}

onUnmounted(() => {
    stopDragging();
});
</script>

<template>
    <div
        ref="container"
        :class="['split-pane', `split-pane-${orientation}`, { 'is-dragging': isDragging }]"
        v-bind="$attrs"
    >
        <div class="split-slot split-first" :style="firstPaneStyle">
            <slot name="left" />
        </div>

        <div
            class="split-handle"
            role="separator"
            tabindex="0"
            :aria-orientation="isVertical ? 'horizontal' : 'vertical'"
            :aria-valuemin="minPercent"
            :aria-valuemax="maxPercent"
            :aria-valuenow="Math.round(splitPercent)"
            aria-label="Resize panels"
            @mousedown.prevent="startDragging"
            @touchstart.prevent="startDragging"
            @keydown="onKeyDown"
        />

        <div class="split-slot split-second" :style="secondPaneStyle">
            <slot name="right" />
        </div>
    </div>
</template>

<style scoped>
.split-pane {
    display: flex;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background-color: var(--color-background);
}

.split-pane-horizontal {
    flex-direction: row;
}

.split-pane-vertical {
    flex-direction: column;
}

.split-slot {
    min-width: 0;
    min-height: 0;
    position: relative;
    overflow: hidden;
    flex-grow: 1;
    flex-shrink: 1;
}

.split-handle {
    flex: 0 0 6px;
    background-color: var(--color-surface);
    position: relative;
    transition: background-color var(--transition-speed) var(--transition-ease);
}

.split-pane-horizontal > .split-handle {
    cursor: col-resize;
}

.split-pane-vertical > .split-handle {
    cursor: row-resize;
}

.split-handle:hover,
.split-handle:focus-visible,
.split-pane.is-dragging > .split-handle {
    background-color: var(--accent);
    outline: none;
}

@media (max-width: 768px) {
    .split-pane-horizontal {
        flex-direction: column;
    }

    .split-pane-horizontal > .split-slot {
        flex-basis: 50% !important;
        width: 100%;
    }

    .split-pane-horizontal > .split-handle {
        flex: 0 0 6px;
        cursor: row-resize;
    }
}
</style>
