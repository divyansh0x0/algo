<script lang="ts" setup>
import { nextTick, ref, watch } from 'vue';
import FlatButton from '../../ui/FlatButton.vue';

const props = defineProps({
    open: {
        type: Boolean,
        required: true,
    },
    showReplace: {
        type: Boolean,
        default: false,
    },
    totalMatches: {
        type: Number,
        default: 0,
    },
    activeMatchIndex: {
        type: Number,
        default: -1,
    },
});

const emit = defineEmits<{
    search: [query: string];
    next: [];
    prev: [];
    replace: [replacement: string];
    'replace-all': [replacement: string];
    close: [];
}>();

const query = ref('');
const replacement = ref('');
const findInput = ref<HTMLInputElement | null>(null);

watch(() => props.open, async (isOpen) => {
    if (isOpen) {
        await nextTick();
        findInput.value?.focus();
        findInput.value?.select();
        if (query.value) {
            emit('search', query.value);
        }
    }
});

function onQueryInput() {
    emit('search', query.value);
}

function onFindKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
        event.preventDefault();
        emit('close');
    } else if (event.key === 'Enter') {
        event.preventDefault();
        if (event.shiftKey) emit('prev');
        else emit('next');
    }
}

function onReplaceKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
        event.preventDefault();
        emit('close');
    } else if (event.key === 'Enter') {
        event.preventDefault();
        emit('replace', replacement.value);
    }
}

function matchCountText(): string {
    if (!query.value) return '';
    if (props.totalMatches === 0) return '0';
    return `${props.activeMatchIndex + 1} of ${props.totalMatches}`;
}
</script>

<template>
    <div v-if="open" class="find-bar" role="search" aria-label="Find and replace">
        <div class="find-row">
            <input
                ref="findInput"
                v-model="query"
                class="find-input"
                type="text"
                placeholder="Find"
                aria-label="Find text"
                @input="onQueryInput"
                @keydown="onFindKeydown"
            >
            <span class="find-count" aria-live="polite">{{ matchCountText() }}</span>
            <FlatButton
                aria-label="Previous match"
                tooltip="Previous match"
                :disabled="totalMatches === 0"
                @click="emit('prev')"
            >
                Prev
            </FlatButton>
            <FlatButton
                aria-label="Next match"
                tooltip="Next match"
                :disabled="totalMatches === 0"
                @click="emit('next')"
            >
                Next
            </FlatButton>
            <FlatButton
                aria-label="Close find bar"
                tooltip="Close"
                @click="emit('close')"
            >
                Close
            </FlatButton>
        </div>

        <div v-if="showReplace" class="find-row">
            <input
                v-model="replacement"
                class="find-input"
                type="text"
                placeholder="Replace"
                aria-label="Replace text"
                @keydown="onReplaceKeydown"
            >
            <FlatButton
                aria-label="Replace current match"
                tooltip="Replace"
                :disabled="totalMatches === 0"
                @click="emit('replace', replacement)"
            >
                Replace
            </FlatButton>
            <FlatButton
                aria-label="Replace all matches"
                tooltip="Replace all"
                :disabled="totalMatches === 0"
                @click="emit('replace-all', replacement)"
            >
                All
            </FlatButton>
        </div>
    </div>
</template>

<style scoped>
.find-bar {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
    padding: var(--spacing-xs) var(--spacing-sm);
    background-color: var(--color-surface);
    flex-shrink: 0;
}

.find-row {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    flex-wrap: wrap;
}

.find-input {
    flex: 1;
    min-width: 140px;
    padding: 4px 8px;
    border: none;
    border-radius: 4px;
    font-family: var(--font-mono);
    font-size: 0.85rem;
    background-color: var(--color-background);
    color: var(--color-on-background);
}

.find-input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
}

.find-count {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    color: var(--color-on-surface-variant);
    min-width: 4ch;
    text-align: right;
}
</style>
