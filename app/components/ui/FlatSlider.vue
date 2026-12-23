<script lang="ts" setup>
import { computed, ref } from 'vue';

const props = defineProps({
    modelValue: { type: Number, required: true },
    min: { type: Number, default: 0 },
    max: { type: Number, default: 100 },
    step: { type: Number, default: 1 },
    disabled: { type: Boolean, default: false },
    ariaLabel: { type: String, required: false, default: '' },
    ariaDescribedby: { type: String, required: false, default: undefined },
    showDragValue: { type: Boolean, default: false },
    formatValue: {
        type: Function as PropType<(value: number) => string>,
        required: false,
        default: undefined,
    },
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: number): void;
}>();

const trackRef = ref<HTMLDivElement | null>(null);
const isDragging = ref(false);

const clampedValue = computed(() => Math.max(props.min, Math.min(props.max, props.modelValue)));
const percent = computed(() => {
    const span = props.max - props.min;
    if (span <= 0) return 0;
    return ((clampedValue.value - props.min) / span) * 100;
});
const displayValue = computed(() => (props.formatValue ? props.formatValue(clampedValue.value) : String(clampedValue.value)));

function snap(raw: number): number {
    const safeStep = props.step > 0 ? props.step : 1;
    const stepped = Math.round((raw - props.min) / safeStep) * safeStep + props.min;
    const clamped = Math.max(props.min, Math.min(props.max, stepped));
    const decimals = safeStep.toString().includes('.') ? safeStep.toString().split('.')[1]!.length : 0;
    return Number(clamped.toFixed(decimals));
}

function emitFromClientX(clientX: number) {
    if (props.disabled || !trackRef.value) return;
    const rect = trackRef.value.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = props.min + ratio * (props.max - props.min);
    const next = snap(raw);
    if (next !== props.modelValue) {
        emit('update:modelValue', next);
    }
}

function onPointerDown(event: PointerEvent) {
    if (props.disabled) return;
    event.preventDefault();
    isDragging.value = true;
    const el = event.currentTarget as HTMLElement;
    el.focus({ preventScroll: true });
    if (typeof el.setPointerCapture === 'function') {
        el.setPointerCapture(event.pointerId);
    }
    emitFromClientX(event.clientX);
}

function onPointerMove(event: PointerEvent) {
    if (!isDragging.value || props.disabled) return;
    emitFromClientX(event.clientX);
}

function onPointerEnd(event: PointerEvent) {
    if (!isDragging.value) return;
    isDragging.value = false;
    const el = event.currentTarget as HTMLElement;
    if (typeof el.releasePointerCapture === 'function' && el.hasPointerCapture?.(event.pointerId)) {
        el.releasePointerCapture(event.pointerId);
    }
}

function onKeydown(event: KeyboardEvent) {
    if (props.disabled) return;
    const safeStep = props.step > 0 ? props.step : 1;
    let next: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        next = snap(clampedValue.value + safeStep);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        next = snap(clampedValue.value - safeStep);
    } else if (event.key === 'PageUp') {
        next = snap(clampedValue.value + safeStep * 5);
    } else if (event.key === 'PageDown') {
        next = snap(clampedValue.value - safeStep * 5);
    } else if (event.key === 'Home') {
        next = props.min;
    } else if (event.key === 'End') {
        next = props.max;
    }

    if (next !== null) {
        event.preventDefault();
        emit('update:modelValue', next);
    }
}
</script>

<template>
    <div
        role="slider"
        class="flat-slider"
        :class="{ dragging: isDragging, disabled }"
        :tabindex="disabled ? -1 : 0"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="clampedValue"
        :aria-valuetext="displayValue"
        :aria-label="ariaLabel || undefined"
        :aria-describedby="ariaDescribedby"
        :aria-disabled="disabled ? 'true' : 'false'"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerEnd"
        @pointercancel="onPointerEnd"
        @keydown="onKeydown"
    >
        <div ref="trackRef" class="slider-track">
            <div class="slider-fill" :style="{ width: `${percent}%` }" />
            <div class="slider-thumb" :style="{ left: `${percent}%` }">
                <span v-if="showDragValue && isDragging" class="slider-bubble">
                    {{ displayValue }}
                </span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.flat-slider {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 96px;
    height: 32px;
    cursor: pointer;
    touch-action: none;
    user-select: none;
}

.flat-slider:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    border-radius: 6px;
}

.flat-slider.disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.slider-track {
    position: relative;
    width: 100%;
    height: 4px;
    border-radius: 999px;
    background-color: var(--color-surface-container-highest);
}

.slider-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    border-radius: 999px;
    background-color: var(--accent);
}

.slider-thumb {
    position: absolute;
    top: 50%;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background-color: var(--accent);
    transform: translate(-50%, -50%);
    transition: width var(--spring-exit-duration) var(--spring-ease),
        height var(--spring-exit-duration) var(--spring-ease);
}

.flat-slider.dragging .slider-thumb {
    width: 18px;
    height: 18px;
}

.slider-bubble {
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 8px;
    border-radius: 999px;
    background-color: var(--color-on-surface);
    color: var(--color-background);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    white-space: nowrap;
    pointer-events: none;
}

@media (max-width: 640px) {
    .flat-slider {
        height: 40px;
    }

    .slider-track {
        height: 6px;
    }

    .slider-thumb {
        width: 22px;
        height: 22px;
    }

    .flat-slider.dragging .slider-thumb {
        width: 26px;
        height: 26px;
    }
}
</style>
