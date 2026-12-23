<script lang="ts" setup>
import { computed } from 'vue';

const props = defineProps({
    name: { type: String, required: true },
    size: { type: [String, Number], default: '1em' },
});

const ICON_PATHS: Record<string, string> = {
    'sun': 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.41 1.41M7.05 16.95l-1.41 1.41m12.72 0-1.41-1.41M7.05 7.05 5.64 5.64M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    'moon': 'M20.35 15.35A8.5 8.5 0 0 1 8.65 3.65a8.5 8.5 0 1 0 11.7 11.7Z',
    'play': 'M7 5.5v13l11-6.5-11-6.5Z',
    'pause': 'M8 5h3v14H8V5Zm5 0h3v14h-3V5Z',
    'step-back': 'M6 5v14M18 6l-9 6 9 6V6Z',
    'step-forward': 'M18 5v14M6 6l9 6-9 6V6Z',
    'reset': 'M4 12a8 8 0 1 0 2.34-5.66L4 8.7M4 4v4.7h4.7',
    'settings': 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'trash': 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
    'drag': 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
    'close': 'M6 6l12 12M18 6 6 18',
    'chevron-down': 'M6 9l6 6 6-6',
    'check': 'M5 12l5 5L20 7',
};

const pathData = computed(() => ICON_PATHS[props.name] ?? '');
</script>

<template>
    <svg
        v-if="pathData"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        :width="size"
        :height="size"
        aria-hidden="true"
        v-bind="$attrs"
    >
        <path :d="pathData" />
    </svg>
</template>
