<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useIsCompactScreen } from '../../composables/useIsCompactScreen';
import BaseIcon from '../base/BaseIcon.vue';

export interface SelectOption {
    value: string | number;
    label: string;
}

const props = defineProps({
    modelValue: { type: [String, Number] as PropType<string | number>, required: true },
    options: { type: Array as PropType<SelectOption[]>, required: true },
    label: { type: String, required: false, default: '' },
    placeholder: { type: String, required: false, default: '' },
    ariaLabel: { type: String, required: false, default: '' },
    disabled: { type: Boolean, default: false },
    mono: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: string | number): void;
}>();

const isCompact = useIsCompactScreen();
const triggerRef = ref<HTMLButtonElement | null>(null);
const menuRef = ref<HTMLDivElement | null>(null);
const isOpen = ref(false);
const highlightedIndex = ref(0);
const menuStyle = ref<Record<string, string>>({});
const sheetDragY = ref(0);
let sheetStartY: number | null = null;

const selectedOption = computed(() => props.options.find((opt) => opt.value === props.modelValue));
const displayLabel = computed(() => selectedOption.value?.label ?? (props.placeholder || props.options[0]?.label || String(props.modelValue)));
const reducedMotion = computed(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.dataset.reducedMotion === 'true';
});
const sheetDuration = computed(() => (reducedMotion.value ? 0 : { enter: 190, leave: 120 }));

function updateMenuPosition() {
    if (!triggerRef.value || typeof window === 'undefined' || isCompact.value) return;
    const rect = triggerRef.value.getBoundingClientRect();
    const estimatedHeight = Math.min(260, props.options.length * 40 + 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const minWidth = Math.max(rect.width, 160);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - minWidth - 8));

    if (openUp) {
        menuStyle.value = {
            left: `${left}px`,
            bottom: `${window.innerHeight - rect.top + 6}px`,
            minWidth: `${minWidth}px`,
        };
    } else {
        menuStyle.value = {
            left: `${left}px`,
            top: `${rect.bottom + 6}px`,
            minWidth: `${minWidth}px`,
        };
    }
}

function open() {
    if (props.disabled || props.options.length === 0) return;
    const currentIdx = props.options.findIndex((opt) => opt.value === props.modelValue);
    highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0;
    isOpen.value = true;
    sheetDragY.value = 0;
    nextTick(() => {
        updateMenuPosition();
    });
}

function close(restoreFocus = false) {
    if (!isOpen.value) return;
    isOpen.value = false;
    sheetDragY.value = 0;
    sheetStartY = null;
    if (restoreFocus) {
        nextTick(() => triggerRef.value?.focus({ preventScroll: true }));
    }
}

function toggle() {
    if (isOpen.value) {
        close(true);
    } else {
        open();
    }
}

function selectOption(option: SelectOption) {
    emit('update:modelValue', option.value);
    close(true);
}

function moveHighlight(delta: number) {
    if (props.options.length === 0) return;
    const len = props.options.length;
    highlightedIndex.value = (highlightedIndex.value + delta + len) % len;
}

function onTriggerKeydown(event: KeyboardEvent) {
    if (props.disabled) return;
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!isOpen.value) open();
        else moveHighlight(1);
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (!isOpen.value) open();
        else moveHighlight(-1);
    } else if (event.key === 'Home' && isOpen.value) {
        event.preventDefault();
        highlightedIndex.value = 0;
    } else if (event.key === 'End' && isOpen.value) {
        event.preventDefault();
        highlightedIndex.value = props.options.length - 1;
    } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (isOpen.value) {
            const opt = props.options[highlightedIndex.value];
            if (opt) selectOption(opt);
        } else {
            open();
        }
    } else if (event.key === 'Escape' && isOpen.value) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
    }
}

function handleOutsideClick(event: MouseEvent) {
    if (!isOpen.value) return;
    const target = event.target as Node;
    if (triggerRef.value?.contains(target) || menuRef.value?.contains(target)) return;
    close(false);
}

function handleGlobalKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isOpen.value) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
    }
}

function onSheetPointerDown(event: PointerEvent) {
    sheetStartY = event.clientY;
    const el = event.currentTarget as HTMLElement;
    if (typeof el.setPointerCapture === 'function') {
        el.setPointerCapture(event.pointerId);
    }
}

function onSheetPointerMove(event: PointerEvent) {
    if (sheetStartY === null) return;
    sheetDragY.value = Math.max(0, event.clientY - sheetStartY);
}

function onSheetPointerEnd() {
    if (sheetStartY === null) return;
    if (sheetDragY.value > 70) {
        close(true);
    } else {
        sheetDragY.value = 0;
    }
    sheetStartY = null;
}

watch(isOpen, (openState) => {
    if (typeof window === 'undefined') return;
    if (openState) {
        window.addEventListener('mousedown', handleOutsideClick);
        window.addEventListener('keydown', handleGlobalKeydown, true);
        window.addEventListener('resize', updateMenuPosition);
        window.addEventListener('scroll', updateMenuPosition, true);
    } else {
        window.removeEventListener('mousedown', handleOutsideClick);
        window.removeEventListener('keydown', handleGlobalKeydown, true);
        window.removeEventListener('resize', updateMenuPosition);
        window.removeEventListener('scroll', updateMenuPosition, true);
    }
});

onBeforeUnmount(() => {
    if (typeof window === 'undefined') return;
    window.removeEventListener('mousedown', handleOutsideClick);
    window.removeEventListener('keydown', handleGlobalKeydown, true);
    window.removeEventListener('resize', updateMenuPosition);
    window.removeEventListener('scroll', updateMenuPosition, true);
});
</script>

<template>
    <div class="flat-select-wrap" :class="{ compact }">
        <button
            ref="triggerRef"
            type="button"
            role="combobox"
            class="select-trigger"
            :class="{ open: isOpen, mono, compact }"
            aria-haspopup="listbox"
            :aria-expanded="isOpen"
            :aria-label="ariaLabel || label || undefined"
            :disabled="disabled"
            @click="toggle"
            @keydown="onTriggerKeydown"
        >
            <span class="trigger-label">{{ displayLabel }}</span>
            <BaseIcon name="chevron-down" class="trigger-chevron" :class="{ rotated: isOpen }" />
        </button>

        <Teleport to="body">
            <Transition :name="isCompact ? 'sheet-select' : 'menu-select'" :duration="sheetDuration">
                <div
                    v-if="isOpen && isCompact"
                    class="sheet-root"
                    role="dialog"
                    aria-modal="true"
                    :aria-label="label || ariaLabel || 'Choose option'"
                >
                    <div class="sheet-backdrop" @click="close(true)" />
                    <div
                        ref="menuRef"
                        class="sheet-panel"
                        :style="{ transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined }"
                    >
                        <div
                            class="sheet-grab-area"
                            @pointerdown="onSheetPointerDown"
                            @pointermove="onSheetPointerMove"
                            @pointerup="onSheetPointerEnd"
                            @pointercancel="onSheetPointerEnd"
                        >
                            <span class="sheet-handle" />
                            <p v-if="label" class="sheet-title">{{ label }}</p>
                        </div>

                        <ul class="option-list sheet-list" role="listbox">
                            <li
                                v-for="(option, index) in options"
                                :key="String(option.value)"
                                role="option"
                                class="option-item sheet-option"
                                :class="{
                                    selected: option.value === modelValue,
                                    highlighted: index === highlightedIndex,
                                    mono,
                                }"
                                :aria-selected="option.value === modelValue"
                                @click="selectOption(option)"
                            >
                                <span class="option-label">{{ option.label }}</span>
                                <BaseIcon v-if="option.value === modelValue" name="check" class="option-check" />
                            </li>
                        </ul>
                    </div>
                </div>

                <div
                    v-else-if="isOpen"
                    ref="menuRef"
                    class="menu-panel"
                    :style="menuStyle"
                >
                    <ul class="option-list" role="listbox">
                        <li
                            v-for="(option, index) in options"
                            :key="String(option.value)"
                            role="option"
                            class="option-item"
                            :class="{
                                selected: option.value === modelValue,
                                highlighted: index === highlightedIndex,
                                mono,
                            }"
                            :aria-selected="option.value === modelValue"
                            @mouseenter="highlightedIndex = index"
                            @click="selectOption(option)"
                        >
                            <span class="option-label">{{ option.label }}</span>
                            <BaseIcon v-if="option.value === modelValue" name="check" class="option-check" />
                        </li>
                    </ul>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<style scoped>
.flat-select-wrap {
    display: inline-flex;
    min-width: 0;
}

.select-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 36px;
    min-width: 120px;
    padding: 6px 10px 6px 12px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
    font-weight: 500;
    cursor: pointer;
    transition: background-color var(--transition-speed) var(--transition-ease);
}

.select-trigger.compact {
    min-width: 72px;
    min-height: 32px;
    padding: 4px 8px 4px 10px;
}

.select-trigger.mono {
    font-family: var(--font-mono);
}

.select-trigger:hover:not(:disabled) {
    background-color: var(--color-surface-active);
}

.select-trigger:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.select-trigger:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.trigger-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.trigger-chevron {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    color: var(--color-on-surface-variant);
    transition: transform var(--spring-exit-duration) var(--spring-ease);
}

.trigger-chevron.rotated {
    transform: rotate(180deg);
}

.menu-panel {
    position: fixed;
    z-index: 900;
    max-height: 260px;
    overflow-y: auto;
    padding: 6px;
    border-radius: 8px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
}

.option-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.option-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 36px;
    padding: 6px 10px;
    border-radius: 6px;
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
    color: var(--color-on-surface);
    cursor: pointer;
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease);
}

.option-item.mono {
    font-family: var(--font-mono);
}

.option-item.highlighted {
    background-color: var(--color-surface-active);
}

.option-item.selected {
    background-color: var(--accent-soft);
    color: var(--accent);
    font-weight: 500;
}

.option-check {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
}

/* Android-style bottom sheet on small screens */
.sheet-root {
    position: fixed;
    inset: 0;
    z-index: 900;
    display: flex;
    align-items: flex-end;
    justify-content: center;
}

.sheet-backdrop {
    position: absolute;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.45);
}

.sheet-panel {
    position: relative;
    z-index: 1;
    width: 100%;
    max-height: 75vh;
    display: flex;
    flex-direction: column;
    border-radius: 20px 20px 0 0;
    background-color: var(--color-surface);
    color: var(--color-on-surface);
    padding-bottom: max(16px, env(safe-area-inset-bottom));
    overflow: hidden;
}

.sheet-grab-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 12px 16px 8px;
    touch-action: none;
    flex-shrink: 0;
}

.sheet-handle {
    width: 36px;
    height: 4px;
    border-radius: 999px;
    background-color: var(--color-surface-active);
}

.sheet-title {
    margin: 0;
    align-self: flex-start;
    font-family: var(--font-sans);
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.sheet-list {
    padding: 4px 12px 8px;
    overflow-y: auto;
}

.sheet-option {
    min-height: 48px;
    padding: 10px 14px;
    border-radius: 10px;
    font-size: var(--font-size-base);
}

/* Transitions */
.menu-select-enter-active {
    transition: transform var(--spring-duration) var(--spring-ease),
        opacity var(--spring-exit-duration) ease;
    transform-origin: top center;
}

.menu-select-leave-active {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease),
        opacity var(--spring-exit-duration) ease;
}

.menu-select-enter-from,
.menu-select-leave-to {
    opacity: 0;
    transform: scale(0.95) translateY(-4px);
}

.sheet-select-enter-active .sheet-backdrop,
.sheet-select-leave-active .sheet-backdrop {
    transition: opacity var(--spring-exit-duration) ease;
}

.sheet-select-enter-from .sheet-backdrop,
.sheet-select-leave-to .sheet-backdrop {
    opacity: 0;
}

.sheet-select-enter-active .sheet-panel {
    transition: transform var(--spring-duration) var(--spring-ease);
}

.sheet-select-leave-active .sheet-panel {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease);
}

.sheet-select-enter-from .sheet-panel,
.sheet-select-leave-to .sheet-panel {
    transform: translateY(100%);
}
</style>
