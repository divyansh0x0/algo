<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useIsCompactScreen } from '../../composables/useIsCompactScreen';
import {
    derivePairedColor,
    getContrastRatio,
    hexToHsv,
    hsvToHex,
    isValidHexColor,
    normalizeHexColor,
} from '../../lib/core/settings/contrast';
import FlatButton from './FlatButton.vue';
import FlatToggle from './FlatToggle.vue';

const props = defineProps({
    lightColor: { type: String, required: true },
    darkColor: { type: String, required: true },
    label: { type: String, default: 'Color' },
    initialSide: { type: String as PropType<'light' | 'dark'>, default: 'light' },
    size: { type: String as PropType<'sm' | 'md'>, default: 'md' },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits<{
    (e: 'save', pair: { light: string; dark: string }): void;
}>();

const isCompact = useIsCompactScreen();
const triggerRef = ref<HTMLButtonElement | null>(null);
const popupRef = ref<HTMLDivElement | null>(null);
const svBoxRef = ref<HTMLDivElement | null>(null);
const hueBarRef = ref<HTMLDivElement | null>(null);

const isOpen = ref(false);
const popupStyle = ref<Record<string, string>>({});

const activeSide = ref<'light' | 'dark'>(props.initialSide);
const autoPair = ref(true);
const draftLight = ref(props.lightColor);
const draftDark = ref(props.darkColor);
const hexInput = ref(props.initialSide === 'dark' ? props.darkColor : props.lightColor);

// Keep HSV in local refs so dragging through saturation=0 or black never jumps hue.
const hue = ref(0);
const sat = ref(100);
const val = ref(100);

let activeDrag: 'sv' | 'hue' | null = null;

const splitStyle = computed(() => ({
    background: `linear-gradient(135deg, ${props.lightColor} 50%, ${props.darkColor} 50%)`,
}));

const draftSplitStyle = computed(() => ({
    background: `linear-gradient(135deg, ${draftLight.value} 50%, ${draftDark.value} 50%)`,
}));

const activeHex = computed(() => (activeSide.value === 'dark' ? draftDark.value : draftLight.value));
const svBaseBg = computed(() => hsvToHex(hue.value, 100, 100));
const lightContrast = computed(() => getContrastRatio(draftLight.value, '#ffffff'));
const darkContrast = computed(() => getContrastRatio(draftDark.value, '#0a0a0a'));
const hexValid = computed(() => isValidHexColor(hexInput.value));

const reducedMotion = computed(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.dataset.reducedMotion === 'true';
});
const transitionDuration = computed(() => (reducedMotion.value ? 0 : { enter: 190, leave: 120 }));

function syncHsvFromActiveHex() {
    if (!isValidHexColor(activeHex.value)) return;
    const hsv = hexToHsv(activeHex.value);
    hue.value = hsv.h;
    sat.value = hsv.s;
    val.value = hsv.v;
    hexInput.value = normalizeHexColor(activeHex.value);
}

function applyDraftHex(hex: string) {
    const norm = normalizeHexColor(hex);
    if (activeSide.value === 'light') {
        draftLight.value = norm;
        if (autoPair.value) {
            draftDark.value = derivePairedColor(norm, 'light');
        }
    } else {
        draftDark.value = norm;
        if (autoPair.value) {
            draftLight.value = derivePairedColor(norm, 'dark');
        }
    }
    hexInput.value = norm;
}

function switchSide(side: 'light' | 'dark') {
    activeSide.value = side;
    syncHsvFromActiveHex();
}

function toggleAutoPair(enabled: boolean) {
    autoPair.value = enabled;
    if (enabled) {
        if (activeSide.value === 'light') {
            draftDark.value = derivePairedColor(draftLight.value, 'light');
        } else {
            draftLight.value = derivePairedColor(draftDark.value, 'dark');
        }
    }
}

function onHexInput(event: Event) {
    const raw = (event.target as HTMLInputElement).value;
    hexInput.value = raw;
    if (isValidHexColor(raw)) {
        const norm = normalizeHexColor(raw);
        const hsv = hexToHsv(norm);
        hue.value = hsv.h;
        sat.value = hsv.s;
        val.value = hsv.v;
        applyDraftHex(norm);
    }
}

function updatePopupPosition() {
    if (!triggerRef.value || typeof window === 'undefined' || isCompact.value) return;
    const rect = triggerRef.value.getBoundingClientRect();
    const width = 296;
    const height = 430;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < height && rect.top > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = openUp
        ? Math.max(8, rect.top - height - 8)
        : Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - height - 8));
    popupStyle.value = {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
    };
}

function open() {
    if (props.disabled) return;
    draftLight.value = isValidHexColor(props.lightColor) ? normalizeHexColor(props.lightColor) : '#2563eb';
    draftDark.value = isValidHexColor(props.darkColor) ? normalizeHexColor(props.darkColor) : '#60a5fa';
    activeSide.value = props.initialSide;
    autoPair.value = true;
    syncHsvFromActiveHex();
    isOpen.value = true;
    nextTick(() => {
        updatePopupPosition();
    });
}

function cancel(restoreFocus = false) {
    detachDragListeners();
    isOpen.value = false;
    if (restoreFocus) {
        nextTick(() => triggerRef.value?.focus({ preventScroll: true }));
    }
}

function save() {
    emit('save', {
        light: draftLight.value,
        dark: draftDark.value,
    });
    cancel(true);
}

function updateSvFromClientPoint(clientX: number, clientY: number) {
    if (!svBoxRef.value) return;
    const rect = svBoxRef.value.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    sat.value = xRatio * 100;
    val.value = (1 - yRatio) * 100;
    applyDraftHex(hsvToHex(hue.value, sat.value, val.value));
}

function updateHueFromClientX(clientX: number) {
    if (!hueBarRef.value) return;
    const rect = hueBarRef.value.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    hue.value = Math.min(359, Math.round(ratio * 360));
    applyDraftHex(hsvToHex(hue.value, sat.value, val.value));
}

function handleWindowMouseMove(event: MouseEvent) {
    if (activeDrag === 'sv') {
        updateSvFromClientPoint(event.clientX, event.clientY);
    } else if (activeDrag === 'hue') {
        updateHueFromClientX(event.clientX);
    }
}

function handleWindowTouchMove(event: TouchEvent) {
    const touch = event.touches[0];
    if (!touch || !activeDrag) return;
    event.preventDefault();
    if (activeDrag === 'sv') {
        updateSvFromClientPoint(touch.clientX, touch.clientY);
    } else if (activeDrag === 'hue') {
        updateHueFromClientX(touch.clientX);
    }
}

function detachDragListeners() {
    activeDrag = null;
    if (typeof window === 'undefined') return;
    window.removeEventListener('mousemove', handleWindowMouseMove);
    window.removeEventListener('mouseup', detachDragListeners);
    window.removeEventListener('touchmove', handleWindowTouchMove);
    window.removeEventListener('touchend', detachDragListeners);
    window.removeEventListener('touchcancel', detachDragListeners);
}

function startDrag(kind: 'sv' | 'hue', clientX: number, clientY: number) {
    detachDragListeners();
    activeDrag = kind;
    if (kind === 'sv') {
        updateSvFromClientPoint(clientX, clientY);
    } else {
        updateHueFromClientX(clientX);
    }
    if (typeof window !== 'undefined') {
        window.addEventListener('mousemove', handleWindowMouseMove);
        window.addEventListener('mouseup', detachDragListeners);
        window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
        window.addEventListener('touchend', detachDragListeners);
        window.addEventListener('touchcancel', detachDragListeners);
    }
}

function onSvMouseDown(event: MouseEvent) {
    event.preventDefault();
    startDrag('sv', event.clientX, event.clientY);
}

function onSvTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (!touch) return;
    startDrag('sv', touch.clientX, touch.clientY);
}

function onHueMouseDown(event: MouseEvent) {
    event.preventDefault();
    startDrag('hue', event.clientX, event.clientY);
}

function onHueTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (!touch) return;
    startDrag('hue', touch.clientX, touch.clientY);
}

function handleOutsideMouseDown(event: MouseEvent) {
    if (!isOpen.value || activeDrag !== null) return;
    const target = event.target as Node;
    if (triggerRef.value?.contains(target) || popupRef.value?.contains(target)) return;
    cancel(false);
}

function handleGlobalKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isOpen.value) {
        event.preventDefault();
        event.stopPropagation();
        cancel(true);
    }
}

watch(isOpen, (openState) => {
    if (typeof window === 'undefined') return;
    if (openState) {
        window.addEventListener('mousedown', handleOutsideMouseDown);
        window.addEventListener('keydown', handleGlobalKeydown, true);
        window.addEventListener('resize', updatePopupPosition);
        window.addEventListener('scroll', updatePopupPosition, true);
    } else {
        window.removeEventListener('mousedown', handleOutsideMouseDown);
        window.removeEventListener('keydown', handleGlobalKeydown, true);
        window.removeEventListener('resize', updatePopupPosition);
        window.removeEventListener('scroll', updatePopupPosition, true);
    }
});

onBeforeUnmount(() => {
    detachDragListeners();
    if (typeof window === 'undefined') return;
    window.removeEventListener('mousedown', handleOutsideMouseDown);
    window.removeEventListener('keydown', handleGlobalKeydown, true);
    window.removeEventListener('resize', updatePopupPosition);
    window.removeEventListener('scroll', updatePopupPosition, true);
});
</script>

<template>
    <div class="color-picker-wrap">
        <button
            ref="triggerRef"
            type="button"
            class="split-swatch-trigger"
            :class="[`size-${size}`]"
            :style="splitStyle"
            :disabled="disabled"
            :aria-label="`${label}: light ${lightColor}, dark ${darkColor}`"
            :title="`Light ${lightColor} / Dark ${darkColor}`"
            @click="isOpen ? cancel(true) : open()"
        />

        <Teleport to="body">
            <Transition :name="isCompact ? 'cp-sheet' : 'cp-pop'" :duration="transitionDuration">
                <div
                    v-if="isOpen && isCompact"
                    class="cp-sheet-root"
                    role="dialog"
                    aria-modal="true"
                    :aria-label="label"
                >
                    <div class="cp-backdrop" @click="cancel(true)" />
                    <div ref="popupRef" class="cp-panel cp-sheet-panel">
                        <span class="cp-handle" />
                        <div class="cp-header">
                            <span class="cp-title">{{ label }}</span>
                            <span class="cp-preview-split" :style="draftSplitStyle" />
                        </div>

                        <div class="cp-sides">
                            <button
                                type="button"
                                class="cp-side-btn"
                                :class="{ active: activeSide === 'light' }"
                                @click="switchSide('light')"
                            >
                                <span class="cp-side-dot" :style="{ backgroundColor: draftLight }" />
                                <span>Light</span>
                            </button>
                            <button
                                type="button"
                                class="cp-side-btn"
                                :class="{ active: activeSide === 'dark' }"
                                @click="switchSide('dark')"
                            >
                                <span class="cp-side-dot" :style="{ backgroundColor: draftDark }" />
                                <span>Dark</span>
                            </button>
                        </div>

                        <div
                            ref="svBoxRef"
                            class="cp-sv-box"
                            :style="{ backgroundColor: svBaseBg }"
                            @mousedown="onSvMouseDown"
                            @touchstart="onSvTouchStart"
                        >
                            <div class="cp-sv-white" />
                            <div class="cp-sv-black" />
                            <span
                                class="cp-sv-cursor"
                                :style="{ left: `${sat}%`, top: `${100 - val}%`, backgroundColor: activeHex }"
                            />
                        </div>

                        <div
                            ref="hueBarRef"
                            class="cp-hue-bar"
                            @mousedown="onHueMouseDown"
                            @touchstart="onHueTouchStart"
                        >
                            <span
                                class="cp-hue-thumb"
                                :style="{ left: `${(hue / 360) * 100}%`, backgroundColor: svBaseBg }"
                            />
                        </div>

                        <div class="cp-hex-row">
                            <span class="cp-label">{{ activeSide === 'light' ? 'Light hex' : 'Dark hex' }}</span>
                            <input
                                type="text"
                                class="cp-hex-input"
                                :class="{ invalid: !hexValid }"
                                :value="hexInput"
                                maxlength="7"
                                aria-label="Hex color"
                                @input="onHexInput"
                            >
                        </div>

                        <div class="cp-auto-row" @click="toggleAutoPair(!autoPair)">
                            <span class="cp-label">Auto-generate opposite</span>
                            <FlatToggle
                                :model-value="autoPair"
                                aria-label="Auto-generate opposite theme color"
                                @click.stop
                                @update:model-value="toggleAutoPair"
                            />
                        </div>

                        <div class="cp-contrast-row">
                            <span :class="{ low: lightContrast < 4.5 }">Light {{ lightContrast.toFixed(1) }}:1</span>
                            <span :class="{ low: darkContrast < 4.5 }">Dark {{ darkContrast.toFixed(1) }}:1</span>
                        </div>

                        <div class="cp-actions">
                            <FlatButton variant="secondary" @click="cancel(true)">Cancel</FlatButton>
                            <FlatButton variant="primary" :disabled="!hexValid" @click="save">Save</FlatButton>
                        </div>
                    </div>
                </div>

                <div
                    v-else-if="isOpen"
                    ref="popupRef"
                    class="cp-panel cp-floating-panel"
                    role="dialog"
                    :aria-label="label"
                    :style="popupStyle"
                >
                    <div class="cp-header">
                        <span class="cp-title">{{ label }}</span>
                        <span class="cp-preview-split" :style="draftSplitStyle" />
                    </div>

                    <div class="cp-sides">
                        <button
                            type="button"
                            class="cp-side-btn"
                            :class="{ active: activeSide === 'light' }"
                            @click="switchSide('light')"
                        >
                            <span class="cp-side-dot" :style="{ backgroundColor: draftLight }" />
                            <span>Light</span>
                        </button>
                        <button
                            type="button"
                            class="cp-side-btn"
                            :class="{ active: activeSide === 'dark' }"
                            @click="switchSide('dark')"
                        >
                            <span class="cp-side-dot" :style="{ backgroundColor: draftDark }" />
                            <span>Dark</span>
                        </button>
                    </div>

                    <div
                        ref="svBoxRef"
                        class="cp-sv-box"
                        :style="{ backgroundColor: svBaseBg }"
                        @mousedown="onSvMouseDown"
                        @touchstart="onSvTouchStart"
                    >
                        <div class="cp-sv-white" />
                        <div class="cp-sv-black" />
                        <span
                            class="cp-sv-cursor"
                            :style="{ left: `${sat}%`, top: `${100 - val}%`, backgroundColor: activeHex }"
                        />
                    </div>

                    <div
                        ref="hueBarRef"
                        class="cp-hue-bar"
                        @mousedown="onHueMouseDown"
                        @touchstart="onHueTouchStart"
                    >
                        <span
                            class="cp-hue-thumb"
                            :style="{ left: `${(hue / 360) * 100}%`, backgroundColor: svBaseBg }"
                        />
                    </div>

                    <div class="cp-hex-row">
                        <span class="cp-label">{{ activeSide === 'light' ? 'Light hex' : 'Dark hex' }}</span>
                        <input
                            type="text"
                            class="cp-hex-input"
                            :class="{ invalid: !hexValid }"
                            :value="hexInput"
                            maxlength="7"
                            aria-label="Hex color"
                            @input="onHexInput"
                        >
                    </div>

                    <div class="cp-auto-row" @click="toggleAutoPair(!autoPair)">
                        <span class="cp-label">Auto-generate opposite</span>
                        <FlatToggle
                            :model-value="autoPair"
                            aria-label="Auto-generate opposite theme color"
                            @click.stop
                            @update:model-value="toggleAutoPair"
                        />
                    </div>

                    <div class="cp-contrast-row">
                        <span :class="{ low: lightContrast < 4.5 }">Light {{ lightContrast.toFixed(1) }}:1</span>
                        <span :class="{ low: darkContrast < 4.5 }">Dark {{ darkContrast.toFixed(1) }}:1</span>
                    </div>

                    <div class="cp-actions">
                        <FlatButton variant="secondary" @click="cancel(true)">Cancel</FlatButton>
                        <FlatButton variant="primary" :disabled="!hexValid" @click="save">Save</FlatButton>
                    </div>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<style scoped>
.color-picker-wrap {
    display: inline-flex;
    align-items: center;
}

.split-swatch-trigger {
    padding: 0;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    flex-shrink: 0;
    outline: 1px solid rgba(128, 128, 128, 0.35);
    outline-offset: -1px;
}

.split-swatch-trigger.size-sm {
    width: 28px;
    height: 28px;
}

.split-swatch-trigger.size-md {
    width: 34px;
    height: 34px;
}

.split-swatch-trigger:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.split-swatch-trigger:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.cp-floating-panel {
    position: fixed;
    z-index: 950;
    border-radius: 10px;
}

.cp-sheet-root {
    position: fixed;
    inset: 0;
    z-index: 950;
    display: flex;
    align-items: flex-end;
    justify-content: center;
}

.cp-backdrop {
    position: absolute;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.45);
}

.cp-sheet-panel {
    position: relative;
    z-index: 1;
    width: 100%;
    border-radius: 20px 20px 0 0;
    padding-bottom: max(16px, env(safe-area-inset-bottom));
}

.cp-handle {
    display: block;
    width: 36px;
    height: 4px;
    margin: 0 auto 8px;
    border-radius: 999px;
    background-color: var(--color-surface-active);
}

.cp-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    user-select: none;
}

.cp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.cp-title {
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--color-on-surface);
}

.cp-preview-split {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    outline: 1px solid rgba(128, 128, 128, 0.35);
    outline-offset: -1px;
}

.cp-sides {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
}

.cp-side-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 36px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface);
    color: var(--color-on-surface-variant);
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
    font-weight: 500;
    cursor: pointer;
}

.cp-side-btn.active {
    background-color: var(--accent-soft);
    color: var(--accent);
}

.cp-side-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    outline: 1px solid rgba(128, 128, 128, 0.4);
}

.cp-sv-box {
    position: relative;
    width: 100%;
    height: 150px;
    border-radius: 8px;
    overflow: hidden;
    cursor: crosshair;
    touch-action: none;
}

.cp-sv-white {
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, #ffffff, transparent);
}

.cp-sv-black {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, #000000, transparent);
}

.cp-sv-cursor {
    position: absolute;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    outline: 2px solid #ffffff;
    pointer-events: none;
}

.cp-hue-bar {
    position: relative;
    width: 100%;
    height: 14px;
    border-radius: 999px;
    background: linear-gradient(
        to right,
        #ff0000 0%,
        #ffff00 17%,
        #00ff00 33%,
        #00ffff 50%,
        #0000ff 67%,
        #ff00ff 83%,
        #ff0000 100%
    );
    cursor: pointer;
    touch-action: none;
}

.cp-hue-thumb {
    position: absolute;
    top: 50%;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    outline: 2px solid #ffffff;
    pointer-events: none;
}

.cp-hex-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.cp-auto-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 40px;
    cursor: pointer;
}

.cp-label {
    font-size: var(--font-size-sm);
    color: var(--color-on-surface);
}

.cp-hex-input {
    width: 96px;
    padding: 5px 8px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface);
    color: var(--color-on-surface);
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
}

.cp-hex-input.invalid {
    outline: 1px solid var(--color-error);
}

.cp-contrast-row {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
}

.cp-contrast-row .low {
    color: var(--color-error);
}

.cp-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 2px;
}

.cp-pop-enter-active {
    transition: transform var(--spring-duration) var(--spring-ease),
        opacity var(--spring-exit-duration) ease;
    transform-origin: top center;
}

.cp-pop-leave-active {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease),
        opacity var(--spring-exit-duration) ease;
}

.cp-pop-enter-from,
.cp-pop-leave-to {
    opacity: 0;
    transform: scale(0.95);
}

.cp-sheet-enter-active .cp-backdrop,
.cp-sheet-leave-active .cp-backdrop {
    transition: opacity var(--spring-exit-duration) ease;
}

.cp-sheet-enter-from .cp-backdrop,
.cp-sheet-leave-to .cp-backdrop {
    opacity: 0;
}

.cp-sheet-enter-active .cp-sheet-panel {
    transition: transform var(--spring-duration) var(--spring-ease);
}

.cp-sheet-leave-active .cp-sheet-panel {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease);
}

.cp-sheet-enter-from .cp-sheet-panel,
.cp-sheet-leave-to .cp-sheet-panel {
    transform: translateY(100%);
}
</style>
